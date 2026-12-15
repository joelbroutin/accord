/**
 * Import de l'orgue d'un atelier depuis un tableur (CSV exporté d'Excel ou de LibreOffice).
 * Séparateur ; ou , ou tabulation, détecté automatiquement. Les en-têtes sont reconnus en français
 * avec ou sans accents ; les familles et étages acceptent aussi les libellés courants.
 */
import { FAMILIES, type Family, type Note } from "./types";

export interface ImportRow {
  name: string;
  family: Family;
  note: Note;
  tenacity: number;
  impact: number;
  price: number;
  ifra: number | null;
  description: string;
}

export interface ImportResult {
  rows: ImportRow[];
  errors: { line: number; message: string }[];
}

const norm = (s: string) =>
  s
    .replace(/œ/gi, "oe")
    .replace(/æ/gi, "ae")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, " ")
    .trim();

/** Découpe une ligne CSV en tenant compte des guillemets */
function split(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === sep) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const HEADERS: Record<keyof ImportRow, string[]> = {
  name: ["nom", "matiere", "matiere premiere", "name", "produit", "ingredient"],
  family: ["famille", "family", "famille olfactive"],
  note: ["note", "etage", "position", "pyramide"],
  tenacity: ["tenacite", "tenue", "tenacite h", "duree", "tenacity"],
  impact: ["impact", "puissance", "force", "intensite"],
  price: ["prix", "prix kg", "prix au kg", "prix kilo", "eur kg", "price", "cout"],
  ifra: ["ifra", "limite ifra", "ifra cat 4", "ifra 4", "limite", "max %"],
  description: ["description", "odeur", "commentaire", "notes"],
};

const FAMILY_WORDS: [Family, string[]][] = [
  ["hesperide", ["hesperide", "agrume", "agrumes", "citrus"]],
  ["aromatique", ["aromatique", "aromatic", "herbe", "herbes"]],
  ["vert", ["vert", "green"]],
  ["floral", ["floral", "fleur", "fleurs"]],
  ["fruite", ["fruite", "fruit", "fruity"]],
  ["epice", ["epice", "epices", "spicy"]],
  ["boise", ["boise", "bois", "woody"]],
  ["ambre", ["ambre", "oriental", "resineux", "balsamique", "amber"]],
  ["musque", ["musque", "musc", "musk"]],
  ["cuir", ["cuir", "leather", "fume"]],
  ["gourmand", ["gourmand", "vanille", "sucre"]],
  ["marin", ["marin", "ozonique", "aquatique", "marine"]],
  ["poudre", ["poudre", "powdery", "iris"]],
];

function family(s: string): Family | null {
  const n = norm(s);
  for (const [f, words] of FAMILY_WORDS) if (words.includes(n) || n === norm(FAMILIES[f].label)) return f;
  return null;
}

function note(s: string): Note | null {
  const n = norm(s);
  if (["tete", "top", "depart"].includes(n)) return "tete";
  if (["coeur", "heart", "milieu"].includes(n)) return "coeur";
  if (["fond", "base", "sillage"].includes(n)) return "fond";
  return null;
}

const number = (s: string) => {
  const v = Number(s.replace(/\s|€|%|h/gi, "").replace(",", "."));
  return Number.isFinite(v) ? v : NaN;
};

export function parseOrgan(text: string): ImportResult {
  const all = text.replace(/^﻿/, "").split(/\r?\n/);
  const lines = all.map((l, i) => ({ l, n: i + 1 })).filter((x) => x.l.trim());
  if (!lines.length) return { rows: [], errors: [{ line: 1, message: "Le fichier est vide." }] };
  const head = lines[0].l;
  const sep = [";", "\t", ","].sort((a, b) => head.split(b).length - head.split(a).length)[0];
  const cols = split(head, sep).map(norm);
  const idx = {} as Record<keyof ImportRow, number>;
  for (const k of Object.keys(HEADERS) as (keyof ImportRow)[]) idx[k] = cols.findIndex((c) => HEADERS[k].some((h) => c === h || c.startsWith(`${h} `)));
  const missing = (["name", "family", "note"] as const).filter((k) => idx[k] < 0);
  if (missing.length)
    return { rows: [], errors: [{ line: 1, message: `Colonnes obligatoires introuvables : ${missing.map((k) => ({ name: "Nom", family: "Famille", note: "Note" })[k]).join(", ")}.` }] };

  const rows: ImportRow[] = [];
  const errors: ImportResult["errors"] = [];
  for (const { l, n } of lines.slice(1)) {
    const c = split(l, sep);
    const get = (k: keyof ImportRow) => (idx[k] >= 0 ? c[idx[k]] ?? "" : "");
    const name = get("name");
    if (!name) {
      errors.push({ line: n, message: "Nom manquant." });
      continue;
    }
    const f = family(get("family"));
    if (!f) {
      errors.push({ line: n, message: `« ${name} » : famille « ${get("family")} » inconnue.` });
      continue;
    }
    const nt = note(get("note"));
    if (!nt) {
      errors.push({ line: n, message: `« ${name} » : note « ${get("note")} » inconnue (tête, cœur ou fond).` });
      continue;
    }
    const ten = number(get("tenacity"));
    const imp = number(get("impact"));
    const pr = number(get("price"));
    const lim = get("ifra") === "" ? null : number(get("ifra"));
    if (lim !== null && (Number.isNaN(lim) || lim < 0 || lim > 100)) {
      errors.push({ line: n, message: `« ${name} » : limite IFRA illisible.` });
      continue;
    }
    rows.push({
      name: name.slice(0, 80),
      family: f,
      note: nt,
      tenacity: Number.isFinite(ten) && ten > 0 ? Math.min(ten, 400) : nt === "tete" ? 1 : nt === "coeur" ? 6 : 48,
      impact: Number.isFinite(imp) ? Math.min(10, Math.max(1, Math.round(imp))) : 5,
      price: Number.isFinite(pr) && pr >= 0 ? pr : 0,
      ifra: lim,
      description: get("description").slice(0, 300),
    });
  }
  return { rows, errors };
}

/** Modèle de fichier à remplir, proposé au téléchargement */
export const TEMPLATE =
  "﻿Nom;Famille;Note;Ténacité (h);Impact (1-10);Prix (€/kg);Limite IFRA (%);Description\r\n" +
  "Bergamote;Hespéridé;Tête;1;6;95;;Zeste lumineux et légèrement floral\r\n" +
  "Rose;Floral;Cœur;8;7;0;;Rose fraîche et poudrée\r\n" +
  "Cèdre;Boisé;Fond;72;4;40;;Bois sec et crayonné\r\n";
