/** Clients de l'atelier : comptes créés depuis le compositeur. */
import { api } from "../../api";
import { euros } from "../../../shared/compute";
import { download, h, icon } from "../../ui/dom";
import type { ProContext } from "./shell";

interface Client {
  id: string;
  name: string;
  email: string;
  createdAt: number;
  formulas: number;
  requests: number;
  amount: number;
  lastRequest: number | null;
}

const d = (t: number | null) => (t ? new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "—");

export async function renderClients(_ctx: ProContext): Promise<HTMLElement> {
  document.title = "Clients · Accord";
  const { clients } = await api<{ clients: Client[] }>("pro/clients");
  const csv = () => {
    const q = (s: string | number) => `"${String(s).replace(/"/g, '""')}"`;
    const rows = [["Nom", "E-mail", "Inscription", "Formules", "Demandes", "Montant demandé"], ...clients.map((c) => [c.name, c.email, d(c.createdAt), c.formulas, c.requests, c.amount])];
    download("clients-accord.csv", "﻿" + rows.map((r) => r.map(q).join(";")).join("\r\n"), "text/csv;charset=utf-8");
  };
  return h(
    "div",
    { class: "page" },
    h(
      "div",
      { class: "page-head" },
      h("div", null, h("h1", null, "Clients"), h("p", { class: "muted" }, `${clients.length} compte${clients.length > 1 ? "s" : ""} créé${clients.length > 1 ? "s" : ""} depuis votre compositeur.`)),
      clients.length ? h("button", { class: "btn btn-ghost", onclick: csv }, icon("download", 16), "Exporter (CSV)") : null,
    ),
    h(
      "div",
      { class: "card card-flush scroll-x" },
      clients.length
        ? h(
            "table",
            { class: "table" },
            h("thead", null, h("tr", null, h("th", null, "Client"), h("th", { class: "num" }, "Formules"), h("th", { class: "num" }, "Demandes"), h("th", { class: "num" }, "Montant"), h("th", { class: "hide-sm" }, "Dernière demande"), h("th", { class: "hide-sm" }, "Inscription"))),
            h(
              "tbody",
              null,
              clients.map((c) =>
                h(
                  "tr",
                  null,
                  h("td", null, h("strong", null, c.name), h("a", { class: "block small", href: `mailto:${c.email}` }, c.email)),
                  h("td", { class: "num" }, String(c.formulas)),
                  h("td", { class: "num" }, String(c.requests)),
                  h("td", { class: "num" }, euros(c.amount)),
                  h("td", { class: "hide-sm muted" }, d(c.lastRequest)),
                  h("td", { class: "hide-sm muted" }, d(c.createdAt)),
                ),
              ),
            ),
          )
        : h("p", { class: "empty pad" }, "Aucun client pour l'instant. Ils apparaissent ici dès qu'ils créent un compte pour garder une formule."),
    ),
  );
}
