/**
 * Génère migrations/0002_demo.sql : l'atelier de démonstration, son orgue, un compte pro,
 * quelques clients fictifs avec leurs formules et leurs demandes de devis.
 * Lancement : npx vite-node scripts/demo.ts
 */
import { writeFileSync } from "node:fs";
import { webcrypto as crypto } from "node:crypto";
import { DEMO_ORGAN } from "../shared/demo-organ";
import { cost, lines } from "../shared/compute";
import { toB64url } from "../shared/encoding";
import { DEFAULT_PRICING, type Material, type RequestStatus, type Settings } from "../shared/types";

export const DEMO = {
  slug: "atelier-embruns",
  pro: { email: "atelier@demo-accord.fr", password: "embruns-demo" },
  client: { email: "client@demo-accord.fr", password: "client-demo" },
};

async function hash(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 100_000 }, key, 256);
  return `pbkdf2$100000$${toB64url(salt)}$${toB64url(new Uint8Array(bits))}`;
}

const q = (v: unknown) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

async function main() {
  const out: string[] = ["-- Atelier de démonstration (généré par scripts/demo.ts)"];
  const atelierId = "demo-atelier-embruns";
  const t0 = Date.UTC(2026, 11, 15, 9, 0);
  const settings: Settings = {
    appearance: {
      name: "Atelier Embruns",
      tagline: "Parfums sur mesure, composés face à la mer",
      city: "Wimereux",
      color: "#2F5D62",
      paper: "#F4F0E8",
      intro:
        "Choisissez vos matières dans notre orgue de 50 notes, dosez-les goutte à goutte et écoutez votre parfum évoluer heure par heure. Nous le fabriquons à l'atelier, à la main, et vous le remettons en flacon.",
      thanks: "Merci ! Nous vérifions votre formule et vous recontactons sous 48 h pour fixer le retrait de votre flacon à l'atelier.",
      maxMaterials: 12,
    },
    pricing: DEFAULT_PRICING,
  };
  out.push(`INSERT INTO ateliers (id, slug, settings, is_demo, next_request, created_at) VALUES (${q(atelierId)}, ${q(DEMO.slug)}, ${q(JSON.stringify(settings))}, 1, 10, ${t0});`);

  const mats: Material[] = DEMO_ORGAN.map(([name, family, note, tenacity, impact, price, ifra, description], i) => ({
    id: `dm${String(i + 1).padStart(2, "0")}`,
    name,
    family,
    note,
    tenacity,
    impact,
    price,
    ifra,
    description,
    inStock: name !== "Tubéreuse", // une rupture de stock pour la démo
  }));
  const rows = mats.map(
    (m) =>
      `(${q(m.id)}, ${q(atelierId)}, ${q(m.name)}, ${q(m.family)}, ${q(m.note)}, ${m.tenacity}, ${m.impact}, ${m.price}, ${q(m.ifra)}, ${q(m.description)}, ${m.inStock ? 1 : 0}, ${t0})`,
  );
  out.push(`INSERT INTO materials (id, atelier_id, name, family, note, tenacity, impact, price, ifra, description, in_stock, created_at) VALUES\n${rows.join(",\n")};`);

  out.push(
    `INSERT INTO users (id, atelier_id, role, email, name, password_hash, created_at) VALUES (${q("demo-pro")}, ${q(atelierId)}, 'pro', ${q(DEMO.pro.email)}, ${q("Claire Delpierre")}, ${q(await hash(DEMO.pro.password))}, ${t0});`,
  );

  const clients = [
    ["demo-client", DEMO.client.email, "Camille Martin", DEMO.client.password],
    ["dc2", "julien.leroy@example.com", "Julien Leroy", null],
    ["dc3", "ines.haddad@example.com", "Inès Haddad", null],
    ["dc4", "paul.vasseur@example.com", "Paul Vasseur", null],
    ["dc5", "lea.fontaine@example.com", "Léa Fontaine", null],
  ] as const;
  for (const [id, email, name, pw] of clients)
    out.push(
      `INSERT INTO users (id, atelier_id, role, email, name, password_hash, created_at) VALUES (${q(id)}, ${q(atelierId)}, 'client', ${q(email)}, ${q(name)}, ${q(await hash(pw ?? crypto.randomUUID()))}, ${t0});`,
    );

  const byName = (n: string) => mats.find((m) => m.name === n)!.id;
  const F = (spec: [string, number][]) => spec.map(([n, d]) => ({ materialId: byName(n), drops: d }));
  const formulas: { id: string; user: string; name: string; items: ReturnType<typeof F>; conc: string; ml: number }[] = [
    { id: "df1", user: "demo-client", name: "Marée basse", conc: "edp", ml: 50, items: F([["Bergamote", 4], ["Accord marin", 8], ["Sel marin", 10], ["Algue", 4], ["Cèdre", 12], ["Musc blanc", 14], ["Bois ambré", 6]]) },
    { id: "df2", user: "demo-client", name: "Dimanche matin", conc: "edt", ml: 30, items: F([["Mandarine", 10], ["Thé vert", 12], ["Fleur d'oranger", 8], ["Musc poudré", 14], ["Santal", 6]]) },
    { id: "df3", user: "dc2", name: "Atelier bois", conc: "extrait", ml: 50, items: F([["Poivre rose", 6], ["Cardamome", 6], ["Vétiver", 12], ["Cèdre", 14], ["Accord cuir", 6], ["Encens", 6], ["Ambre", 10]]) },
    { id: "df4", user: "dc3", name: "Jardin de nuit", conc: "edp", ml: 100, items: F([["Poire", 6], ["Jasmin", 12], ["Rose", 8], ["Iris", 6], ["Vanille", 10], ["Musc blanc", 12]]) },
    { id: "df5", user: "dc4", name: "Feu de grève", conc: "edp", ml: 50, items: F([["Citron", 6], ["Romarin", 6], ["Bouleau fumé", 3], ["Patchouli", 8], ["Labdanum", 8], ["Fève tonka", 10]]) },
    { id: "df6", user: "dc5", name: "Pâtisserie du port", conc: "edp", ml: 30, items: F([["Mandarine", 8], ["Café", 6], ["Caramel", 8], ["Vanille", 12], ["Fève tonka", 10], ["Musc poudré", 8]]) },
  ];
  for (const f of formulas)
    out.push(
      `INSERT INTO formulas (id, atelier_id, user_id, name, items, concentration, bottle, created_at, updated_at) VALUES (${q(f.id)}, ${q(atelierId)}, ${q(f.user)}, ${q(f.name)}, ${q(JSON.stringify(f.items))}, ${q(f.conc)}, ${f.ml}, ${t0}, ${t0});`,
    );

  // Demandes de devis, à différents stades (dates relatives au déploiement : la démo garde un historique crédible)
  const reqs: [string, number, RequestStatus, number, string, string][] = [
    ["df1", 1, "remise", 26, "Pour l'anniversaire de ma sœur, si possible avec un ruban bleu.", "Remis le samedi, ravie !"],
    ["df3", 2, "remise", 21, "", "Concentration extrait : bien prévenir le client de la tenue."],
    ["df6", 1, "refusee", 18, "", "Doublon de la demande précédente."],
    ["df4", 1, "prete", 9, "Je passe la semaine prochaine.", "Flacon prêt, sur l'étagère du fond."],
    ["df5", 1, "en_fabrication", 5, "Un peu moins fumé si vous le jugez utile.", "Bouleau réduit à 2 gouttes, validé par le client par téléphone."],
    ["df2", 2, "acceptee", 3, "Deux flacons de 30 ml pour offrir.", ""],
    ["df6", 1, "nouvelle", 1, "Est-ce que je peux venir le sentir avant ?", ""],
    ["df1", 1, "nouvelle", 0.2, "", ""],
    ["df4", 1, "nouvelle", 0.1, "Même formule, mais en eau de toilette ?", ""],
  ];
  let n = 1;
  for (const [fid, qty, status, daysAgo, msg, note] of reqs) {
    const f = formulas.find((x) => x.id === fid)!;
    const conc = settings.pricing.concentrations.find((c) => c.id === f.conc)!;
    const ls = lines(f.items, mats);
    const c = cost(ls, f.ml, conc, settings.pricing);
    const snap = ls.map((l) => ({ materialId: l.material.id, name: l.material.name, family: l.material.family, note: l.material.note, drops: l.drops, pct: l.pct }));
    const at = t0 - Math.round(daysAgo * 86400_000);
    out.push(
      `INSERT INTO requests (id, number, atelier_id, user_id, formula_name, lines, concentration, bottle, quantity, unit_price, unit_cost, message, status, pro_note, created_at, updated_at) VALUES (${q(`dr${n}`)}, ${n}, ${q(atelierId)}, ${q(f.user)}, ${q(f.name)}, ${q(JSON.stringify(snap))}, ${q(JSON.stringify(conc))}, ${f.ml}, ${qty}, ${c.price}, ${Math.round(c.total * 100) / 100}, ${q(msg)}, ${q(status)}, ${q(note)}, ${at}, ${at});`,
    );
    n++;
  }
  writeFileSync(new URL("../migrations/0002_demo.sql", import.meta.url), out.join("\n\n") + "\n");
  console.log(`0002_demo.sql : ${mats.length} matières, ${clients.length} clients, ${formulas.length} formules, ${reqs.length} demandes`);
}

main();
