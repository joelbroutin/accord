/** Orgue de l'atelier : liste, ajout, modification, import CSV. */
import { api } from "../../api";
import { euros } from "../../../shared/compute";
import { parseOrgan, TEMPLATE, type ImportResult } from "../../../shared/csv";
import { FAMILIES, NOTES, type Family, type Material, type Note } from "../../../shared/types";
import { confirmBox, download, field, h, icon, modal, toast } from "../../ui/dom";
import type { ProContext } from "./shell";

export async function renderOrgan(ctx: ProContext): Promise<HTMLElement> {
  document.title = "Orgue · Accord";
  const ro = ctx.atelier.demo;
  let materials = (await api<{ materials: Material[] }>("pro/matieres")).materials;
  const filter = { q: "", family: "" as Family | "" };
  const body = h("tbody");
  const count = h("p", { class: "muted" });

  const reload = async () => {
    materials = (await api<{ materials: Material[] }>("pro/matieres")).materials;
    paint();
  };

  function paint() {
    const q = filter.q.toLowerCase();
    const shown = materials.filter((m) => (!filter.family || m.family === filter.family) && (!q || m.name.toLowerCase().includes(q)));
    count.textContent = `${materials.length} matière${materials.length > 1 ? "s" : ""}, dont ${materials.filter((m) => !m.inStock).length} en rupture. Les clients ne voient jamais vos prix d'achat.`;
    body.replaceChildren(
      ...shown.map((m) =>
        h(
          "tr",
          { class: m.inStock ? "" : "is-off" },
          h("td", null, h("span", { class: "dot", style: `--c:${FAMILIES[m.family].color}` }), " ", h("strong", null, m.name), m.inStock ? null : h("span", { class: "pill pill-refusee" }, "Rupture"), h("small", { class: "block muted" }, m.description)),
          h("td", { class: "hide-sm" }, FAMILIES[m.family].label),
          h("td", null, NOTES[m.note]),
          h("td", { class: "num hide-sm" }, `${String(m.tenacity).replace(".", ",")} h`),
          h("td", { class: "num hide-sm" }, String(m.impact)),
          h("td", { class: "num" }, `${euros(m.price)}/kg`),
          h("td", { class: "num hide-sm" }, m.ifra === null ? h("span", { class: "muted" }, "—") : `${String(m.ifra).replace(".", ",")} %`),
          h(
            "td",
            { class: "actions" },
            ro ? null : h("button", { class: "icon-btn", "aria-label": `Modifier ${m.name}`, onclick: () => editModal(m, reload) }, icon("edit", 16)),
            ro
              ? null
              : h(
                  "button",
                  {
                    class: "icon-btn",
                    "aria-label": `Supprimer ${m.name}`,
                    onclick: async () => {
                      if (!(await confirmBox("Supprimer cette matière ?", `${m.name} disparaît de l'orgue et du compositeur. Les demandes déjà reçues la gardent.`, "Supprimer", true))) return;
                      await api(`pro/matieres/${m.id}`, { method: "DELETE" });
                      toast(`${m.name} supprimée.`);
                      reload();
                    },
                  },
                  icon("trash", 16),
                ),
          ),
        ),
      ),
    );
    if (!shown.length) body.append(h("tr", null, h("td", { colspan: 8, class: "empty" }, materials.length ? "Aucune matière ne correspond." : "Votre orgue est vide. Importez votre tableur ou ajoutez vos matières une à une.")));
  }

  const search = h("input", { type: "search", placeholder: "Rechercher", "aria-label": "Rechercher une matière" });
  search.addEventListener("input", () => ((filter.q = search.value), paint()));
  const fam = h("select", { "aria-label": "Famille" }, h("option", { value: "" }, "Toutes les familles"), (Object.keys(FAMILIES) as Family[]).map((f) => h("option", { value: f }, FAMILIES[f].label)));
  fam.addEventListener("change", () => ((filter.family = fam.value as Family | ""), paint()));
  paint();

  return h(
    "div",
    { class: "page" },
    h(
      "div",
      { class: "page-head" },
      h("div", null, h("h1", null, "Orgue"), count),
      h(
        "div",
        { class: "head-actions" },
        h("button", { class: "btn btn-ghost", disabled: ro, onclick: () => importModal(reload) }, icon("upload", 16), "Importer un tableur"),
        h("button", { class: "btn btn-primary", disabled: ro, onclick: () => editModal(null, reload) }, icon("plus", 16), "Ajouter"),
      ),
    ),
    h("div", { class: "toolbar" }, h("div", { class: "search" }, icon("search", 16), search), fam),
    h(
      "div",
      { class: "card card-flush scroll-x" },
      h(
        "table",
        { class: "table" },
        h(
          "thead",
          null,
          h(
            "tr",
            null,
            h("th", null, "Matière"),
            h("th", { class: "hide-sm" }, "Famille"),
            h("th", null, "Note"),
            h("th", { class: "num hide-sm", title: "Tenue sur mouillette" }, "Ténacité"),
            h("th", { class: "num hide-sm", title: "Puissance de 1 à 10" }, "Impact"),
            h("th", { class: "num" }, "Achat"),
            h("th", { class: "num hide-sm", title: "Limite dans le produit fini, d'après vos certificats" }, "IFRA"),
            h("th", null),
          ),
        ),
        body,
      ),
    ),
  );
}

