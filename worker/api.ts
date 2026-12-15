/** API d'Accord : côté client d'un atelier (/api/a/:slug/...) et côté atelier (/api/pro/...). */
import { cost, ifra, lines, problems } from "../shared/compute";
import { randomId } from "../shared/encoding";
import {
  DEFAULT_PRICING,
  FAMILIES,
  NOTES,
  STATUS_LABELS,
  type Appearance,
  type Concentration,
  type Family,
  type FormulaItem,
  type Material,
  type Note,
  type Pricing,
  type PublicMaterial,
  type RequestStatus,
  type Settings,
} from "../shared/types";
import { checkPassword, createSession, destroySession, hashPassword, limit, requireClient, requirePro, sessionUser, validEmail, validPassword } from "./auth";
import { type Env, HttpError, body, json, now, num, str } from "./http";

/* ---------- Lecture des données ---------- */

interface AtelierRow {
  id: string;
  slug: string;
  settings: string;
  is_demo: number;
}

async function atelierBySlug(env: Env, slug: string): Promise<AtelierRow> {
  const a = await env.DB.prepare("SELECT id, slug, settings, is_demo FROM ateliers WHERE slug = ?").bind(slug).first<AtelierRow>();
  if (!a) throw new HttpError(404, "Cet atelier n'existe pas.");
  return a;
}

async function atelierById(env: Env, id: string): Promise<AtelierRow> {
  const a = await env.DB.prepare("SELECT id, slug, settings, is_demo FROM ateliers WHERE id = ?").bind(id).first<AtelierRow>();
  if (!a) throw new HttpError(404, "Atelier introuvable.");
  return a;
}

const settingsOf = (a: AtelierRow): Settings => JSON.parse(a.settings) as Settings;

interface MaterialRow {
  id: string;
  name: string;
  family: Family;
  note: Note;
  tenacity: number;
  impact: number;
  price: number;
  ifra: number | null;
  description: string;
  in_stock: number;
}

const toMaterial = (r: MaterialRow): Material => ({
  id: r.id,
  name: r.name,
  family: r.family,
  note: r.note,
  tenacity: r.tenacity,
  impact: r.impact,
  price: r.price,
  ifra: r.ifra,
  description: r.description,
  inStock: !!r.in_stock,
});

async function materialsOf(env: Env, atelierId: string): Promise<Material[]> {
  const { results } = await env.DB.prepare("SELECT * FROM materials WHERE atelier_id = ? ORDER BY name COLLATE NOCASE").bind(atelierId).all<MaterialRow>();
  return results.map(toMaterial);
}

const publicMaterial = ({ price: _p, ...rest }: Material): PublicMaterial => rest;

/* ---------- Validation ---------- */

function items(v: unknown): FormulaItem[] {
  if (!Array.isArray(v) || v.length > 60) throw new HttpError(400, "Formule invalide.");
  return v.map((x) => {
    const o = x as { materialId?: unknown; drops?: unknown };
    if (typeof o.materialId !== "string" || o.materialId.length > 40) throw new HttpError(400, "Formule invalide.");
    const d = Number(o.drops);
    if (!Number.isInteger(d) || d < 0 || d > 2000) throw new HttpError(400, "Le nombre de gouttes doit être un entier entre 0 et 2000.");
    return { materialId: o.materialId, drops: d };
  });
}

function concentrationOf(pricing: Pricing, id: unknown): Concentration {
  const c = pricing.concentrations.find((x) => x.id === id);
  if (!c) throw new HttpError(400, "Concentration inconnue.");
  return c;
}

function bottleOf(pricing: Pricing, ml: unknown): number {
  const b = pricing.bottles.find((x) => x.ml === Number(ml));
  if (!b) throw new HttpError(400, "Contenance inconnue.");
  return b.ml;
}

const HEX = /^#[0-9a-fA-F]{6}$/;

