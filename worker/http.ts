export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("cache-control", "no-store");
  return new Response(JSON.stringify(data), { ...init, headers });
}

export async function body<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "Requête illisible.");
  }
}

export function getCookie(req: Request, name: string): string | null {
  const header = req.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

export function setCookie(name: string, value: string, maxAge: number, url: URL): string {
  const secure = url.protocol === "https:" ? "; Secure" : "";
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure}`;
}

export function str(v: unknown, field: string, max = 200, required = true): string | null {
  if (v == null || v === "") {
    if (required) throw new HttpError(400, `Le champ « ${field} » est obligatoire.`);
    return null;
  }
  if (typeof v !== "string") throw new HttpError(400, `Le champ « ${field} » est invalide.`);
  const s = v.trim();
  if (s.length > max) throw new HttpError(400, `Le champ « ${field} » est trop long (${max} caractères au maximum).`);
  if (required && !s) throw new HttpError(400, `Le champ « ${field} » est obligatoire.`);
  return s || null;
}

export function num(v: unknown, field: string, min: number, max: number, required = false): number | null {
  if (v == null || v === "") {
    if (required) throw new HttpError(400, `Le champ « ${field} » est obligatoire.`);
    return null;
  }
  const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
  if (!Number.isFinite(n) || n < min || n > max) throw new HttpError(400, `Le champ « ${field} » doit être compris entre ${min} et ${max}.`);
  return n;
}

export const now = () => Date.now();
