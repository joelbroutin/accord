/** Le compositeur : orgue, formule goutte à goutte, analyse en direct, prix, sauvegarde et demande. */
import { api, go } from "../api";
import { ifra, lines, longevity, pct, problems, totalDrops, euros } from "../../shared/compute";
import { FAMILIES, NOTES, type Family, type FormulaItem, type Note, type PublicMaterial } from "../../shared/types";
import { clear, field, h, icon, modal, toast } from "../ui/dom";
import { evolutionChart, NOTE_COLORS, profileChart, pyramidChart } from "../ui/charts";
import { authModal, demoBanner, footer, header, loadAtelier, theme, type AtelierData } from "./atelier";

interface Draft {
  id: string | null;
  name: string;
  items: FormulaItem[];
  concentration: string;
  bottle: number;
}

const draftKey = (slug: string) => `accord-brouillon-${slug}`;

function loadDraft(d: AtelierData): Draft {
  try {
    const raw = localStorage.getItem(draftKey(d.slug));
    if (raw) {
      const x = JSON.parse(raw) as Draft;
      if (Array.isArray(x.items)) return x;
    }
  } catch {
    /* stockage indisponible */
  }
  const mid = d.concentrations[Math.min(1, d.concentrations.length - 1)];
  return { id: null, name: "", items: [], concentration: mid.id, bottle: d.bottles[Math.min(1, d.bottles.length - 1)] };
}

const saveDraft = (slug: string, x: Draft) => {
  try {
    localStorage.setItem(draftKey(slug), JSON.stringify(x));
  } catch {
    /* rien */
  }
};