function cleanSettings(input: unknown, current: Settings): Settings {
  const i = (input ?? {}) as { appearance?: Partial<Appearance>; pricing?: Partial<Pricing> };
  const a = { ...current.appearance, ...(i.appearance ?? {}) };
  const p = { ...current.pricing, ...(i.pricing ?? {}) };
  const appearance: Appearance = {
    name: str(a.name, "Nom de l'atelier", 60)!,
    tagline: str(a.tagline, "Accroche", 120, false) ?? "",
    city: str(a.city, "Ville", 60, false) ?? "",
    color: HEX.test(String(a.color)) ? String(a.color) : current.appearance.color,
    paper: HEX.test(String(a.paper)) ? String(a.paper) : current.appearance.paper,
    intro: str(a.intro, "Texte d'accueil", 600, false) ?? "",
    thanks: str(a.thanks, "Message de remerciement", 400, false) ?? "",
    maxMaterials: num(a.maxMaterials, "Nombre maximum de matières", 3, 40, true)!,
  };
  if (!Array.isArray(p.concentrations) || !p.concentrations.length || p.concentrations.length > 5) throw new HttpError(400, "Prévoyez entre 1 et 5 concentrations.");
  if (!Array.isArray(p.bottles) || !p.bottles.length || p.bottles.length > 6) throw new HttpError(400, "Prévoyez entre 1 et 6 contenances.");
  const ids = new Set<string>();
  const pricing: Pricing = {
    concentrations: p.concentrations.map((c, k) => {
      const label = str(c.label, "Nom de la concentration", 40)!;
      let id = String(c.id || label).toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 20) || `c${k}`;
      while (ids.has(id)) id += "-2";
      ids.add(id);
      return { id, label, pct: num(c.pct, `Concentration « ${label} »`, 1, 40, true)! };
    }),
    bottles: [...new Map(p.bottles.map((b) => [Number(b.ml), b])).values()]
      .map((b) => ({ ml: num(b.ml, "Contenance", 5, 500, true)!, cost: num(b.cost, "Coût du flacon", 0, 500, true)! }))
      .sort((x, y) => x.ml - y.ml),
    alcoholPerLitre: num(p.alcoholPerLitre, "Prix de l'alcool", 0, 200, true)!,
    labour: num(p.labour, "Main-d'œuvre", 0, 500, true)!,
    coefficient: num(p.coefficient, "Coefficient", 1, 10, true)!,
    minimum: num(p.minimum, "Prix minimum", 0, 2000, true)!,
    dropsPerGram: num(p.dropsPerGram, "Gouttes par gramme", 10, 80, true)!,
  };
  return { appearance, pricing };
}

function cleanMaterial(v: unknown): Omit<Material, "id"> {
  const m = (v ?? {}) as Partial<Material>;
  if (!m.family || !(m.family in FAMILIES)) throw new HttpError(400, "Famille inconnue.");
  if (!m.note || !(m.note in NOTES)) throw new HttpError(400, "Choisissez tête, cœur ou fond.");
  return {
    name: str(m.name, "Nom", 80)!,
    family: m.family,
    note: m.note,
    tenacity: num(m.tenacity, "Ténacité", 0.1, 400, true)!,
    impact: Math.round(num(m.impact, "Impact", 1, 10, true)!),
    price: num(m.price, "Prix au kilo", 0, 100000, true)!,
    ifra: m.ifra === null || m.ifra === undefined || (m.ifra as unknown) === "" ? null : num(m.ifra, "Limite IFRA", 0, 100, true),
    description: str(m.description, "Description", 300, false) ?? "",
    inStock: m.inStock !== false,
  };
}

