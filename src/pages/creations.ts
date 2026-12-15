/** Mes créations : formules enregistrées et suivi des demandes, côté client. */
import { api, go } from "../api";
import { euros } from "../../shared/compute";
import { FAMILIES, type FormulaItem, type RequestStatus } from "../../shared/types";
import { confirmBox, h, icon, toast } from "../ui/dom";
import { authModal, demoBanner, footer, header, loadAtelier, theme, type AtelierData } from "./atelier";

interface Formula {
  id: string;
  name: string;
  items: FormulaItem[];
  concentration: string;
  bottle: number;
  updatedAt: number;
}

interface Req {
  id: string;
  number: number;
  formulaName: string;
  lines: { name: string; family: keyof typeof FAMILIES; pct: number }[];
  concentration: { label: string };
  bottle: number;
  quantity: number;
  unitPrice: number;
  status: RequestStatus;
  statusLabel: string;
  proNote: string;
  createdAt: number;
}

const date = (t: number) => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

const STEPS: RequestStatus[] = ["nouvelle", "acceptee", "en_fabrication", "prete", "remise"];

export async function renderCreations(slug: string): Promise<HTMLElement> {
  const d = await loadAtelier(slug, true);
  theme(d.appearance);
  document.title = `Mes créations · ${d.appearance.name}`;
  const root = h("div", { class: "ws" });

  async function build() {
    root.replaceChildren(demoBanner(d) ?? "", header(d, "creations", build));
    const main = h("main", { class: "creations" });
    root.append(main, footer(d));
    if (!d.me) {
      main.append(
        h("h1", null, "Mes créations"),
        h("p", { class: "muted" }, "Connectez-vous pour retrouver vos formules et suivre vos demandes."),
        h("button", { class: "btn btn-brand", onclick: () => authModal(d, "connexion", build) }, "Se connecter"),
      );
      return;
    }
    main.append(h("h1", null, "Mes créations"), h("p", { class: "muted" }, "Chargement…"));
    try {
      const [{ formulas }, { requests }] = await Promise.all([api<{ formulas: Formula[] }>(`a/${slug}/formules`), api<{ requests: Req[] }>(`a/${slug}/demandes`)]);
      main.replaceChildren(h("h1", null, "Mes créations"), requestsBlock(requests), formulasBlock(d, formulas, build));
    } catch (e) {
      main.replaceChildren(h("h1", null, "Mes créations"), h("p", { class: "form-err" }, (e as Error).message));
    }
  }

  await build();
  return root;
}

function requestsBlock(requests: Req[]) {
  return h(
    "section",
    { class: "cr-sec" },
    h("h2", null, "Mes demandes"),
    requests.length
      ? h(
          "ul",
          { class: "req-list" },
          requests.map((r) => {
            const step = STEPS.indexOf(r.status);
            return h(
              "li",
              { class: `req req-${r.status}` },
              h(
                "div",
                { class: "req-top" },
                h("div", null, h("p", { class: "req-name" }, r.formulaName), h("p", { class: "muted small" }, `Demande n° ${r.number} du ${date(r.createdAt)} · ${r.quantity} × ${r.concentration.label} ${r.bottle} ml · ${euros(r.unitPrice * r.quantity)}`)),
                h("span", { class: `pill pill-${r.status}` }, r.statusLabel),
              ),
              r.status === "refusee"
                ? null
                : h(
                    "ol",
                    { class: "track", "aria-label": `Avancement : ${r.statusLabel}` },
                    STEPS.map((s, i) => h("li", { class: i <= step ? "done" : "" }, ["Envoyée", "Acceptée", "En fabrication", "Prête", "Remise"][i])),
                  ),
              h(
                "p",
                { class: "req-notes" },
                r.lines.map((l) => h("span", null, h("i", { style: `background:${FAMILIES[l.family]?.color ?? "#999"}` }), l.name)),
              ),
              r.proNote && r.status !== "nouvelle" ? h("p", { class: "req-reply" }, icon("sms", 16), r.proNote) : null,
            );
          }),
        )
      : h("p", { class: "muted" }, "Aucune demande pour l'instant. Composez un parfum, puis cliquez sur « Demander ce parfum »."),
  );
}

function formulasBlock(d: AtelierData, formulas: Formula[], refresh: () => void) {
  const mats = new Map(d.materials.map((m) => [m.id, m]));
  return h(
    "section",
    { class: "cr-sec" },
    h("h2", null, "Mes formules"),
    formulas.length
      ? h(
          "ul",
          { class: "fl-grid" },
          formulas.map((f) => {
            const names = f.items.map((i) => mats.get(i.materialId)).filter(Boolean);
            const conc = d.concentrations.find((c) => c.id === f.concentration);
            return h(
              "li",
              { class: "fl-card" },
              h("p", { class: "fl-name" }, f.name),
              h("p", { class: "muted small" }, `${conc?.label ?? ""} · ${f.bottle} ml · modifiée le ${date(f.updatedAt)}`),
              h(
                "p",
                { class: "req-notes" },
                names.map((m) => h("span", null, h("i", { style: `background:${FAMILIES[m!.family].color}` }), m!.name)),
              ),
              names.length < f.items.length ? h("p", { class: "small warn-text" }, "Une matière n'est plus disponible à l'atelier.") : null,
              h(
                "div",
                { class: "fl-actions" },
                h("button", { class: "btn btn-brand btn-sm", onclick: () => go(`/a/${d.slug}?formule=${f.id}`) }, "Ouvrir"),
                h(
                  "button",
                  {
                    class: "btn btn-ghost btn-sm",
                    onclick: async () => {
                      if (!(await confirmBox("Supprimer cette formule ?", `« ${f.name} » sera supprimée de vos créations. Les demandes déjà envoyées ne changent pas.`, "Supprimer", true))) return;
                      await api(`a/${d.slug}/formules/${f.id}`, { method: "DELETE" });
                      toast("Formule supprimée.");
                      refresh();
                    },
                  },
                  "Supprimer",
                ),
              ),
            );
          }),
        )
      : h("p", { class: "muted" }, "Aucune formule enregistrée. Dans le compositeur, cliquez sur « Garder » pour retrouver une formule ici."),
  );
}
