import { describe, expect, it } from "vitest";
import { batch, cost, evaporation, ifra, lines, longevity, problems, profile, pyramid, totalDrops } from "../shared/compute";
import { parseOrgan, TEMPLATE } from "../shared/csv";
import { DEFAULT_PRICING, type Material } from "../shared/types";

const m = (id: string, over: Partial<Material> = {}): Material => ({
  id,
  name: id,
  family: "floral",
  note: "coeur",
  tenacity: 6,
  impact: 5,
  price: 100,
  ifra: null,
  description: "",
  inStock: true,
  ...over,
});

const ORGAN = [
  m("berga", { family: "hesperide", note: "tete", tenacity: 1, price: 100, ifra: 0.4 }),
  m("rose", { price: 300 }),
  m("cedre", { family: "boise", note: "fond", tenacity: 72, impact: 4, price: 40 }),
];

describe("proportions", () => {
  it("convertit les gouttes en % du concentré et ignore les matières inconnues", () => {
    const ls = lines(
      [
        { materialId: "berga", drops: 10 },
        { materialId: "rose", drops: 20 },
        { materialId: "cedre", drops: 10 },
        { materialId: "inconnue", drops: 50 },
        { materialId: "rose", drops: 0 },
      ],
      ORGAN,
    );
    expect(ls.map((l) => [l.material.id, l.pct])).toEqual([
      ["berga", 25],
      ["rose", 50],
      ["cedre", 25],
    ]);
    expect(pyramid(ls)).toEqual({ tete: 25, coeur: 50, fond: 25 });
    expect(totalDrops([{ materialId: "x", drops: 3 }, { materialId: "y", drops: 4 }])).toBe(7);
  });

  it("pondère le profil par la puissance des matières", () => {
    const ls = lines([{ materialId: "rose", drops: 1 }, { materialId: "cedre", drops: 1 }], ORGAN);
    const p = profile(ls);
    expect(p[0].family).toBe("floral");
    expect(p[0].share).toBeCloseTo(5 / 9);
  });
});

describe("évolution sur la peau", () => {
  it("fait disparaître la tête avant le fond", () => {
    const ls = lines([{ materialId: "berga", drops: 10 }, { materialId: "cedre", drops: 10 }], ORGAN);
    const pts = evaporation(ls, 24, 24);
    expect(pts[0].tete).toBeGreaterThan(pts[0].fond);
    expect(pts[6].tete).toBeLessThan(pts[6].fond);
    expect(pts[24].tete).toBeLessThan(1e-6);
    expect(longevity(ls)).toBeGreaterThan(8);
    expect(longevity(lines([{ materialId: "berga", drops: 10 }], ORGAN))).toBeLessThanOrEqual(1);
  });
});

describe("IFRA", () => {
  it("compare le % dans le produit fini à la limite de l'atelier", () => {
    // bergamote à 10 % du concentré, eau de parfum à 18 % → 1,8 % dans le produit fini, limite 0,4 %
    const ls = lines([{ materialId: "berga", drops: 1 }, { materialId: "rose", drops: 9 }], ORGAN);
    const c = ifra(ls, 18);
    expect(c[0].finished).toBeCloseTo(1.8);
    expect(c[0].status).toBe("depasse");
    expect(c[1].status).toBe("non_renseigne");
    // à 2 % du concentré : 0,36 % → conforme
    const ok = ifra(lines([{ materialId: "berga", drops: 2 }, { materialId: "rose", drops: 98 }], ORGAN), 18);
    expect(ok[0].status).toBe("ok");
  });

  it("signale les problèmes de formule", () => {
    expect(problems(lines([{ materialId: "rose", drops: 5 }], ORGAN), 18, 12)).toContain("Ajoutez au moins deux matières.");
    const noBase = lines([{ materialId: "berga", drops: 1 }, { materialId: "rose", drops: 50 }], ORGAN);
    expect(problems(noBase, 18, 12).some((p) => p.includes("notes de fond"))).toBe(true);
  });
});

describe("fabrication et prix", () => {
  const ls = lines([{ materialId: "rose", drops: 50 }, { materialId: "cedre", drops: 50 }], ORGAN);

  it("calcule les grammes et les gouttes pour un flacon", () => {
    const b = batch(ls, 50, 20, 40); // 10 ml de concentré
    expect(b.concentrateGrams).toBeCloseTo(9.5);
    expect(b.alcoholMl).toBeCloseTo(40);
    expect(b.materials[0].grams).toBeCloseTo(4.75);
    expect(b.materials[0].drops).toBe(190);
  });

  it("calcule le coût de revient et le prix de vente", () => {
    const conc = { id: "edp", label: "EDP", pct: 20 };
    const c = cost(ls, 50, conc, { ...DEFAULT_PRICING, minimum: 0 });
    // rose : 4,75 g à 300 €/kg = 1,425 € ; cèdre : 4,75 g à 40 €/kg = 0,19 €
    expect(c.materials).toBeCloseTo(1.615);
    expect(c.alcohol).toBeCloseTo(0.04 * DEFAULT_PRICING.alcoholPerLitre);
    expect(c.bottle).toBe(5.5);
    expect(c.total).toBeCloseTo(c.materials + c.alcohol + c.bottle + DEFAULT_PRICING.labour);
    expect(c.price).toBe(Math.ceil(c.total * DEFAULT_PRICING.coefficient));
    expect(cost(ls, 50, conc, DEFAULT_PRICING).price).toBeGreaterThanOrEqual(DEFAULT_PRICING.minimum);
  });
});

describe("import de l'orgue", () => {
  it("lit le modèle fourni", () => {
    const r = parseOrgan(TEMPLATE);
    expect(r.errors).toEqual([]);
    expect(r.rows).toHaveLength(3);
    expect(r.rows[0]).toMatchObject({ name: "Bergamote", family: "hesperide", note: "tete", tenacity: 1, impact: 6, price: 95, ifra: null });
    expect(r.rows[1].family).toBe("floral");
    expect(r.rows[2]).toMatchObject({ note: "fond", tenacity: 72 });
  });

  it("accepte virgules, guillemets et libellés variés, et signale les lignes fautives", () => {
    const csv = 'Matière,famille,étage,Prix au kg,Limite IFRA\n"Ambre, chaud",oriental,base,"12,5",\nNéroli,Fleur,Coeur,300,1.5\nTruc,Inconnue,Tete,1,\nMachin,Bois,Haut,1,';
    const r = parseOrgan(csv);
    expect(r.rows.map((x) => [x.name, x.family, x.note, x.price, x.ifra])).toEqual([
      ["Ambre, chaud", "ambre", "fond", 12.5, null],
      ["Néroli", "floral", "coeur", 300, 1.5],
    ]);
    expect(r.errors.map((e) => e.line)).toEqual([4, 5]);
  });

  it("refuse un fichier sans les colonnes obligatoires", () => {
    expect(parseOrgan("Produit;Prix\nX;1").errors[0].message).toContain("Famille");
  });
});