function editModal(m: Material | null, done: () => void) {
  const name = h("input", { value: m?.name ?? "", maxlength: 80 });
  const family = h("select", null, (Object.keys(FAMILIES) as Family[]).map((f) => h("option", { value: f, selected: m?.family === f }, FAMILIES[f].label)));
  const note = h("select", null, (Object.keys(NOTES) as Note[]).map((n) => h("option", { value: n, selected: (m?.note ?? "coeur") === n }, NOTES[n])));
  const tenacity = h("input", { type: "number", min: 0.1, max: 400, step: 0.5, value: String(m?.tenacity ?? 24) });
  const impact = h("input", { type: "number", min: 1, max: 10, step: 1, value: String(m?.impact ?? 5) });
  const price = h("input", { type: "number", min: 0, step: 0.5, value: String(m?.price ?? "") });
  const ifra = h("input", { type: "number", min: 0, max: 100, step: 0.01, value: m?.ifra === null || m?.ifra === undefined ? "" : String(m.ifra), placeholder: "Aucune" });
  const desc = h("textarea", { rows: 2, maxlength: 300, placeholder: "Ce que le client lira : « zeste frais, lumineux »…" }, m?.description ?? "");
  const stock = h("input", { type: "checkbox", checked: m ? m.inStock : true });
  const err = h("p", { class: "form-err", role: "alert" });
  const save = h("button", { class: "btn btn-primary" }, m ? "Enregistrer" : "Ajouter");
  const close = modal({
    title: m ? m.name : "Nouvelle matière",
    body: h(
      "div",
      { class: "form" },
      field("Nom affiché aux clients", name),
      h("div", { class: "form-2" }, field("Famille", family), field("Étage", note)),
      h("div", { class: "form-3" }, field("Ténacité (h)", tenacity), field("Impact (1-10)", impact), field("Prix d'achat (€/kg)", price)),
      field("Limite IFRA (% du produit fini)", ifra, "Reportez la valeur du certificat IFRA de votre fournisseur. Laissez vide s'il n'y a pas de restriction."),
      field("Description", desc),
      h("label", { class: "check" }, stock, " En stock (visible dans le compositeur)"),
      err,
    ),
    actions: [h("button", { class: "btn btn-ghost", onclick: () => close() }, "Annuler"), save],
  });
  save.addEventListener("click", async () => {
    save.disabled = true;
    try {
      const b = {
        name: name.value,
        family: family.value,
        note: note.value,
        tenacity: Number(tenacity.value),
        impact: Number(impact.value),
        price: Number(price.value || 0),
        ifra: ifra.value === "" ? null : Number(ifra.value),
        description: desc.value,
        inStock: stock.checked,
      };
      if (m) await api(`pro/matieres/${m.id}`, { method: "PUT", body: b });
      else await api("pro/matieres", { body: b });
      close();
      toast(m ? `${b.name} enregistrée.` : `${b.name} ajoutée à l'orgue.`);
      done();
    } catch (e) {
      err.textContent = (e as Error).message;
      save.disabled = false;
    }
  });
}

