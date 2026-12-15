/** Tarifs et apparence de l'atelier. */
import { api } from "../../api";
import { euros } from "../../../shared/compute";
import type { Appearance, Pricing, Settings } from "../../../shared/types";
import { field, h, icon, toast } from "../../ui/dom";
import type { ProContext } from "./shell";

async function saveSettings(ctx: ProContext, patch: Partial<Settings>, btn: HTMLButtonElement, err: HTMLElement) {
  err.textContent = "";
  btn.disabled = true;
  try {
    const { settings } = await api<{ settings: Settings }>("pro/reglages", { method: "PUT", body: patch });
    ctx.atelier.settings = settings;
    toast("Réglages enregistrés.");
  } catch (e) {
    err.textContent = (e as Error).message;
  } finally {
    btn.disabled = false;
  }
}

const numIn = (v: number, step = "0.5", min = "0") => h("input", { type: "number", value: String(v), step, min });

export function renderPricing(ctx: ProContext): HTMLElement {
  document.title = "Tarifs · Accord";
  const ro = ctx.atelier.demo;
  const p: Pricing = structuredClone(ctx.atelier.settings.pricing);
  const err = h("p", { class: "form-err", role: "alert" });
  const example = h("div", { class: "example" });

  const alcohol = numIn(p.alcoholPerLitre);
  const labour = numIn(p.labour);
  const coef = numIn(p.coefficient, "0.1", "1");
  const min = numIn(p.minimum, "1");
  const dpg = numIn(p.dropsPerGram, "1", "10");

  const concBox = h("div", { class: "rows" });
  const bottleBox = h("div", { class: "rows" });

  function read() {
    p.alcoholPerLitre = Number(alcohol.value);
    p.labour = Number(labour.value);
    p.coefficient = Number(coef.value);
    p.minimum = Number(min.value);
    p.dropsPerGram = Number(dpg.value);
  }

  function paintExample() {
    read();
    // Exemple : 2 g de concentré à 60 €/kg en moyenne dans le flacon moyen
    const b = p.bottles[Math.floor((p.bottles.length - 1) / 2)];
    const c = p.concentrations[Math.floor((p.concentrations.length - 1) / 2)];
    if (!b || !c) return example.replaceChildren();
    const concMl = (b.ml * c.pct) / 100;
    const mat = ((concMl * 0.95) / 1000) * 120;
    const alc = ((b.ml - concMl) / 1000) * p.alcoholPerLitre;
    const total = mat + alc + b.cost + p.labour;
    const price = Math.max(p.minimum, Math.ceil(total * p.coefficient));
    example.replaceChildren(
      h("h3", null, `Exemple : ${c.label.toLowerCase()} de ${b.ml} ml`),
      h("p", { class: "muted small" }, "Avec des matières à 120 €/kg en moyenne."),
      h(
        "dl",
        { class: "dl dl-row" },
        h("div", null, h("dt", null, "Matières"), h("dd", null, euros(mat, 2))),
        h("div", null, h("dt", null, "Alcool"), h("dd", null, euros(alc, 2))),
        h("div", null, h("dt", null, "Flacon"), h("dd", null, euros(b.cost, 2))),
        h("div", null, h("dt", null, "Main-d'œuvre"), h("dd", null, euros(p.labour, 2))),
        h("div", null, h("dt", null, "Coût de revient"), h("dd", null, euros(total, 2))),
        h("div", { class: "dl-strong" }, h("dt", null, "Prix affiché"), h("dd", null, euros(price))),
      ),
    );
  }

  function paintRows() {
    concBox.replaceChildren(
      ...p.concentrations.map((c, i) => {
        const label = h("input", { value: c.label, maxlength: 40, "aria-label": "Nom" });
        const pct = h("input", { type: "number", value: String(c.pct), min: 1, max: 40, step: 0.5, "aria-label": "Pourcentage de concentré" });
        label.addEventListener("input", () => ((c.label = label.value), paintExample()));
        pct.addEventListener("input", () => ((c.pct = Number(pct.value)), paintExample()));
        return h(
          "div",
          { class: "row-edit" },
          label,
          h("span", { class: "suffix" }, pct, "%"),
          h("button", { class: "icon-btn", "aria-label": `Retirer ${c.label}`, disabled: p.concentrations.length <= 1, onclick: () => (p.concentrations.splice(i, 1), paintRows()) }, icon("close", 16)),
        );
      }),
      p.concentrations.length < 5 ? h("button", { class: "linklike small", onclick: () => (p.concentrations.push({ id: "", label: "Nouvelle", pct: 15 }), paintRows()) }, icon("plus", 14), " Ajouter une concentration") : "",
    );
    bottleBox.replaceChildren(
      ...p.bottles.map((b, i) => {
        const ml = h("input", { type: "number", value: String(b.ml), min: 5, max: 500, "aria-label": "Contenance" });
        const cost = h("input", { type: "number", value: String(b.cost), min: 0, step: 0.1, "aria-label": "Coût du flacon" });
        ml.addEventListener("input", () => ((b.ml = Number(ml.value)), paintExample()));
        cost.addEventListener("input", () => ((b.cost = Number(cost.value)), paintExample()));
        return h(
          "div",
          { class: "row-edit" },
          h("span", { class: "suffix" }, ml, "ml"),
          h("span", { class: "suffix" }, cost, "€ le flacon vide"),
          h("button", { class: "icon-btn", "aria-label": `Retirer ${b.ml} ml`, disabled: p.bottles.length <= 1, onclick: () => (p.bottles.splice(i, 1), paintRows()) }, icon("close", 16)),
        );
      }),
      p.bottles.length < 6 ? h("button", { class: "linklike small", onclick: () => (p.bottles.push({ ml: 15, cost: 3 }), paintRows()) }, icon("plus", 14), " Ajouter une contenance") : "",
    );
    paintExample();
  }
  [alcohol, labour, coef, min, dpg].forEach((x) => x.addEventListener("input", paintExample));
  paintRows();

  const save = h("button", { class: "btn btn-primary", disabled: ro }, "Enregistrer les tarifs");
  save.addEventListener("click", () => (read(), saveSettings(ctx, { pricing: p }, save, err)));

  return h(
    "div",
    { class: "page" },
    h("div", { class: "page-head" }, h("div", null, h("h1", null, "Tarifs"), h("p", { class: "muted" }, "Le prix affiché au client est calculé par le serveur : coût de revient × coefficient, arrondi à l'euro, jamais sous le minimum."))),
    h(
      "div",
      { class: "settings-grid" },
      h(
        "div",
        { class: "form" },
        h("section", { class: "card" }, h("h2", null, "Concentrations proposées"), h("p", { class: "muted small" }, "Part de concentré dans le produit fini."), concBox),
        h("section", { class: "card" }, h("h2", null, "Flacons"), bottleBox),
        h(
          "section",
          { class: "card" },
          h("h2", null, "Calcul du prix"),
          h(
            "div",
            { class: "form-2" },
            field("Alcool parfumeur (€/L)", alcohol),
            field("Main-d'œuvre par flacon (€)", labour),
            field("Coefficient", coef, "2 à 3 est courant en atelier."),
            field("Prix minimum par flacon (€)", min),
            field("Gouttes par gramme", dpg, "Sert à la fiche de fabrication."),
          ),
        ),
        err,
        save,
      ),
      h("aside", { class: "card sticky" }, example),
    ),
  );
}

