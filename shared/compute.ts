/**
 * Calculs d'une formule : proportions, pyramide, profil, évolution sur la peau,
 * contrôle IFRA, coût de revient, prix de vente et fiche de fabrication.
 * Fonctions pures, utilisées à l'identique dans le navigateur et le Worker.
 */
import type { Concentration, Family, FormulaItem, Material, Note, Pricing, PublicMaterial } from "./types";

export interface Line<M extends PublicMaterial = PublicMaterial> {
  material: M;
  drops: number;
  /** Part dans le concentré, en % */
  pct: number;
}

/** Associe les gouttes aux matières et calcule les parts ; ignore les matières inconnues ou à 0 goutte */
export function lines<M extends PublicMaterial>(items: FormulaItem[], materials: M[]): Line<M>[] {
  const byId = new Map(materials.map((m) => [m.id, m]));
  const kept = items.filter((i) => i.drops > 0 && byId.has(i.materialId));
  const total = kept.reduce((s, i) => s + i.drops, 0);
  return kept.map((i) => ({ material: byId.get(i.materialId)!, drops: i.drops, pct: total ? (i.drops / total) * 100 : 0 }));
}

export const totalDrops = (items: FormulaItem[]) => items.reduce((s, i) => s + Math.max(0, i.drops), 0);

/** Part de tête, de cœur et de fond (en % du concentré) */
export function pyramid(ls: Line[]): Record<Note, number> {
  const out: Record<Note, number> = { tete: 0, coeur: 0, fond: 0 };
  for (const l of ls) out[l.material.note] += l.pct;
  return out;
}

/** Profil olfactif perçu : part de chaque famille, pondérée par la puissance des matières */
export function profile(ls: Line[]): { family: Family; share: number }[] {
  const w = new Map<Family, number>();
  let total = 0;
  for (const l of ls) {
    const v = l.pct * l.material.impact;
    w.set(l.material.family, (w.get(l.material.family) ?? 0) + v);
    total += v;
  }
  return [...w.entries()].map(([family, v]) => ({ family, share: total ? v / total : 0 })).sort((a, b) => b.share - a.share);
}

/**
 * Évolution sur la peau : intensité de chaque étage dans le temps.
 * Modèle simple de décroissance exponentielle : une matière garde ~5 % de son intensité
 * au bout de sa ténacité (τ = ténacité / 3).
 */
export function evaporation(ls: Line[], hours = 24, steps = 48): { t: number; tete: number; coeur: number; fond: number }[] {
  const pts: { t: number; tete: number; coeur: number; fond: number }[] = [];
  for (let k = 0; k <= steps; k++) {
    const t = (hours * k) / steps;
    const p = { t, tete: 0, coeur: 0, fond: 0 };
    for (const l of ls) {
      const tau = Math.max(0.1, l.material.tenacity / 3);
      p[l.material.note] += l.pct * l.material.impact * Math.exp(-t / tau);
    }
    pts.push(p);
  }
  return pts;
}

/** Tenue estimée : heures avant que l'intensité tombe sous 10 % de son départ */
export function longevity(ls: Line[]): number {
  const start = ls.reduce((s, l) => s + l.pct * l.material.impact, 0);
  if (!start) return 0;
  for (let t = 0; t <= 96; t += 0.25) {
    let v = 0;
    for (const l of ls) v += l.pct * l.material.impact * Math.exp(-t / Math.max(0.1, l.material.tenacity / 3));
    if (v < start * 0.1) return t;
  }
  return 96;
}

export interface IfraCheck {
  materialId: string;
  name: string;
  /** % de la matière dans le produit fini */
  finished: number;
  limit: number | null;
  status: "ok" | "depasse" | "non_renseigne";
}

/** Contrôle IFRA : % de chaque matière dans le produit fini comparé à la limite saisie par l'atelier */
export function ifra(ls: Line[], concentrationPct: number): IfraCheck[] {
  return ls.map((l) => {
    const finished = (l.pct * concentrationPct) / 100;
    const limit = l.material.ifra;
    return {
      materialId: l.material.id,
      name: l.material.name,
      finished,
      limit,
      status: limit === null ? "non_renseigne" : finished > limit + 1e-9 ? "depasse" : "ok",
    };
  });
}

/** Densité moyenne retenue pour le concentré et l'alcool (g/ml) */
export const CONCENTRATE_DENSITY = 0.95;

export interface Batch {
  /** Grammes de concentré pour un flacon */
  concentrateGrams: number;
  /** Millilitres d'alcool pour un flacon */
  alcoholMl: number;
  materials: { id: string; name: string; pct: number; grams: number; drops: number }[];
}

/** Fiche de fabrication pour un flacon de `ml` à la concentration donnée */
export function batch(ls: Line<Material | PublicMaterial>[], ml: number, concentrationPct: number, dropsPerGram: number): Batch {
  const concentrateMl = (ml * concentrationPct) / 100;
  const concentrateGrams = concentrateMl * CONCENTRATE_DENSITY;
  return {
    concentrateGrams,
    alcoholMl: ml - concentrateMl,
    materials: ls.map((l) => {
      const grams = (concentrateGrams * l.pct) / 100;
      return { id: l.material.id, name: l.material.name, pct: l.pct, grams, drops: Math.round(grams * dropsPerGram) };
    }),
  };
}

export interface Cost {
  materials: number;
  alcohol: number;
  bottle: number;
  labour: number;
  /** Coût de revient total d'un flacon */
  total: number;
  /** Prix de vente d'un flacon, arrondi à l'euro */
  price: number;
}

/** Coût de revient et prix de vente d'un flacon */
export function cost(ls: Line<Material>[], ml: number, conc: Concentration, pricing: Pricing): Cost {
  const b = batch(ls, ml, conc.pct, pricing.dropsPerGram);
  const materials = ls.reduce((s, l) => s + ((b.concentrateGrams * l.pct) / 100 / 1000) * l.material.price, 0);
  const alcohol = (b.alcoholMl / 1000) * pricing.alcoholPerLitre;
  const bottle = pricing.bottles.find((x) => x.ml === ml)?.cost ?? 0;
  const labour = pricing.labour;
  const total = materials + alcohol + bottle + labour;
  const price = Math.max(pricing.minimum, Math.ceil(total * pricing.coefficient));
  return { materials, alcohol, bottle, labour, total, price };
}

export const euros = (n: number, decimals = n % 1 ? 2 : 0) =>
  n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: decimals, maximumFractionDigits: decimals });

export const pct = (n: number, d = 1) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: d, minimumFractionDigits: 0 })} %`;

/** Contrôles de cohérence d'une formule avant demande de devis */
export function problems(ls: Line[], conc: number, maxMaterials: number): string[] {
  const out: string[] = [];
  if (ls.length < 2) out.push("Ajoutez au moins deux matières.");
  if (ls.length > maxMaterials) out.push(`L'atelier limite les formules à ${maxMaterials} matières.`);
  const p = pyramid(ls);
  if (ls.length >= 2 && p.fond < 5) out.push("Votre parfum n'a presque pas de notes de fond : il ne tiendra pas sur la peau.");
  if (ifra(ls, conc).some((c) => c.status === "depasse")) out.push("Une matière dépasse sa limite de sécurité IFRA : réduisez-la.");
  return out;
}
