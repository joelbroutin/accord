/** Espace atelier : connexion, inscription, barre latérale, tableau de bord. */
import { api, go } from "../../api";
import { euros } from "../../../shared/compute";
import type { Settings } from "../../../shared/types";
import { field, h, icon, toast } from "../../ui/dom";
import { brandMark } from "../../ui/brand";
import { renderRequests, renderRequest } from "./requests";
import { renderOrgan } from "./organ";
import { renderPricing, renderAppearance } from "./settings";
import { renderClients } from "./clients";

export interface ProContext {
  me: { name: string; email: string };
  atelier: { slug: string; demo: boolean; settings: Settings };
  counts: { materials: number; newRequests: number };
}

export function renderProLogin(mode: "connexion" | "inscription"): HTMLElement {
  document.title = mode === "connexion" ? "Connexion · Accord" : "Créer mon atelier · Accord";
  const err = h("p", { class: "form-err", role: "alert" });
  const atelier = h("input", { autocomplete: "organization" });
  const city = h("input", { autocomplete: "address-level2" });
  const name = h("input", { autocomplete: "name" });
  const email = h("input", { type: "email", autocomplete: "email" });
  const pw = h("input", { type: "password", autocomplete: mode === "connexion" ? "current-password" : "new-password" });
  const btn = h("button", { class: "btn btn-primary btn-block", type: "submit" }, mode === "connexion" ? "Se connecter" : "Créer mon atelier");
  return h(
    "main",
    { class: "auth" },
    h(
      "form",
      {
        class: "auth-box form",
        onsubmit: async (e: Event) => {
          e.preventDefault();
          err.textContent = "";
          btn.disabled = true;
          try {
            await api(`pro/${mode}`, { body: { atelier: atelier.value, city: city.value, name: name.value, email: email.value, password: pw.value } });
            go("/pro");
          } catch (x) {
            err.textContent = (x as Error).message;
            btn.disabled = false;
          }
        },
      },
      h("a", { href: "/", class: "brand" }, brandMark(), "Accord"),
      h("h1", null, mode === "connexion" ? "Espace atelier" : "Créer mon atelier"),
      mode === "inscription"
        ? h("p", { class: "muted" }, "Votre compositeur est en ligne tout de suite. Vous importez ensuite votre orgue et réglez vos tarifs.")
        : h("p", { class: "muted" }, "Démo : ", h("code", null, "atelier@demo-accord.fr"), " · ", h("code", null, "embruns-demo")),
      mode === "inscription" ? h("div", { class: "form-2" }, field("Nom de l'atelier", atelier), field("Ville", city)) : null,
      mode === "inscription" ? field("Votre nom", name) : null,
      field("Adresse e-mail", email),
      field("Mot de passe", pw, mode === "inscription" ? "8 caractères au minimum." : undefined),
      err,
      btn,
      mode === "connexion"
        ? h(
            "p",
            { class: "small" },
            h(
              "button",
              {
                type: "button",
                class: "linklike",
                onclick: () => {
                  email.value = "atelier@demo-accord.fr";
                  pw.value = "embruns-demo";
                  btn.click();
                },
              },
              "Entrer dans l'atelier de démonstration",
            ),
            " · ",
            h("a", { href: "/pro/inscription" }, "Créer mon atelier"),
          )
        : h("p", { class: "small" }, "Déjà un atelier ? ", h("a", { href: "/pro/connexion" }, "Se connecter")),
    ),
  );
}

const NAV = [
  { id: "", label: "Tableau de bord", icon: "today" },
  { id: "demandes", label: "Demandes", icon: "inbox" },
  { id: "orgue", label: "Orgue", icon: "flask" },
  { id: "tarifs", label: "Tarifs", icon: "euro" },
  { id: "apparence", label: "Apparence", icon: "palette" },
  { id: "clients", label: "Clients", icon: "patients" },
];