function importModal(done: () => void) {
  let parsed: ImportResult | null = null;
  const file = h("input", { type: "file", accept: ".csv,.txt,text/csv" });
  const preview = h("div", { class: "import-preview" });
  const replace = h("input", { type: "checkbox" });
  const go = h("button", { class: "btn btn-primary", disabled: true }, "Importer");
  const err = h("p", { class: "form-err", role: "alert" });
  file.addEventListener("change", async () => {
    const f = file.files?.[0];
    if (!f) return;
    let text = await f.text();
    // Les exports Excel en Windows-1252 apparaissent avec des caractères de remplacement
    if (text.includes("�")) text = new TextDecoder("windows-1252").decode(await f.arrayBuffer());
    parsed = parseOrgan(text);
    go.disabled = !parsed.rows.length;
    go.textContent = parsed.rows.length ? `Importer ${parsed.rows.length} matière${parsed.rows.length > 1 ? "s" : ""}` : "Importer";
    preview.replaceChildren(
      parsed.rows.length
        ? h(
            "table",
            { class: "table table-tight" },
            h("thead", null, h("tr", null, h("th", null, "Nom"), h("th", null, "Famille"), h("th", null, "Note"), h("th", { class: "num" }, "€/kg"), h("th", { class: "num" }, "IFRA"))),
            h(
              "tbody",
              null,
              parsed.rows.slice(0, 8).map((r) => h("tr", null, h("td", null, r.name), h("td", null, FAMILIES[r.family].label), h("td", null, NOTES[r.note]), h("td", { class: "num" }, String(r.price)), h("td", { class: "num" }, r.ifra === null ? "—" : String(r.ifra)))),
            ),
          )
        : h("p", { class: "muted" }, "Aucune ligne valide."),
      parsed.rows.length > 8 ? h("p", { class: "muted small" }, `… et ${parsed.rows.length - 8} autres.`) : "",
      parsed.errors.length
        ? h(
            "div",
            { class: "notice notice-warn" },
            icon("warn", 18),
            h("div", null, h("p", null, `${parsed.errors.length} ligne${parsed.errors.length > 1 ? "s" : ""} ignorée${parsed.errors.length > 1 ? "s" : ""} :`), h("ul", null, parsed.errors.slice(0, 6).map((e) => h("li", null, `ligne ${e.line} : ${e.message}`)))),
          )
        : "",
    );
  });
  const close = modal({
    title: "Importer votre orgue",
    wide: true,
    body: h(
      "div",
      { class: "form" },
      h("p", null, "Exportez votre tableur en CSV (Excel : Enregistrer sous › CSV ; LibreOffice : Enregistrer sous › Texte CSV). Colonnes reconnues : Nom, Famille, Note, Ténacité, Impact, Prix, IFRA, Description. Seules les trois premières sont obligatoires."),
      h("p", null, h("button", { class: "linklike", onclick: () => download("modele-orgue-accord.csv", "﻿" + TEMPLATE, "text/csv;charset=utf-8") }, icon("download", 15), " Télécharger le modèle")),
      file,
      preview,
      h("label", { class: "check" }, replace, " Remplacer tout l'orgue (sinon, les matières du même nom sont mises à jour et les autres ajoutées)"),
      err,
    ),
    actions: [h("button", { class: "btn btn-ghost", onclick: () => close() }, "Annuler"), go],
  });
  go.addEventListener("click", async () => {
    if (!parsed) return;
    go.disabled = true;
    try {
      const r = await api<{ added: number; updated: number }>("pro/matieres/import", { body: { rows: parsed.rows, replace: replace.checked } });
      close();
      toast(`${r.added} ajoutée${r.added > 1 ? "s" : ""}, ${r.updated} mise${r.updated > 1 ? "s" : ""} à jour.`);
      done();
    } catch (e) {
      err.textContent = (e as Error).message;
      go.disabled = false;
    }
  });
}