export async function renderComposer(slug: string, params: URLSearchParams): Promise<HTMLElement> {
  const d = await loadAtelier(slug, true);
  theme(d.appearance);
  document.title = `Composer mon parfum · ${d.appearance.name}`;
  const draft = loadDraft(d);
  // Ouverture d'une formule enregistrée (depuis « Mes créations »)
  const fid = params.get("formule");
  if (fid && d.me) {
    try {
      const { formulas } = await api<{ formulas: (Draft & { id: string })[] }>(`a/${slug}/formules`);
      const f = formulas.find((x) => x.id === fid);
      if (f) Object.assign(draft, { id: f.id, name: f.name, items: f.items, concentration: f.concentration, bottle: f.bottle });
    } catch {
      /* on garde le brouillon */
    }
  }
  if (!d.concentrations.some((c) => c.id === draft.concentration)) draft.concentration = d.concentrations[0].id;
  if (!d.bottles.includes(draft.bottle)) draft.bottle = d.bottles[0];
  draft.items = draft.items.filter((i) => d.materials.some((m) => m.id === i.materialId));

  const byId = new Map(d.materials.map((m) => [m.id, m]));
  const filter = { q: "", family: "" as Family | "", note: "" as Note | "" };
  let tab: "orgue" | "formule" | "analyse" = "orgue";
  let price: number | null = null;
  let priceTimer = 0;
  let priceSeq = 0;

  const root = h("div", { class: "ws" });
  const organList = h("ul", { class: "organ-list" });
  const formulaBox = h("div", { class: "formula" });
  const analysisBox = h("div", { class: "analysis" });
  const tabs = h("div", { class: "ws-tabs", role: "tablist" });

  const conc = () => d.concentrations.find((c) => c.id === draft.concentration)!;
  const ls = () => lines(draft.items, d.materials);
  const drops = (id: string) => draft.items.find((i) => i.materialId === id)?.drops ?? 0;

  function changed() {
    saveDraft(slug, draft);
    paintFormula();
    paintAnalysis();
    paintOrgan();
    paintTabs();
    schedulePrice();
  }

  function setDrops(id: string, n: number) {
    n = Math.max(0, Math.min(500, Math.round(n)));
    const it = draft.items.find((i) => i.materialId === id);
    if (it) {
      if (n === 0) draft.items = draft.items.filter((i) => i !== it);
      else it.drops = n;
    } else if (n > 0) {
      if (draft.items.length >= d.appearance.maxMaterials) {
        toast(`L'atelier limite les formules à ${d.appearance.maxMaterials} matières.`, "err");
        return;
      }
      draft.items.push({ materialId: id, drops: n });
    }
    changed();
  }

  function schedulePrice() {
    clearTimeout(priceTimer);
    priceTimer = window.setTimeout(async () => {
      const seq = ++priceSeq;
      if (!draft.items.length) {
        price = null;
        paintPrice();
        return;
      }
      try {
        const r = await api<{ price: number | null }>(`a/${slug}/prix`, { body: { items: draft.items, concentration: draft.concentration, bottle: draft.bottle } });
        if (seq === priceSeq) {
          price = r.price;
          paintPrice();
        }
      } catch {
        /* le prix reviendra au prochain changement */
      }
    }, 250);
  }

  const priceEl = h("p", { class: "price", "aria-live": "polite" });
  function paintPrice() {
    priceEl.replaceChildren(
      h("span", { class: "price-label" }, `${conc().label}, ${draft.bottle} ml`),
      h("strong", null, price === null ? "—" : euros(price)),
    );
  }

  /* ----- Orgue ----- */
  function paintOrgan() {
    const q = filter.q
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase();
    const shown = d.materials.filter(
      (m) =>
        (!filter.family || m.family === filter.family) &&
        (!filter.note || m.note === filter.note) &&
        (!q || `${m.name} ${m.description} ${FAMILIES[m.family].label}`.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().includes(q)),
    );
    organList.replaceChildren(
      ...shown.map((m) => {
        const n = drops(m.id);
        return h(
          "li",
          { class: `mat${n ? " is-in" : ""}` },
          h("span", { class: "mat-dot", style: `background:${FAMILIES[m.family].color}`, title: FAMILIES[m.family].label }),
          h(
            "div",
            { class: "mat-body" },
            h("p", { class: "mat-name" }, m.name, h("span", { class: "mat-note", style: `--c:${NOTE_COLORS[m.note]}` }, NOTES[m.note])),
            h("p", { class: "mat-desc" }, m.description),
          ),
          n
            ? h("span", { class: "mat-in", title: "Dans votre formule" }, icon("drop", 14), String(n))
            : h("button", { class: "icon-btn mat-add", "aria-label": `Ajouter ${m.name}`, onclick: () => (setDrops(m.id, 5), tab === "orgue" && window.innerWidth < 900 && toast(`${m.name} ajouté (5 gouttes).`)) }, icon("plus", 18)),
        );
      }),
    );
    if (!shown.length) organList.append(h("li", { class: "empty" }, "Aucune matière ne correspond. Essayez un autre mot ou une autre famille."));
  }

  const search = h("input", { type: "search", placeholder: "Rechercher une matière, une odeur…", "aria-label": "Rechercher dans l'orgue" });
  search.addEventListener("input", () => ((filter.q = search.value), paintOrgan()));
  const families = [...new Set(d.materials.map((m) => m.family))];
  const famSel = h("select", { "aria-label": "Famille" }, h("option", { value: "" }, "Toutes les familles"), families.map((f) => h("option", { value: f }, FAMILIES[f].label)));
  famSel.addEventListener("change", () => ((filter.family = famSel.value as Family | ""), paintOrgan()));
  const noteSeg = h(
    "div",
    { class: "seg", role: "group", "aria-label": "Étage de la pyramide" },
    (["", "tete", "coeur", "fond"] as const).map((n) =>
      h(
        "button",
        {
          type: "button",
          class: filter.note === n ? "on" : "",
          "aria-pressed": String(filter.note === n),
          onclick: (e: Event) => {
            filter.note = n;
            noteSeg.querySelectorAll("button").forEach((b) => {
              b.classList.toggle("on", b === e.currentTarget);
              b.setAttribute("aria-pressed", String(b === e.currentTarget));
            });
            paintOrgan();
          },
        },
        n ? NOTES[n] : "Tout",
      ),
    ),
  );

  const organ = h(
    "section",
    { class: "pane pane-organ", "aria-labelledby": "t-organ" },
    h("div", { class: "pane-head" }, h("h2", { id: "t-organ" }, "L'orgue"), h("p", { class: "muted small" }, `${d.materials.length} matières`)),
    h("div", { class: "organ-tools" }, h("div", { class: "search" }, icon("search", 16), search), h("div", { class: "organ-filters" }, famSel, noteSeg)),
    organList,
  );

  /* ----- Formule ----- */
  const nameInput = h("input", { placeholder: "Nommez votre parfum", maxlength: 60, value: draft.name, class: "f-name", "aria-label": "Nom du parfum" });
  nameInput.addEventListener("input", () => {
    draft.name = nameInput.value;
    saveDraft(slug, draft);
  });

  function paintFormula() {
    const L = ls();
    const total = totalDrops(draft.items);
    const concSel = h("select", { "aria-label": "Concentration" }, d.concentrations.map((c) => h("option", { value: c.id, selected: c.id === draft.concentration }, `${c.label} (${c.pct} %)`)));
    concSel.addEventListener("change", () => ((draft.concentration = concSel.value), changed()));
    const bottleSel = h("select", { "aria-label": "Contenance" }, d.bottles.map((b) => h("option", { value: b, selected: b === draft.bottle }, `${b} ml`)));
    bottleSel.addEventListener("change", () => ((draft.bottle = Number(bottleSel.value)), changed()));

    formulaBox.replaceChildren(
      h("div", { class: "pane-head" }, h("h2", { id: "t-formula" }, "Ma formule"), h("p", { class: "muted small" }, total ? `${L.length} matière${L.length > 1 ? "s" : ""} · ${total} gouttes` : "")),
      nameInput,
      L.length
        ? h(
            "ol",
            { class: "f-lines" },
            (["tete", "coeur", "fond"] as Note[]).flatMap((n) => {
              const part = L.filter((l) => l.material.note === n);
              if (!part.length) return [];
              return [
                h("li", { class: "f-group", style: `--c:${NOTE_COLORS[n]}` }, `Notes de ${NOTES[n].toLowerCase()}`),
                ...part.map((l) => {
                  const inp = h("input", { type: "number", min: 0, max: 500, value: String(l.drops), class: "f-drops", "aria-label": `Gouttes de ${l.material.name}` });
                  inp.addEventListener("change", () => setDrops(l.material.id, Number(inp.value)));
                  return h(
                    "li",
                    { class: "f-line" },
                    h("span", { class: "mat-dot", style: `background:${FAMILIES[l.material.family].color}` }),
                    h("span", { class: "f-mat" }, l.material.name),
                    h(
                      "span",
                      { class: "stepper" },
                      h("button", { class: "icon-btn", "aria-label": `Une goutte de moins de ${l.material.name}`, onclick: () => setDrops(l.material.id, l.drops - 1) }, icon("minus", 16)),
                      inp,
                      h("button", { class: "icon-btn", "aria-label": `Une goutte de plus de ${l.material.name}`, onclick: () => setDrops(l.material.id, l.drops + 1) }, icon("plus", 16)),
                    ),
                    h("span", { class: "f-pct" }, pct(l.pct)),
                    h("button", { class: "icon-btn f-del", "aria-label": `Retirer ${l.material.name}`, onclick: () => setDrops(l.material.id, 0) }, icon("close", 16)),
                  );
                }),
              ];
            }),
          )
        : h(
            "div",
            { class: "f-empty" },
            icon("drop", 28),
            h("p", null, "Votre flacon est vide."),
            h("p", { class: "muted small" }, "Choisissez une matière dans l'orgue : elle arrive avec 5 gouttes, que vous ajustez ensuite. Commencez par une ou deux notes de fond, elles portent tout le reste."),
          ),
      h("div", { class: "f-options" }, field("Concentration", concSel), field("Flacon", bottleSel)),
      priceEl,
      h(
        "div",
        { class: "f-actions" },
        h("button", { class: "btn btn-brand", disabled: !L.length, onclick: requestModal }, "Demander ce parfum"),
        h("button", { class: "btn btn-ghost", disabled: !L.length, onclick: save }, icon("save", 16), draft.id ? "Enregistrer" : "Garder"),
        L.length
          ? h(
              "button",
              {
                class: "linklike small",
                onclick: () => {
                  draft.items = [];
                  draft.id = null;
                  draft.name = "";
                  nameInput.value = "";
                  changed();
                },
              },
              "Tout effacer",
            )
          : null,
      ),
    );
    paintPrice();
  }

  /* ----- Analyse ----- */
  function paintAnalysis() {
    const L = ls();
    const checks = ifra(L, conc().pct);
    const over = checks.filter((c) => c.status === "depasse");
    const unknown = checks.filter((c) => c.status === "non_renseigne").length;
    const pb = problems(L, conc().pct, d.appearance.maxMaterials).filter((p) => !p.includes("IFRA"));
    const hours = longevity(L);
    analysisBox.replaceChildren(
      h("div", { class: "pane-head" }, h("h2", { id: "t-analysis" }, "Votre parfum")),
      L.length
        ? h(
            "div",
            { class: "an-grid" },
            h("section", { class: "an-card" }, h("h3", null, "Pyramide"), pyramidChart(L)),
            h(
              "section",
              { class: "an-card" },
              h("h3", null, "Sur la peau"),
              evolutionChart(L),
              h("p", { class: "an-hint" }, `Tenue estimée : ${hours > 24 ? "plus de 24 h" : hours >= 1 ? `environ ${Math.round(hours)} h` : "moins d'une heure"}. Estimation indicative, chaque peau est différente.`),
            ),
            h("section", { class: "an-card" }, h("h3", null, "Caractère"), profileChart(L)),
            h(
              "section",
              { class: `an-card an-safety${over.length ? " is-bad" : ""}` },
              h("h3", null, "Sécurité"),
              over.length
                ? h(
                    "ul",
                    { class: "an-warn" },
                    over.map((c) => h("li", null, icon("warn", 16), `${c.name} : ${c.finished.toFixed(2).replace(".", ",")} % dans le flacon, au-dessus de la limite de ${String(c.limit).replace(".", ",")} %. Réduisez-la.`)),
                  )
                : h("p", { class: "an-ok" }, icon("shield", 16), "Aucune matière ne dépasse les limites de sécurité de l'atelier."),
              unknown ? h("p", { class: "muted small" }, "L'atelier vérifie chaque formule avant fabrication.") : null,
              pb.map((p) => h("p", { class: "an-tip" }, p)),
            ),
          )
        : h("p", { class: "muted an-empty" }, "La pyramide, l'évolution sur la peau et le caractère de votre parfum apparaîtront ici dès la première goutte."),
    );
  }

  /* ----- Sauvegarde et demande ----- */
  async function save() {
    if (!d.me) return authModal(d, "inscription", () => (rerender(), save()), "Créez un compte pour garder vos formules et les retrouver plus tard.");
    if (!draft.name.trim()) {
      nameInput.focus();
      return toast("Donnez un nom à votre parfum.", "err");
    }
    try {
      const body = { name: draft.name, items: draft.items, concentration: draft.concentration, bottle: draft.bottle };
      if (draft.id) await api(`a/${slug}/formules/${draft.id}`, { method: "PUT", body });
      else draft.id = (await api<{ id: string }>(`a/${slug}/formules`, { body })).id;
      saveDraft(slug, draft);
      paintFormula();
      toast(`« ${draft.name} » est enregistré dans vos créations.`);
    } catch (e) {
      toast((e as Error).message, "err");
    }
  }

  function requestModal() {
    if (!d.me) return authModal(d, "inscription", () => (rerender(), requestModal()), "Créez un compte pour envoyer votre formule à l'atelier et suivre votre demande.");
    const L = ls();
    const pb = problems(L, conc().pct, d.appearance.maxMaterials);
    const name = h("input", { value: draft.name, maxlength: 60 });
    const qty = h("select", null, [1, 2, 3, 4, 5].map((n) => h("option", { value: n }, String(n))));
    const msg = h("textarea", { rows: 3, maxlength: 600, placeholder: "Facultatif : une précision, une date, une question…" });
    const err = h("p", { class: "form-err", role: "alert" });
    const total = h("p", { class: "req-total" });
    const paintTotal = () => (total.textContent = price === null ? "" : `Total : ${euros(price * Number(qty.value))} pour ${qty.value} flacon${Number(qty.value) > 1 ? "s" : ""} de ${draft.bottle} ml`);
    qty.addEventListener("change", paintTotal);
    paintTotal();
    const send = h("button", { class: "btn btn-brand", disabled: pb.length > 0 }, "Envoyer à l'atelier");
    const close = modal({
      title: "Demander ce parfum",
      body: h(
        "div",
        { class: "form" },
        pb.length ? h("div", { class: "notice notice-warn" }, icon("warn", 18), h("div", null, pb.map((p) => h("p", null, p)))) : null,
        h("div", { class: "form-2" }, field("Nom du parfum", name), field("Nombre de flacons", qty)),
        field("Message pour l'atelier", msg),
        h("p", { class: "muted small" }, `${conc().label}, flacon de ${draft.bottle} ml, ${L.length} matières. L'atelier vérifie votre formule et vous recontacte : rien n'est payé en ligne.`),
        total,
        err,
      ),
      actions: [
        h("button", { class: "btn btn-ghost", onclick: () => close() }, "Retour"),
        (send.addEventListener("click", async () => {
          if (!name.value.trim()) return (err.textContent = "Donnez un nom à votre parfum.");
          send.disabled = true;
          try {
            const r = await api<{ number: number }>(`a/${slug}/demandes`, {
              body: { name: name.value, items: draft.items, concentration: draft.concentration, bottle: draft.bottle, quantity: Number(qty.value), message: msg.value },
            });
            draft.name = name.value;
            saveDraft(slug, draft);
            close();
            setTimeout(() => thanks(r.number), 180);
          } catch (e) {
            err.textContent = (e as Error).message;
            send.disabled = false;
          }
        }),
        send),
      ],
    });
  }

  function thanks(n: number) {
    const close = modal({
      title: `Demande n° ${n} envoyée`,
      body: h("div", { class: "thanks" }, icon("check", 30), h("p", null, d.appearance.thanks), h("p", { class: "muted small" }, "Vous suivez son avancement dans « Mes créations ».")),
      actions: [
        h("button", { class: "btn btn-ghost", onclick: () => close() }, "Continuer à composer"),
        h("button", { class: "btn btn-brand", onclick: () => (close(), go(`/a/${slug}/mes-creations`)) }, "Voir mes créations"),
      ],
    });
  }

  /* ----- Mise en page ----- */
  function paintTabs() {
    const n = draft.items.length;
    tabs.replaceChildren(
      ...(
        [
          ["orgue", "Orgue"],
          ["formule", n ? `Formule (${n})` : "Formule"],
          ["analyse", "Analyse"],
        ] as const
      ).map(([k, label]) =>
        h(
          "button",
          {
            role: "tab",
            "aria-selected": String(tab === k),
            class: tab === k ? "on" : "",
            onclick: () => {
              tab = k;
              root.dataset.tab = k;
              paintTabs();
            },
          },
          label,
        ),
      ),
    );
  }
  function rerender() {
    build();
  }

  function build(): HTMLElement {
    clear(root);
    root.dataset.tab = tab;
    root.append(
      demoBanner(d) ?? "",
      header(d, "composer", rerender),
      h(
        "section",
        { class: "ws-intro" },
        h("h1", null, d.appearance.tagline || "Composez votre parfum"),
        d.appearance.intro ? h("p", null, d.appearance.intro) : null,
      ),
      tabs,
      h("div", { class: "ws-grid" }, organ, h("section", { class: "pane pane-formula", "aria-labelledby": "t-formula" }, formulaBox), h("section", { class: "pane pane-analysis", "aria-labelledby": "t-analysis" }, analysisBox)),
      footer(d),
    );
    return root;
  }

  paintOrgan();
  paintFormula();
  paintAnalysis();
  paintTabs();
  schedulePrice();
  return build();
}