export async function renderPro(parts: string[], params: URLSearchParams): Promise<HTMLElement> {
  let ctx: ProContext;
  try {
    ctx = await api<ProContext>("pro/moi");
  } catch {
    return renderProLogin("connexion");
  }
  document.documentElement.style.removeProperty("--brand");
  document.documentElement.style.removeProperty("--paper");
  const page = NAV.some((n) => n.id === parts[0]) ? parts[0] : "";
  const content = await (async () => {
    switch (page) {
      case "demandes":
        return parts[1] ? renderRequest(ctx, parts[1]) : renderRequests(ctx, params);
      case "orgue":
        return renderOrgan(ctx);
      case "tarifs":
        return renderPricing(ctx);
      case "apparence":
        return renderAppearance(ctx);
      case "clients":
        return renderClients(ctx);
      default:
        return renderDashboard(ctx);
    }
  })();

  const publicUrl = `${location.origin}/a/${ctx.atelier.slug}`;
  const side = h(
    "aside",
    { class: "side" },
    h("a", { href: "/", class: "brand" }, brandMark(), "Accord"),
    h("p", { class: "side-atelier" }, ctx.atelier.settings.appearance.name),
    h(
      "nav",
      { class: "side-nav", "aria-label": "Espace atelier" },
      NAV.map((n) =>
        h(
          "a",
          { href: `/pro${n.id ? `/${n.id}` : ""}`, class: page === n.id ? "on" : "", "aria-current": page === n.id ? "page" : undefined },
          icon(n.icon, 19),
          h("span", null, n.label),
          n.id === "demandes" && ctx.counts.newRequests ? h("span", { class: "side-badge", title: "Nouvelles demandes" }, String(ctx.counts.newRequests)) : null,
        ),
      ),
      h("a", { href: `/a/${ctx.atelier.slug}`, target: "_blank", rel: "noopener", class: "side-ext" }, icon("external", 18), h("span", null, "Mon compositeur")),
    ),
    h(
      "div",
      { class: "side-foot" },
      h("p", null, h("strong", null, ctx.me.name), h("small", null, ctx.me.email)),
      h(
        "button",
        {
          class: "side-logout",
          onclick: async () => {
            await api("pro/deconnexion", { method: "POST" });
            go("/pro/connexion");
          },
        },
        icon("logout", 16),
        "Se déconnecter",
      ),
    ),
  );
  const toggle = h("button", { class: "icon-btn side-toggle", "aria-label": "Menu", onclick: () => side.classList.toggle("is-open") }, icon("menu", 20));

  return h(
    "div",
    { class: "pro" },
    side,
    h(
      "div",
      { class: "pro-main" },
      ctx.atelier.demo
        ? h("div", { class: "demo-strip" }, toggle, h("p", null, "Atelier de démonstration : l'orgue, les tarifs et l'apparence sont en lecture seule. ", h("a", { href: "/pro/inscription" }, "Créez le vôtre"), " pour tout régler."))
        : h("div", { class: "demo-strip demo-strip-plain" }, toggle, h("p", null, "Lien de votre compositeur : ", h("a", { href: publicUrl, target: "_blank", rel: "noopener" }, publicUrl))),
      h("main", { class: "pro-content" }, content),
    ),
  );
}

interface Stats {
  requests30: number;
  amount30: number;
  margin30: number;
  clients: number;
  formulas: number;
  open: number;
  top: { name: string; n: number }[];
}

