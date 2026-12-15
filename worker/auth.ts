/** Mots de passe, sessions et utilisateurs (pros d'un atelier, ou clients d'un atelier). */
import { fromB64url, toB64url } from "../shared/encoding";
import { type Env, HttpError, getCookie, now, setCookie } from "./http";

const ITERATIONS = 100_000; // maximum accepté par PBKDF2 dans les Workers
const SESSION_DAYS = 30;
export type Role = "pro" | "client";
export const COOKIE: Record<Role, string> = { pro: "acc_pro", client: "acc_client" };

async function pbkdf2(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, salt, ITERATIONS);
  return `pbkdf2$${ITERATIONS}$${toB64url(salt)}$${toB64url(hash)}`;
}

export async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, iter, salt, hash] = stored.split("$");
  if (scheme !== "pbkdf2") return false;
  const candidate = await pbkdf2(password, fromB64url(salt), Number(iter));
  const expected = fromB64url(hash);
  if (candidate.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i++) diff |= candidate[i] ^ expected[i];
  return diff === 0;
}

export async function sha256(s: string): Promise<string> {
  return toB64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}

export async function createSession(env: Env, userId: string, role: Role, url: URL): Promise<string> {
  const token = toB64url(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(await sha256(token), userId, now() + SESSION_DAYS * 86400_000)
    .run();
  return setCookie(COOKIE[role], token, SESSION_DAYS * 86400, url);
}

export async function destroySession(env: Env, req: Request, role: Role, url: URL): Promise<string> {
  const token = getCookie(req, COOKIE[role]);
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
  return setCookie(COOKIE[role], "", 0, url);
}

export interface SessionUser {
  id: string;
  atelierId: string;
  role: Role;
  email: string;
  name: string;
}

export async function sessionUser(env: Env, req: Request, role: Role): Promise<SessionUser | null> {
  const token = getCookie(req, COOKIE[role]);
  if (!token) return null;
  const row = await env.DB.prepare(
    `SELECT u.id, u.atelier_id AS atelierId, u.role, u.email, u.name
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ? AND u.role = ?`,
  )
    .bind(await sha256(token), now(), role)
    .first<SessionUser>();
  return row ?? null;
}

export async function requirePro(env: Env, req: Request): Promise<SessionUser> {
  const u = await sessionUser(env, req, "pro");
  if (!u) throw new HttpError(401, "Connectez-vous à votre espace atelier.");
  return u;
}

/** Client connecté sur l'atelier demandé (une session client ne vaut que pour son atelier) */
export async function requireClient(env: Env, req: Request, atelierId: string): Promise<SessionUser> {
  const u = await sessionUser(env, req, "client");
  if (!u || u.atelierId !== atelierId) throw new HttpError(401, "Connectez-vous pour enregistrer vos créations.");
  return u;
}

export function validEmail(s: string): string {
  const e = s.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) || e.length > 160) throw new HttpError(400, "L'adresse e-mail n'est pas valide.");
  return e;
}

export function validPassword(s: unknown): string {
  if (typeof s !== "string" || s.length < 8) throw new HttpError(400, "Le mot de passe doit faire au moins 8 caractères.");
  if (s.length > 200) throw new HttpError(400, "Le mot de passe est trop long.");
  return s;
}

/** Limite simple par adresse IP et par jour (inscriptions, connexions ratées) */
export async function limit(env: Env, req: Request, kind: string, max: number) {
  const ip = req.headers.get("cf-connecting-ip") ?? "local";
  const key = `${kind}:${ip}:${new Date().toISOString().slice(0, 10)}`;
  const row = await env.DB.prepare(
    "INSERT INTO usage (key, count) VALUES (?, 1) ON CONFLICT(key) DO UPDATE SET count = count + 1 RETURNING count",
  )
    .bind(key)
    .first<{ count: number }>();
  if ((row?.count ?? 0) > max) throw new HttpError(429, "Trop de tentatives aujourd'hui. Réessayez demain.");
}