export function renderAppearance(ctx: ProContext): HTMLElement {
  document.title = "Apparence · Accord";
  const ro = ctx.atelier.demo;
  const a: Appearance = { ...ctx.atelier.settings.appearance };
  const err = h("p", { class: "form-err", role: "alert" });
  const inputs = {
    name: h("input", { value: a.name, maxlength: 60 }),
    city: h("input", { value: a.city, maxlength: 60 }),
    tagline: h("input", { value: a.tagline, maxlength: 120 }),
    intro: h("textarea", { rows: 4, maxlength: 600 }, a.intro),
    thanks: h("textarea", { rows: 3, maxlength: 400 }, a.thanks),
    color: h("input", { type: "color", value: a.color }),
    paper: h("input", { type: "color", value: a.paper }),
    maxMaterials: h("input", { type: "number", min: 3, max: 40, value: String(a.maxMaterials) }),
  };
  const preview = h("div", { class: "preview" });
  function paint() {
    a.name = inputs.name.value;
    a.city = inputs.city.value;
    a.tagline = inputs.tagline.value;
    a.intro = inputs.intro.value;
    a.thanks = inputs.thanks.value;
    a.color = inputs.color.value;
    a.paper = inputs.paper.value;
    a.maxMaterials = Number(inputs.maxMaterials.value);
    preview.style.setProperty("--brand", a.color);
    preview.style.setProperty("--paper", a.paper);
    preview.replaceChildren(
      h("div", { class: "pv-head" }, h("strong", null, a.name || "Nom de l'atelier"), h("span", null, a.city)),
      h("p", { class: "pv-title" }, a.tagline || "Composez votre parfum"),
      h("p", { class: "pv-intro" }, a.intro),
      h("span", { class: "pv-btn" }, "Demander ce parfum"),
    );
  }
  Object.values(inputs).forEach((i) => i.addEventListener("input", paint));
  paint();
  const save = h("button", { class: "btn btn-primary", disabled: ro }, "Enregistrer l'apparence");
  save.addEventListener("click", () => saveSettings(ctx, { appearance: a }, save, err));
  return h(
    "div",
    { class: "page" },
    h("div", { class: "page-head" }, h("div", null, h("h1", null, "Apparence"), h("p", { class: "muted" }, "Votre compositeur porte votre nom et vos couleurs. Accord n'apparaît qu'en petit, en bas de page."))),
    h(
      "div",
      { class: "settings-grid" },
      h(
        "div",
        { class: "form" },
        h(
          "section",
          { class: "card form" },
          h("div", { class: "form-2" }, field("Nom de l'atelier", inputs.name), field("Ville", inputs.city)),
          field("Accroche", inputs.tagline),
          field("Texte d'accueil", inputs.intro),
          field("Message après une demande", inputs.thanks),
          h("div", { class: "form-3" }, field("Couleur principale", inputs.color), field("Fond", inputs.paper), field("Matières max. par formule", inputs.maxMaterials)),
        ),
        err,
        save,
      ),
      h("aside", { class: "sticky" }, h("p", { class: "muted small" }, "Aperçu"), preview),
    ),
  );
}