async function renderDashboard(ctx: ProContext): Promise<HTMLElement> {
  document.title = "Tableau de bord · Accord";
  const [stats, { requests }] = await Promise.all([api<Stats>("pro/stats"), api<{ requests: { id: string; number: number; formulaName: string; client: { name: string }; status: string; statusLabel: string; unitPrice: number; quantity: number; createdAt: number }[] }>("pro/demandes")]);
  const publicUrl = `${location.origin}/a/${ctx.atelier.slug}`;
  const open = requests.filter((r) => ["nouvelle", "acceptee", "en_fabrication", "prete"].includes(r.status)).slice(0, 8);
  const kpi = (label: string, value: string, sub: string) => h("div", { class: "kpi" }, h("p", { class: "kpi-label" }, label), h("p", { class: "kpi-value" }, value), h("p", { class: "kpi-sub" }, sub));
  const maxTop = Math.max(1, ...stats.top.map((t) => t.n));
  return h(
    "div",
    { class: "page" },
    h("div", { class: "page-head" }, h("div", null, h("h1", null, `Bonjour ${ctx.me.name.split(" ")[0]}`), h("p", { class: "muted" }, ctx.counts.newRequests ? `${ctx.counts.newRequests} nouvelle${ctx.counts.newRequests > 1 ? "s" : ""} demande${ctx.counts.newRequests > 1 ? "s" : ""} à traiter.` : "Aucune nouvelle demande."))),
    h(
      "div",
      { class: "kpis" },
      kpi("Demandes", String(stats.requests30), "sur les 30 derniers jours"),
      kpi("Montant demandé", euros(stats.amount30), "30 jours, hors demandes refusées"),
      kpi("Marge estimée", euros(stats.margin30), "prix de vente moins coût de revient"),
      kpi("En cours", String(stats.open), `${stats.clients} clients · ${stats.formulas} formules gardées`),
    ),
    h(
      "div",
      { class: "dash-grid" },
      h(
        "section",
        { class: "card" },
        h("div", { class: "card-head" }, h("h2", null, "À traiter"), h("a", { href: "/pro/demandes", class: "link" }, "Toutes les demandes", icon("chevR", 15))),
        open.length
          ? h(
              "ul",
              { class: "todo-list" },
              open.map((r) =>
                h(
                  "li",
                  null,
                  h(
                    "a",
                    { href: `/pro/demandes/${r.id}` },
                    h("span", { class: "mono muted" }, `n° ${r.number}`),
                    h("span", { class: "todo-main" }, h("strong", null, r.formulaName), h("small", null, `${r.client.name} · ${r.quantity} × ${euros(r.unitPrice)}`)),
                    h("span", { class: `pill pill-${r.status}` }, r.statusLabel),
                  ),
                ),
              ),
            )
          : h("p", { class: "empty" }, "Tout est à jour."),
      ),
      h(
        "div",
        { class: "dash-side" },
        h(
          "section",
          { class: "card" },
          h("h2", null, "Votre compositeur"),
          h("p", { class: "muted small" }, "Mettez ce lien sur votre site, votre fiche Google et vos réseaux. Vos clients y composent leur parfum à vos couleurs."),
          h(
            "div",
            { class: "copy-line" },
            h("code", null, publicUrl),
            h(
              "button",
              {
                class: "icon-btn",
                "aria-label": "Copier le lien",
                onclick: async () => {
                  try {
                    await navigator.clipboard.writeText(publicUrl);
                    toast("Lien copié.");
                  } catch {
                    toast("Copie impossible : sélectionnez le lien à la main.", "err");
                  }
                },
              },
              icon("copy", 17),
            ),
          ),
          h("a", { href: publicUrl, target: "_blank", rel: "noopener", class: "btn btn-ghost btn-sm" }, icon("external", 15), "Ouvrir"),
        ),
        h(
          "section",
          { class: "card" },
          h("h2", null, "Matières les plus demandées"),
          stats.top.length
            ? h(
                "ul",
                { class: "bars" },
                stats.top.map((t) => h("li", null, h("span", null, t.name), h("span", { class: "bar" }, h("span", { style: `width:${(t.n / maxTop) * 100}%` })), h("strong", null, String(t.n)))),
              )
            : h("p", { class: "muted small" }, "Apparaîtra avec les premières demandes."),
          h("p", { class: "muted small" }, "Sur 90 jours : nombre de demandes qui contiennent la matière. Pratique pour anticiper vos achats."),
        ),
      ),
    ),
  );
}
