/** Demandes de devis : liste, détail, suivi, fiche de fabrication. */
import { api, go } from "../../api";
import { batch, cost, euros, lines, pct, type IfraCheck } from "../../../shared/compute";
import { FAMILIES, NOTES, STATUS_LABELS, type Concentration, type Material, type Pricing, type RequestStatus } from "../../../shared/types";
import { h, icon, toast } from "../../ui/dom";
import type { ProContext } from "./shell";

interface Req {
  id: string;
  number: number;
  formulaName: string;
  lines: { materialId: string; name: string; family: keyof typeof FAMILIES; note: keyof typeof NOTES; drops: number; pct: number }[];
  concentration: Concentration;
  bottle: number;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  client: { name: string; email: string };
  message: string;
  status: RequestStatus;
  statusLabel: string;
  proNote: string;
  createdAt: number;
  updatedAt: number;
}

const dt = (t: number) => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
const dtLong = (t: number) => new Date(t).toLocaleString("fr-FR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

export async function renderRequests(_ctx: ProContext, params: URLSearchParams): Promise<HTMLElement> {
  document.title = "Demandes · Accord";
  const status = params.get("statut") ?? "";
  const { requests } = await api<{ requests: Req[] }>(`pro/demandes${status ? `?statut=${status}` : ""}`);
  const tabs: [string, string][] = [["", "Toutes"], ...(Object.entries(STATUS_LABELS) as [string, string][])];
  return h(
    "div",
    { class: "page" },
    h("div", { class: "page-head" }, h("div", null, h("h1", null, "Demandes"), h("p", { class: "muted" }, "Chaque demande garde la formule telle que le client l'a envoyée, même si votre orgue change ensuite."))),
    h(
      "nav",
      { class: "tabs", "aria-label": "Filtrer par statut" },
      tabs.map(([k, label]) => h("a", { href: `/pro/demandes${k ? `?statut=${k}` : ""}`, class: status === k ? "on" : "", "aria-current": status === k ? "page" : undefined }, label)),
    ),
    h(
      "div",
      { class: "card card-flush" },
      requests.length
        ? h(
            "table",
            { class: "table" },
            h("thead", null, h("tr", null, h("th", null, "N°"), h("th", null, "Parfum"), h("th", { class: "hide-sm" }, "Client"), h("th", { class: "hide-sm" }, "Flacons"), h("th", { class: "num" }, "Montant"), h("th", null, "Statut"), h("th", { class: "hide-sm" }, "Reçue"))),
            h(
              "tbody",
              null,
              requests.map((r) =>
                h(
                  "tr",
                  { class: "row-link", onclick: () => go(`/pro/demandes/${r.id}`) },
                  h("td", { class: "mono" }, String(r.number)),
                  h("td", null, h("a", { href: `/pro/demandes/${r.id}`, class: "strong" }, r.formulaName), h("small", { class: "muted block show-sm" }, r.client.name)),
                  h("td", { class: "hide-sm" }, r.client.name),
                  h("td", { class: "hide-sm nowrap" }, `${r.quantity} × ${r.bottle} ml ${r.concentration.label.toLowerCase()}`),
                  h("td", { class: "num nowrap" }, euros(r.unitPrice * r.quantity)),
                  h("td", null, h("span", { class: `pill pill-${r.status}` }, r.statusLabel)),
                  h("td", { class: "hide-sm nowrap muted" }, dt(r.createdAt)),
                ),
              ),
            ),
          )
        : h("p", { class: "empty pad" }, status ? "Aucune demande avec ce statut." : "Aucune demande pour l'instant. Partagez le lien de votre compositeur pour recevoir les premières."),
    ),
  );
}

export async function renderRequest(ctx: ProContext, id: string): Promise<HTMLElement> {
  const data = await api<{ request: Req; materials: Material[]; pricing: Pricing; ifra: IfraCheck[]; missing: number }>(`pro/demandes/${id}`);
  const r = data.request;
  document.title = `Demande n° ${r.number} · Accord`;
  const ls = lines(
    r.lines.map((l) => ({ materialId: l.materialId, drops: l.drops })),
    data.materials,
  );
  const fresh = ls.length === r.lines.length ? cost(ls, r.bottle, r.concentration, data.pricing) : null;
  const b = batch(
    r.lines.map((l) => ({ material: { id: l.materialId, name: l.name } as Material, drops: l.drops, pct: l.pct })),
    r.bottle,
    r.concentration.pct,
    data.pricing.dropsPerGram,
  );
  const over = data.ifra.filter((c) => c.status === "depasse");
  const unknown = data.ifra.filter((c) => c.status === "non_renseigne");

  const status = h("select", { "aria-label": "Statut" }, (Object.entries(STATUS_LABELS) as [RequestStatus, string][]).map(([k, v]) => h("option", { value: k, selected: k === r.status }, v)));
  const note = h("textarea", { rows: 3, maxlength: 600, placeholder: "Visible par le client dans « Mes créations » : date de retrait, ajustement fait…" }, r.proNote);
  const saveBtn = h(
    "button",
    {
      class: "btn btn-primary btn-sm",
      onclick: async () => {
        try {
          await api(`pro/demandes/${r.id}`, { method: "PUT", body: { status: status.value, proNote: note.value } });
          toast(`Demande n° ${r.number} : ${STATUS_LABELS[status.value as RequestStatus].toLowerCase()}.`);
        } catch (e) {
          toast((e as Error).message, "err");
        }
      },
    },
    "Enregistrer",
  );

  const kv = (k: string, v: string | Node) => h("div", null, h("dt", null, k), h("dd", null, v));

  return h(
    "div",
    { class: "page" },
    h("a", { href: "/pro/demandes", class: "back" }, icon("chevL", 16), "Demandes"),
    h(
      "div",
      { class: "page-head" },
      h("div", null, h("h1", null, r.formulaName), h("p", { class: "muted" }, `Demande n° ${r.number} reçue le ${dtLong(r.createdAt)}`)),
      h("button", { class: "btn btn-ghost", onclick: () => import("../../pdf/sheet").then((m) => m.sheetPdf(ctx, r, b)) }, icon("download", 16), "Fiche de fabrication (PDF)"),
    ),
    over.length
      ? h("div", { class: "notice notice-err" }, icon("warn", 18), h("p", null, `Limite IFRA dépassée avec vos limites actuelles : ${over.map((c) => `${c.name} (${c.finished.toFixed(2).replace(".", ",")} % pour ${String(c.limit).replace(".", ",")} %)`).join(", ")}. Ajustez avant fabrication.`))
      : null,
    unknown.length ? h("div", { class: "notice" }, icon("shield", 18), h("p", null, `Limite IFRA non renseignée dans votre orgue pour : ${unknown.map((c) => c.name).join(", ")}. Vérifiez les certificats de vos fournisseurs.`)) : null,
    data.missing ? h("div", { class: "notice notice-warn" }, icon("warn", 18), h("p", null, `${data.missing} matière${data.missing > 1 ? "s ont" : " a"} été retirée${data.missing > 1 ? "s" : ""} de votre orgue depuis la demande : le coût actuel n'est pas recalculé.`)) : null,
    h(
      "div",
      { class: "req-grid" },
      h(
        "section",
        { class: "card" },
        h("h2", null, "Formule"),
        h(
          "table",
          { class: "table table-tight" },
          h("thead", null, h("tr", null, h("th", null, "Matière"), h("th", null, "Note"), h("th", { class: "num" }, "Gouttes"), h("th", { class: "num" }, "Concentré"), h("th", { class: "num" }, "Flacon"))),
          h(
            "tbody",
            null,
            r.lines.map((l) =>
              h(
                "tr",
                null,
                h("td", null, h("span", { class: "dot", style: `--c:${FAMILIES[l.family]?.color ?? "#999"}` }), " ", l.name),
                h("td", null, NOTES[l.note]),
                h("td", { class: "num" }, String(l.drops)),
                h("td", { class: "num" }, pct(l.pct)),
                h("td", { class: "num" }, pct((l.pct * r.concentration.pct) / 100, 2)),
              ),
            ),
          ),
        ),
        h("h2", { class: "mt" }, `Fabrication : ${r.quantity} × ${r.bottle} ml, ${r.concentration.label.toLowerCase()} à ${r.concentration.pct} %`),
        h(
          "table",
          { class: "table table-tight" },
          h("thead", null, h("tr", null, h("th", null, "Matière"), h("th", { class: "num" }, "Par flacon"), h("th", { class: "num" }, `Pour ${r.quantity}`), h("th", { class: "num" }, "Gouttes (env.)"))),
          h(
            "tbody",
            null,
            b.materials.map((m) =>
              h("tr", null, h("td", null, m.name), h("td", { class: "num" }, `${m.grams.toFixed(2).replace(".", ",")} g`), h("td", { class: "num" }, `${(m.grams * r.quantity).toFixed(2).replace(".", ",")} g`), h("td", { class: "num" }, String(m.drops * r.quantity))),
            ),
            h("tr", { class: "row-total" }, h("td", null, "Concentré"), h("td", { class: "num" }, `${b.concentrateGrams.toFixed(2).replace(".", ",")} g`), h("td", { class: "num" }, `${(b.concentrateGrams * r.quantity).toFixed(2).replace(".", ",")} g`), h("td")),
            h("tr", null, h("td", null, "Alcool parfumeur"), h("td", { class: "num" }, `${b.alcoholMl.toFixed(1).replace(".", ",")} ml`), h("td", { class: "num" }, `${(b.alcoholMl * r.quantity).toFixed(1).replace(".", ",")} ml`), h("td")),
          ),
        ),
        h("p", { class: "muted small" }, "Grammes calculés avec une densité moyenne de 0,95 pour le concentré ; pesez sur une balance au centième. Laissez macérer avant de filtrer et de mettre en flacon."),
      ),
      h(
        "div",
        { class: "req-side" },
        h(
          "section",
          { class: "card" },
          h("h2", null, "Suivi"),
          h("div", { class: "form" }, status, note, saveBtn),
        ),
        h(
          "section",
          { class: "card" },
          h("h2", null, "Client"),
          h("dl", { class: "dl" }, kv("Nom", r.client.name), kv("E-mail", h("a", { href: `mailto:${r.client.email}?subject=${encodeURIComponent(`Votre parfum « ${r.formulaName} »`)}` }, r.client.email))),
          r.message ? h("blockquote", { class: "quote" }, r.message) : h("p", { class: "muted small" }, "Pas de message."),
        ),
        h(
          "section",
          { class: "card" },
          h("h2", null, "Prix"),
          h(
            "dl",
            { class: "dl" },
            kv("Prix annoncé au client", `${euros(r.unitPrice)} × ${r.quantity} = ${euros(r.unitPrice * r.quantity)}`),
            kv("Coût de revient à la demande", euros(r.unitCost)),
            fresh ? kv("Coût de revient aujourd'hui", `${euros(fresh.total)} (matières ${euros(fresh.materials)}, flacon ${euros(fresh.bottle)}, main-d'œuvre ${euros(fresh.labour)})`) : null,
            kv("Marge estimée", euros((r.unitPrice - (fresh?.total ?? r.unitCost)) * r.quantity)),
          ),
        ),
      ),
    ),
  );
}
