/** Côté client d'un atelier : chargement, en-tête aux couleurs de l'atelier, connexion. */
import { api } from "../api";
import type { Appearance, Concentration, PublicMaterial } from "../../shared/types";
import { field, h, icon, modal, toast } from "../ui/dom";

export interface AtelierData {
  slug: string;
  demo: boolean;
  appearance: Appearance;
  concentrations: Concentration[];
  bottles: number[];
  materials: PublicMaterial[];
  me: { name: string; email: string } | null;
}

const cache = new Map<string, AtelierData>();

export async function loadAtelier(slug: string, fresh = false): Promise<AtelierData> {
  if (!fresh && cache.has(slug)) return cache.get(slug)!;
  const d = await api<AtelierData>(`a/${encodeURIComponent(slug)}`);
  cache.set(slug, d);
  return d;
}

/** Applique les couleurs de l'atelier à la page */
export function theme(a: Appearance) {
  const r = document.documentElement.style;
  r.setProperty("--brand", a.color);
  r.setProperty("--paper", a.paper);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", a.paper);
}

export function header(d: AtelierData, page: "composer" | "creations", onAuth: () => void) {
  const a = d.appearance;
  const account = d.me
    ? h(
        "div",
        { class: "acct" },
        h("a", { href: `/a/${d.slug}/mes-creations`, class: page === "creations" ? "on" : "" }, "Mes créations"),
        h(
          "button",
          {
            class: "linklike",
            onclick: async () => {
              await api(`a/${d.slug}/deconnexion`, { method: "POST" });
              d.me = null;
              toast("Vous êtes déconnecté.");
              onAuth();
            },
          },
          "Se déconnecter",
        ),
      )
    : h("button", { class: "btn btn-ghost btn-sm", onclick: () => authModal(d, "connexion", onAuth) }, icon("user", 16), "Se connecter");
  return h(
    "header",
    { class: "ws-head" },
    h("a", { href: `/a/${d.slug}`, class: "ws-brand" }, h("span", { class: "ws-name" }, a.name), a.city ? h("span", { class: "ws-city" }, a.city) : null),
    h("nav", { class: "ws-nav", "aria-label": "Atelier" }, h("a", { href: `/a/${d.slug}`, class: page === "composer" ? "on" : "" }, "Composer"), account),
  );
}

export function demoBanner(d: AtelierData) {
  if (!d.demo) return null;
  return h(
    "div",
    { class: "demo-banner" },
    h("p", null, h("strong", null, "Atelier de démonstration. "), "Compte client de test : ", h("code", null, "client@demo-accord.fr"), " · mot de passe ", h("code", null, "client-demo"), ". Les demandes envoyées ici n'engagent personne."),
    h("a", { href: "/" }, "Découvrir Accord"),
  );
}

export function footer(d: AtelierData) {
  return h("footer", { class: "ws-foot" }, h("p", null, `${d.appearance.name}${d.appearance.city ? ` · ${d.appearance.city}` : ""}`), h("p", null, "Compositeur propulsé par ", h("a", { href: "/" }, "Accord")));
}

/** Connexion ou création de compte client */
export function authModal(d: AtelierData, mode: "connexion" | "inscription", done: () => void, reason?: string) {
  let current = mode;
  const body = h("div", { class: "form" });
  const err = h("p", { class: "form-err", role: "alert" });
  const name = h("input", { autocomplete: "name" });
  const email = h("input", { type: "email", autocomplete: "email" });
  const pw = h("input", { type: "password", autocomplete: current === "connexion" ? "current-password" : "new-password", minlength: 8 });
  const submit = h("button", { class: "btn btn-brand btn-block", type: "submit" });
  const paint = () => {
    body.replaceChildren(
      reason ? h("p", { class: "muted" }, reason) : "",
      h(
        "div",
        { class: "seg seg-full", role: "tablist" },
        h("button", { type: "button", role: "tab", class: current === "connexion" ? "on" : "", "aria-selected": String(current === "connexion"), onclick: () => ((current = "connexion"), paint()) }, "J'ai un compte"),
        h("button", { type: "button", role: "tab", class: current === "inscription" ? "on" : "", "aria-selected": String(current === "inscription"), onclick: () => ((current = "inscription"), paint()) }, "Créer un compte"),
      ),
      h(
        "form",
        {
          class: "form",
          onsubmit: async (e: Event) => {
            e.preventDefault();
            err.textContent = "";
            submit.disabled = true;
            try {
              const r = await api<{ me: { name: string; email: string } }>(`a/${d.slug}/${current}`, {
                body: { name: name.value, email: email.value, password: pw.value },
              });
              d.me = r.me;
              close();
              toast(current === "connexion" ? `Bonjour ${r.me.name.split(" ")[0]} !` : "Votre compte est créé.");
              done();
            } catch (x) {
              err.textContent = (x as Error).message;
            } finally {
              submit.disabled = false;
            }
          },
        },
        current === "inscription" ? field("Prénom et nom", name) : null,
        field("Adresse e-mail", email),
        field("Mot de passe", pw, current === "inscription" ? "8 caractères au minimum." : undefined),
        err,
        (submit.textContent = current === "connexion" ? "Se connecter" : "Créer mon compte", submit),
      ),
      d.demo && current === "connexion"
        ? h(
            "button",
            {
              type: "button",
              class: "linklike small",
              onclick: () => {
                email.value = "client@demo-accord.fr";
                pw.value = "client-demo";
              },
            },
            "Remplir avec le compte client de démonstration",
          )
        : "",
    );
  };
  paint();
  const close = modal({ title: d.appearance.name, body });
}