function slugify(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

const demoGuard = (a: AtelierRow) => {
  if (a.is_demo) throw new HttpError(403, "Atelier de démonstration : l'orgue, les tarifs et l'apparence ne se modifient pas. Créez votre atelier pour tout personnaliser.");
};

/* ---------- Côté client ---------- */

async function publicAtelier(env: Env, req: Request, slug: string) {
  const a = await atelierBySlug(env, slug);
  const s = settingsOf(a);
  const mats = (await materialsOf(env, a.id)).filter((m) => m.inStock).map(publicMaterial);
  const me = await sessionUser(env, req, "client");
  return json({
    slug: a.slug,
    demo: !!a.is_demo,
    appearance: s.appearance,
    concentrations: s.pricing.concentrations,
    bottles: s.pricing.bottles.map((b) => b.ml),
    materials: mats,
    me: me && me.atelierId === a.id ? { name: me.name, email: me.email } : null,
  });
}

/** Prix de vente d'une formule : calculé côté serveur pour ne jamais exposer les prix d'achat */
async function quote(env: Env, slug: string, req: Request) {
  const a = await atelierBySlug(env, slug);
  const s = settingsOf(a);
  const b = await body<{ items: unknown; concentration: unknown; bottle: unknown }>(req);
  const ls = lines(items(b.items), await materialsOf(env, a.id));
  const conc = concentrationOf(s.pricing, b.concentration);
  const ml = bottleOf(s.pricing, b.bottle);
  if (!ls.length) return json({ price: null });
  return json({ price: cost(ls, ml, conc, s.pricing).price });
}

async function clientSignup(env: Env, slug: string, req: Request, url: URL) {
  await limit(env, req, "signup-client", 20);
  const a = await atelierBySlug(env, slug);
  const b = await body<{ name?: string; email?: string; password?: string }>(req);
  const email = validEmail(String(b.email ?? ""));
  const name = str(b.name, "Prénom et nom", 80)!;
  const pw = validPassword(b.password);
  const exists = await env.DB.prepare("SELECT 1 FROM users WHERE atelier_id = ? AND role = 'client' AND email = ?").bind(a.id, email).first();
  if (exists) throw new HttpError(409, "Un compte existe déjà avec cette adresse. Connectez-vous.");
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO users (id, atelier_id, role, email, name, password_hash, created_at) VALUES (?, ?, 'client', ?, ?, ?, ?)")
    .bind(id, a.id, email, name, await hashPassword(pw), now())
    .run();
  return json({ ok: true, me: { name, email } }, { headers: { "set-cookie": await createSession(env, id, "client", url) } });
}

async function login(env: Env, req: Request, url: URL, role: "pro" | "client", atelierId: string | null) {
  const b = await body<{ email?: string; password?: string; slug?: string }>(req);
  const email = String(b.email ?? "").trim().toLowerCase();
  let row: { id: string; name: string; password_hash: string; atelier_id: string } | null;
  if (role === "client")
    row = await env.DB.prepare("SELECT id, name, password_hash, atelier_id FROM users WHERE atelier_id = ? AND role = 'client' AND email = ?").bind(atelierId, email).first();
  else row = await env.DB.prepare("SELECT id, name, password_hash, atelier_id FROM users WHERE role = 'pro' AND email = ?").bind(email).first();
  if (!row || !(await checkPassword(String(b.password ?? ""), row.password_hash))) {
    await limit(env, req, `login-${role}`, 30);
    throw new HttpError(401, "Adresse e-mail ou mot de passe incorrect.");
  }
  return json({ ok: true, me: { name: row.name, email } }, { headers: { "set-cookie": await createSession(env, row.id, role, url) } });
}

interface FormulaRow {
  id: string;
  name: string;
  items: string;
  concentration: string;
  bottle: number;
  updated_at: number;
}
const toFormula = (r: FormulaRow) => ({ id: r.id, name: r.name, items: JSON.parse(r.items) as FormulaItem[], concentration: r.concentration, bottle: r.bottle, updatedAt: r.updated_at });

async function clientFormulas(env: Env, req: Request, slug: string, method: string, id: string | undefined) {
  const a = await atelierBySlug(env, slug);
  const me = await requireClient(env, req, a.id);
  const s = settingsOf(a);
  if (method === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM formulas WHERE user_id = ? ORDER BY updated_at DESC").bind(me.id).all<FormulaRow>();
    return json({ formulas: results.map(toFormula) });
  }
  if (method === "DELETE" && id) {
    await env.DB.prepare("DELETE FROM formulas WHERE id = ? AND user_id = ?").bind(id, me.id).run();
    return json({ ok: true });
  }
  const b = await body<{ name?: string; items?: unknown; concentration?: unknown; bottle?: unknown }>(req);
  const it = items(b.items).filter((x) => x.drops > 0);
  if (!it.length) throw new HttpError(400, "La formule est vide.");
  if (it.length > s.appearance.maxMaterials) throw new HttpError(400, `${s.appearance.maxMaterials} matières au maximum.`);
  const name = str(b.name, "Nom du parfum", 60)!;
  const conc = concentrationOf(s.pricing, b.concentration).id;
  const ml = bottleOf(s.pricing, b.bottle);
  const t = now();
  if (method === "PUT" && id) {
    const r = await env.DB.prepare("UPDATE formulas SET name = ?, items = ?, concentration = ?, bottle = ?, updated_at = ? WHERE id = ? AND user_id = ?")
      .bind(name, JSON.stringify(it), conc, ml, t, id, me.id)
      .run();
    if (!r.meta.changes) throw new HttpError(404, "Formule introuvable.");
    return json({ id });
  }
  const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM formulas WHERE user_id = ?").bind(me.id).first<{ n: number }>();
  if ((count?.n ?? 0) >= 50) throw new HttpError(400, "Vous avez atteint 50 formules enregistrées. Supprimez-en une.");
  const newId = randomId(10);
  await env.DB.prepare("INSERT INTO formulas (id, atelier_id, user_id, name, items, concentration, bottle, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(newId, a.id, me.id, name, JSON.stringify(it), conc, ml, t, t)
    .run();
  return json({ id: newId });
}

interface RequestRow {
  id: string;
  number: number;
  user_id: string;
  formula_name: string;
  lines: string;
  concentration: string;
  bottle: number;
  quantity: number;
  unit_price: number;
  unit_cost: number;
  message: string;
  status: RequestStatus;
  pro_note: string;
  created_at: number;
  updated_at: number;
  client_name?: string;
  client_email?: string;
}

const toRequest = (r: RequestRow, withCost: boolean) => ({
  id: r.id,
  number: r.number,
  formulaName: r.formula_name,
  lines: JSON.parse(r.lines),
  concentration: JSON.parse(r.concentration) as Concentration,
  bottle: r.bottle,
  quantity: r.quantity,
  unitPrice: r.unit_price,
  ...(withCost ? { unitCost: r.unit_cost, client: { name: r.client_name, email: r.client_email } } : {}),
  message: r.message,
  status: r.status,
  statusLabel: STATUS_LABELS[r.status],
  proNote: r.pro_note,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

async function clientRequests(env: Env, req: Request, slug: string, method: string) {
  const a = await atelierBySlug(env, slug);
  const me = await requireClient(env, req, a.id);
  if (method === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM requests WHERE user_id = ? ORDER BY created_at DESC").bind(me.id).all<RequestRow>();
    return json({ requests: results.map((r) => toRequest(r, false)) });
  }
  const s = settingsOf(a);
  const b = await body<{ name?: string; items?: unknown; concentration?: unknown; bottle?: unknown; quantity?: unknown; message?: string }>(req);
  const mats = await materialsOf(env, a.id);
  const ls = lines(items(b.items), mats.filter((m) => m.inStock));
  const conc = concentrationOf(s.pricing, b.concentration);
  const ml = bottleOf(s.pricing, b.bottle);
  const pb = problems(ls, conc.pct, s.appearance.maxMaterials);
  if (pb.length) throw new HttpError(400, pb[0]);
  const quantity = Math.round(num(b.quantity, "Quantité", 1, 20, true)!);
  const c = cost(ls, ml, conc, s.pricing);
  const snapshot = ls.map((l) => ({ materialId: l.material.id, name: l.material.name, family: l.material.family, note: l.material.note, drops: l.drops, pct: l.pct }));
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM requests WHERE user_id = ? AND created_at > ?").bind(me.id, now() - 86400_000).first<{ n: number }>();
  if ((recent?.n ?? 0) >= 10) throw new HttpError(429, "Vous avez envoyé beaucoup de demandes aujourd'hui. L'atelier vous répond bientôt.");
  // Numéro de demande continu par atelier
  const n = await env.DB.prepare("UPDATE ateliers SET next_request = next_request + 1 WHERE id = ? RETURNING next_request - 1 AS number").bind(a.id).first<{ number: number }>();
  const id = randomId(12);
  const t = now();
  await env.DB.prepare(
    `INSERT INTO requests (id, number, atelier_id, user_id, formula_name, lines, concentration, bottle, quantity, unit_price, unit_cost, message, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'nouvelle', ?, ?)`,
  )
    .bind(id, n!.number, a.id, me.id, str(b.name, "Nom du parfum", 60)!, JSON.stringify(snapshot), JSON.stringify(conc), ml, quantity, c.price, c.total, str(b.message, "Message", 600, false) ?? "", t, t)
    .run();
  return json({ id, number: n!.number, unitPrice: c.price });
}

/* ---------- Côté atelier ---------- */

async function proSignup(env: Env, req: Request, url: URL) {
  await limit(env, req, "signup-pro", 5);
  const b = await body<{ atelier?: string; city?: string; name?: string; email?: string; password?: string }>(req);
  const atelier = str(b.atelier, "Nom de l'atelier", 60)!;
  const email = validEmail(String(b.email ?? ""));
  const pw = validPassword(b.password);
  const name = str(b.name, "Votre nom", 80)!;
  if (await env.DB.prepare("SELECT 1 FROM users WHERE role = 'pro' AND email = ?").bind(email).first())
    throw new HttpError(409, "Un atelier existe déjà avec cette adresse. Connectez-vous.");
  let slug = slugify(atelier) || "atelier";
  for (let k = 2; await env.DB.prepare("SELECT 1 FROM ateliers WHERE slug = ?").bind(slug).first(); k++) slug = `${slugify(atelier)}-${k}`;
  const settings: Settings = {
    appearance: {
      name: atelier,
      tagline: "Composez votre parfum",
      city: str(b.city, "Ville", 60, false) ?? "",
      color: "#7A3E2B",
      paper: "#F6F1EA",
      intro: "Choisissez vos matières dans notre orgue, dosez-les goutte à goutte, et nous fabriquons votre flacon à l'atelier.",
      thanks: "Merci ! Nous vous recontactons très vite pour fixer le retrait de votre flacon.",
      maxMaterials: 12,
    },
    pricing: DEFAULT_PRICING,
  };
  const atelierId = crypto.randomUUID();
  const userId = crypto.randomUUID();
  const t = now();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO ateliers (id, slug, settings, created_at) VALUES (?, ?, ?, ?)").bind(atelierId, slug, JSON.stringify(settings), t),
    env.DB.prepare("INSERT INTO users (id, atelier_id, role, email, name, password_hash, created_at) VALUES (?, ?, 'pro', ?, ?, ?, ?)").bind(
      userId,
      atelierId,
      email,
      name,
      await hashPassword(pw),
      t,
    ),
  ]);
  return json({ ok: true, slug }, { headers: { "set-cookie": await createSession(env, userId, "pro", url) } });
}

async function proMe(env: Env, req: Request) {
  const me = await requirePro(env, req);
  const a = await atelierById(env, me.atelierId);
  const counts = await env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM materials WHERE atelier_id = ?1) AS materials,
            (SELECT COUNT(*) FROM requests WHERE atelier_id = ?1 AND status = 'nouvelle') AS newRequests`,
  )
    .bind(a.id)
    .first<{ materials: number; newRequests: number }>();
  return json({ me: { name: me.name, email: me.email }, atelier: { slug: a.slug, demo: !!a.is_demo, settings: settingsOf(a) }, counts });
}

async function proStats(env: Env, req: Request) {
  const me = await requirePro(env, req);
  const since = now() - 30 * 86400_000;
  const r = await env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM requests WHERE atelier_id = ?1 AND created_at > ?2) AS requests30,
       (SELECT COALESCE(SUM(unit_price * quantity), 0) FROM requests WHERE atelier_id = ?1 AND created_at > ?2 AND status NOT IN ('refusee')) AS amount30,
       (SELECT COALESCE(SUM((unit_price - unit_cost) * quantity), 0) FROM requests WHERE atelier_id = ?1 AND created_at > ?2 AND status NOT IN ('refusee')) AS margin30,
       (SELECT COUNT(*) FROM users WHERE atelier_id = ?1 AND role = 'client') AS clients,
       (SELECT COUNT(*) FROM formulas WHERE atelier_id = ?1) AS formulas,
       (SELECT COUNT(*) FROM requests WHERE atelier_id = ?1 AND status IN ('nouvelle', 'acceptee', 'en_fabrication', 'prete')) AS open`,
  )
    .bind(me.atelierId, since)
    .first();
  // Matières les plus demandées
  const { results } = await env.DB.prepare("SELECT lines FROM requests WHERE atelier_id = ? AND created_at > ?").bind(me.atelierId, now() - 90 * 86400_000).all<{ lines: string }>();
  const use = new Map<string, number>();
  for (const row of results) for (const l of JSON.parse(row.lines) as { name: string }[]) use.set(l.name, (use.get(l.name) ?? 0) + 1);
  const top = [...use.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, n]) => ({ name, n }));
  return json({ ...r, top });
}

