/** Visualisations d'une formule : pyramide, profil olfactif, évolution sur la peau. */
import { evaporation, type Line, pyramid, profile } from "../../shared/compute";
import { FAMILIES, NOTES, type Note } from "../../shared/types";
import { h } from "./dom";

const NOTE_COLORS: Record<Note, string> = { tete: "#E2B04A", coeur: "#C9708C", fond: "#7B5B45" };

const fmt = (n: number) => `${Math.round(n)} %`;

/** Pyramide : trois étages dont la largeur suit la part de chaque note */
export function pyramidChart(ls: Line[]) {
  const p = pyramid(ls);
  const rows: Note[] = ["tete", "coeur", "fond"];
  return h(
    "div",
    { class: "pyr", role: "img", "aria-label": `Pyramide olfactive : tête ${fmt(p.tete)}, cœur ${fmt(p.coeur)}, fond ${fmt(p.fond)}` },
    rows.map((n, i) =>
      h(
        "div",
        { class: "pyr-row" },
        h("span", { class: "pyr-label" }, NOTES[n]),
        h(
          "span",
          { class: "pyr-track", style: `--w:${30 + i * 35}%` },
          h("span", { class: "pyr-fill", style: `width:${Math.min(100, p[n])}%;background:${NOTE_COLORS[n]}` }),
        ),
        h("span", { class: "pyr-val" }, fmt(p[n])),
      ),
    ),
  );
}

/** Profil olfactif : barres horizontales par famille, pondérées par la puissance */
export function profileChart(ls: Line[]) {
  const pr = profile(ls).slice(0, 6);
  if (!pr.length) return h("p", { class: "muted small" }, "Ajoutez des matières pour voir le profil.");
  return h(
    "ul",
    { class: "prof" },
    pr.map(({ family, share }) =>
      h(
        "li",
        null,
        h("span", { class: "prof-name" }, h("i", { style: `background:${FAMILIES[family].color}` }), FAMILIES[family].label),
        h("span", { class: "prof-bar" }, h("span", { style: `width:${share * 100}%;background:${FAMILIES[family].color}` })),
        h("span", { class: "prof-val" }, fmt(share * 100)),
      ),
    ),
  );
}

/** Évolution sur la peau : trois aires empilées (tête, cœur, fond) sur 12 h, échelle de temps resserrée au début */
export function evolutionChart(ls: Line[]) {
  const W = 420;
  const H = 170;
  const pad = { l: 8, r: 8, t: 10, b: 26 };
  const HOURS = 12;
  const pts = evaporation(ls, HOURS, 96);
  const max = Math.max(1e-9, ...pts.map((p) => p.tete + p.coeur + p.fond));
  // Échelle racine carrée : la première heure, la plus riche, prend plus de place
  const x = (t: number) => pad.l + Math.sqrt(t / HOURS) * (W - pad.l - pad.r);
  const y = (v: number) => H - pad.b - (v / max) * (H - pad.t - pad.b);
  const area = (lo: (p: (typeof pts)[number]) => number, hi: (p: (typeof pts)[number]) => number) =>
    `M${pts.map((p) => `${x(p.t).toFixed(1)},${y(hi(p)).toFixed(1)}`).join("L")}L${[...pts]
      .reverse()
      .map((p) => `${x(p.t).toFixed(1)},${y(lo(p)).toFixed(1)}`)
      .join("L")}Z`;
  const ticks = [0, 0.25, 1, 2, 4, 8, 12];
  const label = (t: number) => (t === 0 ? "0" : t < 1 ? "15 min" : `${t} h`);
  const svg = `<svg viewBox="0 0 ${W} ${H}" class="evo" role="img" aria-label="Évolution du parfum sur la peau pendant 12 heures">
    ${ticks.map((t) => `<line x1="${x(t)}" x2="${x(t)}" y1="${pad.t}" y2="${H - pad.b}" class="evo-grid"/>`).join("")}
    <path d="${area((p) => 0, (p) => p.fond)}" fill="${NOTE_COLORS.fond}" opacity=".9"/>
    <path d="${area((p) => p.fond, (p) => p.fond + p.coeur)}" fill="${NOTE_COLORS.coeur}" opacity=".85"/>
    <path d="${area((p) => p.fond + p.coeur, (p) => p.fond + p.coeur + p.tete)}" fill="${NOTE_COLORS.tete}" opacity=".85"/>
    ${ticks.map((t) => `<text x="${x(t)}" y="${H - 8}" text-anchor="${t === 0 ? "start" : t === HOURS ? "end" : "middle"}">${label(t)}</text>`).join("")}
  </svg>`;
  return h(
    "div",
    null,
    h("div", { html: svg }),
    h(
      "p",
      { class: "evo-legend" },
      (["tete", "coeur", "fond"] as Note[]).map((n) => h("span", null, h("i", { style: `background:${NOTE_COLORS[n]}` }), NOTES[n])),
    ),
  );
}

export { NOTE_COLORS };
