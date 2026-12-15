/** Types partagés entre le navigateur et le Worker. */

export type Family =
  | "hesperide"
  | "aromatique"
  | "vert"
  | "floral"
  | "fruite"
  | "epice"
  | "boise"
  | "ambre"
  | "musque"
  | "cuir"
  | "gourmand"
  | "marin"
  | "poudre";

export type Note = "tete" | "coeur" | "fond";

export const FAMILIES: Record<Family, { label: string; color: string }> = {
  hesperide: { label: "Hespéridé", color: "#E0A12E" },
  aromatique: { label: "Aromatique", color: "#6E9A4B" },
  vert: { label: "Vert", color: "#3F8F5A" },
  floral: { label: "Floral", color: "#D36C8C" },
  fruite: { label: "Fruité", color: "#E0704B" },
  epice: { label: "Épicé", color: "#B5502E" },
  boise: { label: "Boisé", color: "#8A6440" },
  ambre: { label: "Ambré", color: "#C0802F" },
  musque: { label: "Musqué", color: "#9488B6" },
  cuir: { label: "Cuir", color: "#5E4638" },
  gourmand: { label: "Gourmand", color: "#A8673E" },
  marin: { label: "Marin", color: "#3E8DAE" },
  poudre: { label: "Poudré", color: "#C59AB5" },
};

export const NOTES: Record<Note, string> = { tete: "Tête", coeur: "Cœur", fond: "Fond" };

/** Une matière de l'orgue d'un atelier (saisie ou importée par l'atelier) */
export interface Material {
  id: string;
  name: string;
  family: Family;
  note: Note;
  /** Ténacité typique sur mouillette, en heures */
  tenacity: number;
  /** Puissance olfactive relative, de 1 à 10 */
  impact: number;
  /** Prix d'achat en euros par kilo (jamais montré aux clients) */
  price: number;
  /** Limite IFRA catégorie 4 en % dans le produit fini, d'après le certificat du fournisseur ; null = non renseignée */
  ifra: number | null;
  description: string;
  inStock: boolean;
}

/** Ce que voit le client : pas de prix d'achat */
export type PublicMaterial = Omit<Material, "price">;

export interface FormulaItem {
  materialId: string;
  /** Nombre de gouttes dans le concentré */
  drops: number;
}

export interface Concentration {
  id: string;
  label: string;
  /** % de concentré dans le produit fini */
  pct: number;
}

export interface Bottle {
  ml: number;
  /** Coût du flacon vide, pompe et étiquette, en euros */
  cost: number;
}

export interface Pricing {
  concentrations: Concentration[];
  bottles: Bottle[];
  /** Alcool parfumeur, en euros par litre */
  alcoholPerLitre: number;
  /** Main-d'œuvre par flacon, en euros */
  labour: number;
  /** Coefficient appliqué au coût de revient pour obtenir le prix de vente */
  coefficient: number;
  /** Prix de vente minimum par flacon, en euros */
  minimum: number;
  /** Nombre de gouttes par gramme de concentré */
  dropsPerGram: number;
}

export interface Appearance {
  name: string;
  tagline: string;
  city: string;
  /** Couleur principale (boutons, accents) */
  color: string;
  /** Couleur de fond */
  paper: string;
  intro: string;
  /** Message montré après une demande de devis */
  thanks: string;
  /** Nombre maximum de matières par formule */
  maxMaterials: number;
}

export interface Settings {
  appearance: Appearance;
  pricing: Pricing;
}

export type RequestStatus = "nouvelle" | "acceptee" | "en_fabrication" | "prete" | "remise" | "refusee";

export const STATUS_LABELS: Record<RequestStatus, string> = {
  nouvelle: "Nouvelle",
  acceptee: "Acceptée",
  en_fabrication: "En fabrication",
  prete: "Prête",
  remise: "Remise au client",
  refusee: "Refusée",
};

export const DEFAULT_PRICING: Pricing = {
  concentrations: [
    { id: "edt", label: "Eau de toilette", pct: 12 },
    { id: "edp", label: "Eau de parfum", pct: 18 },
    { id: "extrait", label: "Extrait", pct: 25 },
  ],
  bottles: [
    { ml: 30, cost: 4.5 },
    { ml: 50, cost: 5.5 },
    { ml: 100, cost: 7.5 },
  ],
  alcoholPerLitre: 14,
  labour: 12,
  coefficient: 2.4,
  minimum: 39,
  dropsPerGram: 40,
};