async function proMaterials(env: Env, req: Request, method: string, id: string | undefined) {
  const me = await requirePro(env, req);
  const a = await atelierById(env, me.atelierId);
  if (method === "GET") return json({ materials: await materialsOf(env, a.id) });
  demoGuard(a);
  if (method === "DELETE" && id) {
    await env.DB.prepare("DELETE FROM materials WHERE id = ? AND atelier_id = ?").bind(id, a.id).run();
    return json({ ok: true });
  }
  const m = cleanMaterial(await body(req));
  if (method === "PUT" && id) {
    const r = await env.DB.prepare(
      "UPDATE materials SET name = ?, family = ?, note = ?, tenacity = ?, impact = ?, price = ?, ifra = ?, description = ?, in_stock = ? WHERE id = ? AND atelier_id = ?",
    )
      .bind(m.name, m.family, m.note, m.tenacity, m.impact, m.price, m.ifra, m.description, m.inStock ? 1 : 0, id, a.id)
      .run();
    if (!r.meta.changes) throw new HttpError(404, "Matière introuvable.");
    return json({ id });
  }
  const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM materials WHERE atelier_id = ?").bind(a.id).first<{ n: number }>();
  if ((count?.n ?? 0) >= 600) throw new HttpError(400, "L'orgue est limité à 600 matières.");
  const newId = randomId(8);
  await env.DB.prepare(
    "INSERT INTO materials (id, atelier_id, name, family, note, tenacity, impact, price, ifra, description, in_stock, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(newId, a.id, m.name, m.family, m.note, m.tenacity, m.impact, m.price, m.ifra, m.description, m.inStock ? 1 : 0, now())
    .run();
  return json({ id: newId });
}

/** Import d'un orgue : les lignes déjà analysées côté navigateur sont revalidées ici */
async function proImport(env: Env, req: Request) {
  const me = await requirePro(env, req);
  const a = await atelierById(env, me.atelierId);
  demoGuard(a);
  const b = await body<{ rows?: unknown[]; replace?: boolean }>(req);
  if (!Array.isArray(b.rows) || !b.rows.length) throw new HttpError(400, "Aucune matière à importer.");
  if (b.rows.length > 600) throw new HttpError(400, "600 matières au maximum par import.");
  const rows = b.rows.map((r) => cleanMaterial({ ...(r as object), inStock: true }));
  const t = now();
  const stmts: D1PreparedStatement[] = [];
  if (b.replace) stmts.push(env.DB.prepare("DELETE FROM materials WHERE atelier_id = ?").bind(a.id));
  // Mise à jour si une matière du même nom existe déjà, sinon ajout
  const existing = b.replace ? new Map<string, string>() : new Map((await materialsOf(env, a.id)).map((m) => [m.name.toLowerCase(), m.id]));
  let added = 0;
  let updated = 0;
  for (const m of rows) {
    const id = existing.get(m.name.toLowerCase());
    if (id) {
      updated++;
      stmts.push(
        env.DB.prepare("UPDATE materials SET family = ?, note = ?, tenacity = ?, impact = ?, price = ?, ifra = ?, description = ? WHERE id = ?").bind(
          m.family,
          m.note,
          m.tenacity,
          m.impact,
          m.price,
          m.ifra,
          m.description,
          id,
        ),
      );
    } else {
      added++;
      const newId = randomId(8);
      existing.set(m.name.toLowerCase(), newId);
      stmts.push(
        env.DB.prepare(
          "INSERT INTO materials (id, atelier_id, name, family, note, tenacity, impact, price, ifra, description, in_stock, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)",
        ).bind(newId, a.id, m.name, m.family, m.note, m.tenacity, m.impact, m.price, m.ifra, m.description, t),
      );
    }
  }
  for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
  return json({ added, updated });
}

async function proSettings(env: Env, req: Request, method: string) {
  const me = await requirePro(env, req);
  const a = await atelierById(env, me.atelierId);
  if (method === "GET") return json({ settings: settingsOf(a), slug: a.slug });
  demoGuard(a);
  const s = cleanSettings(await body(req), settingsOf(a));
  await env.DB.prepare("UPDATE ateliers SET settings = ? WHERE id = ?").bind(JSON.stringify(s), a.id).run();
  return json({ settings: s });
}

async function proRequests(env: Env, req: Request, method: string, id: string | undefined, url: URL) {
  const me = await requirePro(env, req);
  if (method === "GET" && !id) {
    const status = url.searchParams.get("statut");
    const { results } = await env.DB.prepare(
      `SELECT r.*, u.name AS client_name, u.email AS client_email FROM requests r JOIN users u ON u.id = r.user_id
        WHERE r.atelier_id = ? ${status ? "AND r.status = ?" : ""} ORDER BY r.created_at DESC LIMIT 300`,
    )
      .bind(...(status ? [me.atelierId, status] : [me.atelierId]))
      .all<RequestRow>();
    return json({ requests: results.map((r) => toRequest(r, true)) });
  }
  const row = await env.DB.prepare(
    "SELECT r.*, u.name AS client_name, u.email AS client_email FROM requests r JOIN users u ON u.id = r.user_id WHERE r.id = ? AND r.atelier_id = ?",
  )
    .bind(id, me.atelierId)
    .first<RequestRow>();
  if (!row) throw new HttpError(404, "Demande introuvable.");
  if (method === "GET") {
    // Matières actuelles de l'orgue, pour la fiche de fabrication (prix, limites IFRA à jour)
    const mats = await materialsOf(env, me.atelierId);
    const s = settingsOf(await atelierById(env, me.atelierId));
    const r = toRequest(row, true);
    const ls = lines(
      (r.lines as { materialId: string; drops: number }[]).map((l) => ({ materialId: l.materialId, drops: l.drops })),
      mats,
    );
    return json({ request: r, materials: mats, pricing: s.pricing, ifra: ifra(ls, r.concentration.pct), missing: r.lines.length - ls.length });
  }
  const b = await body<{ status?: string; proNote?: string }>(req);
  if (b.status && !(b.status in STATUS_LABELS)) throw new HttpError(400, "Statut inconnu.");
  await env.DB.prepare("UPDATE requests SET status = COALESCE(?, status), pro_note = COALESCE(?, pro_note), updated_at = ? WHERE id = ?")
    .bind(b.status ?? null, b.proNote === undefined ? null : str(b.proNote, "Note", 600, false) ?? "", now(), row.id)
    .run();
  return json({ ok: true });
}

async function proClients(env: Env, req: Request) {
  const me = await requirePro(env, req);
  const { results } = await env.DB.prepare(
    `SELECT u.id, u.name, u.email, u.created_at AS createdAt,
            (SELECT COUNT(*) FROM formulas f WHERE f.user_id = u.id) AS formulas,
            (SELECT COUNT(*) FROM requests r WHERE r.user_id = u.id) AS requests,
            (SELECT COALESCE(SUM(unit_price * quantity), 0) FROM requests r WHERE r.user_id = u.id AND r.status <> 'refusee') AS amount,
            (SELECT MAX(created_at) FROM requests r WHERE r.user_id = u.id) AS lastRequest
       FROM users u WHERE u.atelier_id = ? AND u.role = 'client' ORDER BY u.created_at DESC LIMIT 500`,
  )
    .bind(me.atelierId)
    .all();
  return json({ clients: results });
}

/* ---------- Aiguillage ---------- */

export async function api(req: Request, env: Env, url: URL): Promise<Response> {
  const p = url.pathname.replace(/^\/api\//, "").split("/").filter(Boolean).map(decodeURIComponent);
  const m = req.method;

  // Côté client : /api/a/:slug/...
  if (p[0] === "a" && p[1]) {
    const slug = p[1];
    const sub = p[2] ?? "";
    if (sub === "" && m === "GET") return publicAtelier(env, req, slug);
    if (sub === "prix" && m === "POST") return quote(env, slug, req);
    if (sub === "inscription" && m === "POST") return clientSignup(env, slug, req, url);
    if (sub === "connexion" && m === "POST") return login(env, req, url, "client", (await atelierBySlug(env, slug)).id);
    if (sub === "deconnexion" && m === "POST") return json({ ok: true }, { headers: { "set-cookie": await destroySession(env, req, "client", url) } });
    if (sub === "formules") return clientFormulas(env, req, slug, m, p[3]);
    if (sub === "demandes" && (m === "GET" || m === "POST")) return clientRequests(env, req, slug, m);
  }

  // Côté atelier : /api/pro/...
  if (p[0] === "pro") {
    const sub = p[1] ?? "";
    if (sub === "inscription" && m === "POST") return proSignup(env, req, url);
    if (sub === "connexion" && m === "POST") return login(env, req, url, "pro", null);
    if (sub === "deconnexion" && m === "POST") return json({ ok: true }, { headers: { "set-cookie": await destroySession(env, req, "pro", url) } });
    if (sub === "moi" && m === "GET") return proMe(env, req);
    if (sub === "stats" && m === "GET") return proStats(env, req);
    if (sub === "matieres" && p[2] === "import" && m === "POST") return proImport(env, req);
    if (sub === "matieres") return proMaterials(env, req, m, p[2]);
    if (sub === "reglages" && (m === "GET" || m === "PUT")) return proSettings(env, req, m);
    if (sub === "demandes") return proRequests(env, req, m, p[2], url);
    if (sub === "clients" && m === "GET") return proClients(env, req);
  }

  throw new HttpError(404, "Adresse inconnue.");
}
