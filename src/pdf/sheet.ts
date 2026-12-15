/** Fiche de fabrication d'une demande, en PDF A4. */
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { Batch } from "../../shared/compute";
import { NOTES, type Concentration } from "../../shared/types";
import { download, toast } from "../ui/dom";
import type { ProContext } from "../pages/pro/shell";

interface R {
  number: number;
  formulaName: string;
  lines: { name: string; note: keyof typeof NOTES; drops: number; pct: number }[];
  concentration: Concentration;
  bottle: number;
  quantity: number;
  client: { name: string };
  message: string;
  createdAt: number;
}

const clean = (s: string) => s.replace(/[  ]/g, " ").replace(/[’]/g, "'").replace(/œ/g, "oe").replace(/Œ/g, "OE");
const n2 = (x: number) => x.toFixed(2).replace(".", ",");

export async function sheetPdf(ctx: ProContext, r: R, b: Batch) {
  const doc = await PDFDocument.create();
  doc.setTitle(`Fiche de fabrication ${r.number}`);
  const page = doc.addPage([595.28, 841.89]);
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.12, 0.1, 0.1);
  const muted = rgb(0.42, 0.4, 0.38);
  const line = rgb(0.85, 0.83, 0.8);
  const L = 50;
  const R = 545;
  const text = (s: string, x: number, y: number, o: { size?: number; font?: typeof reg; color?: typeof ink; right?: boolean } = {}) => {
    const size = o.size ?? 10;
    const font = o.font ?? reg;
    const str = clean(s);
    const w = font.widthOfTextAtSize(str, size);
    page.drawText(str, { x: o.right ? x - w : x, y, size, font, color: o.color ?? ink });
  };

  let y = 790;
  text(ctx.atelier.settings.appearance.name, L, y, { font: bold, size: 12 });
  text(`Fiche de fabrication · demande n° ${r.number}`, R, y, { right: true, color: muted });
  y -= 36;
  text(r.formulaName, L, y, { font: bold, size: 22 });
  y -= 20;
  text(`${r.client.name} · ${r.quantity} flacon${r.quantity > 1 ? "s" : ""} de ${r.bottle} ml · ${r.concentration.label} (${r.concentration.pct} %)`, L, y, { color: muted });
  y -= 14;
  text(`Demande reçue le ${new Date(r.createdAt).toLocaleDateString("fr-FR")}`, L, y, { color: muted, size: 9 });

  y -= 36;
  const cols = [L, 250, 330, 410, R];
  const head = ["Matière", "Note", "Gouttes", "Par flacon", `Pour ${r.quantity}`];
  page.drawLine({ start: { x: L, y: y + 14 }, end: { x: R, y: y + 14 }, thickness: 0.8, color: line });
  head.forEach((t, i) => text(t.toUpperCase(), cols[i], y, { size: 8, font: bold, color: muted, right: i >= 2 }));
  page.drawLine({ start: { x: L, y: y - 7 }, end: { x: R, y: y - 7 }, thickness: 0.8, color: line });
  y -= 24;
  r.lines.forEach((l, i) => {
    const m = b.materials[i];
    text(l.name, cols[0], y);
    text(NOTES[l.note], cols[1], y, { color: muted });
    text(String(m.drops * r.quantity), cols[2], y, { right: true });
    text(`${n2(m.grams)} g`, cols[3], y, { right: true });
    text(`${n2(m.grams * r.quantity)} g`, cols[4], y, { right: true, font: bold });
    y -= 18;
  });
  page.drawLine({ start: { x: L, y: y + 8 }, end: { x: R, y: y + 8 }, thickness: 0.8, color: line });
  y -= 10;
  text("Concentré", cols[0], y, { font: bold });
  text(`${n2(b.concentrateGrams)} g`, cols[3], y, { right: true });
  text(`${n2(b.concentrateGrams * r.quantity)} g`, cols[4], y, { right: true, font: bold });
  y -= 18;
  text("Alcool parfumeur", cols[0], y, { font: bold });
  text(`${b.alcoholMl.toFixed(1).replace(".", ",")} ml`, cols[3], y, { right: true });
  text(`${(b.alcoholMl * r.quantity).toFixed(1).replace(".", ",")} ml`, cols[4], y, { right: true, font: bold });

  y -= 40;
  text("Étapes", L, y, { font: bold, size: 12 });
  const steps = [
    "Peser chaque matière au centième de gramme, en commençant par les notes de fond.",
    "Mélanger le concentré, puis ajouter l'alcool parfumeur.",
    "Laisser macérer au frais et à l'abri de la lumière (2 à 4 semaines).",
    "Refroidir, filtrer, mettre en flacon et étiqueter (allergènes, n° de lot).",
  ];
  steps.forEach((s, i) => {
    y -= 18;
    text(`${i + 1}.  ${s}`, L, y);
  });
  if (r.message) {
    y -= 34;
    text("Message du client", L, y, { font: bold, size: 12 });
    y -= 18;
    text(`« ${r.message.slice(0, 110)}${r.message.length > 110 ? "…" : ""} »`, L, y, { color: muted });
  }
  y -= 40;
  text("Lot n° ____________    Pesé par ____________    Date ____________", L, y);
  text("Quantités calculées avec une densité moyenne de 0,95 pour le concentré. Fiche générée par Accord.", L, 36, { size: 8, color: muted });

  download(`fabrication-${r.number}.pdf`, (await doc.save()) as BlobPart, "application/pdf");
  toast(`Fiche de la demande n° ${r.number} téléchargée.`);
}
