/** Page d'accueil d'Accord, pour les ateliers et parfumeurs. */
import { h, icon } from "../ui/dom";
import { brandMark } from "../ui/brand";

export function renderLanding(): HTMLElement {
  document.title = "Accord · Le compositeur de parfum pour votre atelier";
  document.documentElement.style.removeProperty("--brand");
  document.documentElement.style.removeProperty("--paper");

  const strip = (label: string, pct: number, color: string, note: string) =>
    h("div", { class: "lp-strip" }, h("span", { class: "lp-strip-bar", style: `--w:${pct}%;--c:${color}` }), h("span", { class: "lp-strip-name" }, label), h("span", { class: "lp-strip-note" }, note));

  return h(
    "div",
    { class: "lp" },
    h(
      "header",
      { class: "lp-head" },
      h("a", { href: "/", class: "brand" }, brandMark(), "Accord"),
      h("nav", null, h("a", { href: "/a/atelier-embruns" }, "Démo"), h("a", { href: "/pro/connexion" }, "Espace atelier"), h("a", { href: "/pro/inscription", class: "btn btn-primary btn-sm" }, "Créer mon atelier")),
    ),
    h(
      "main",
      null,
      h(
        "section",
        { class: "lp-hero" },
        h(
          "div",
          { class: "lp-hero-text" },
          h("h1", null, "Vos clients composent leur parfum chez eux. Vous le fabriquez à l'atelier."),
          h(
            "p",
            { class: "lp-lead" },
            "Accord met votre orgue en ligne, à votre nom et à vos couleurs. Le client dose ses matières goutte à goutte, voit sa pyramide et son prix, puis vous envoie sa formule. Vous recevez une demande prête à peser.",
          ),
          h(
            "div",
            { class: "lp-cta" },
            h("a", { href: "/a/atelier-embruns", class: "btn btn-primary" }, "Essayer le compositeur"),
            h("a", { href: "/pro/connexion", class: "btn btn-ghost" }, "Voir l'espace atelier"),
          ),
          h("p", { class: "muted small" }, "Démo client : client@demo-accord.fr / client-demo. Démo atelier : atelier@demo-accord.fr / embruns-demo."),
        ),
        h(
          "figure",
          { class: "lp-card", "aria-label": "Exemple de formule" },
          h("p", { class: "lp-card-title" }, "Marée basse"),
          h("p", { class: "lp-card-sub" }, "Eau de parfum · 50 ml"),
          strip("Bergamote", 18, "#E2B04A", "Tête"),
          strip("Accord marin", 14, "#E2B04A", "Tête"),
          strip("Iris", 22, "#C9708C", "Cœur"),
          strip("Cèdre", 26, "#7B5B45", "Fond"),
          strip("Musc blanc", 20, "#7B5B45", "Fond"),
          h("div", { class: "lp-card-foot" }, h("span", null, "Tenue estimée : 7 h"), h("strong", null, "62 €")),
        ),
      ),
      h(
        "section",
        { class: "lp-split" },
        h(
          "div",
          null,
          h("h2", null, "Côté client"),
          h(
            "ul",
            { class: "lp-list" },
            h("li", null, h("strong", null, "Votre orgue, vos mots. "), "Le client choisit parmi vos matières, filtrées par famille et par étage, avec vos descriptions."),
            h("li", null, h("strong", null, "Il voit ce qu'il compose. "), "Pyramide olfactive, évolution sur la peau heure par heure, caractère dominant."),
            h("li", null, h("strong", null, "Le prix juste, tout de suite. "), "Calculé sur vos tarifs à chaque goutte. Vos prix d'achat ne quittent jamais le serveur."),
            h("li", null, h("strong", null, "Ses créations gardées. "), "Il enregistre ses formules, envoie sa demande et suit sa fabrication."),
          ),
        ),
        h(
          "div",
          null,
          h("h2", null, "Côté atelier"),
          h(
            "ul",
            { class: "lp-list" },
            h("li", null, h("strong", null, "Votre orgue importé en une fois. "), "Depuis votre tableur Excel ou LibreOffice, en CSV, avec vos prix et vos limites IFRA."),
            h("li", null, h("strong", null, "Des demandes vérifiées. "), "Une formule qui dépasse une limite IFRA de votre orgue ne peut pas être envoyée."),
            h("li", null, h("strong", null, "La fiche de fabrication. "), "Grammes par matière pour le nombre de flacons demandés, alcool, en PDF."),
            h("li", null, h("strong", null, "Votre marge sous les yeux. "), "Coût de revient, prix annoncé et matières les plus demandées."),
          ),
        ),
      ),
      h(
        "section",
        { class: "lp-steps" },
        h("h2", null, "En ligne en une après-midi"),
        h(
          "ol",
          null,
          h("li", null, h("strong", null, "Créez votre atelier"), h("p", null, "Votre nom, votre ville : votre compositeur a son adresse tout de suite.")),
          h("li", null, h("strong", null, "Importez votre orgue"), h("p", null, "Téléchargez le modèle, collez-y vos matières, importez le fichier.")),
          h("li", null, h("strong", null, "Réglez tarifs et couleurs"), h("p", null, "Concentrations, flacons, coefficient, couleur et textes d'accueil.")),
          h("li", null, h("strong", null, "Partagez le lien"), h("p", null, "Sur votre site, votre fiche Google, vos réseaux, en QR code en boutique.")),
        ),
      ),
      h(
        "section",
        { class: "lp-end" },
        h("h2", null, "Pour les ateliers de création de parfum, parfumeries et ateliers olfactifs."),
        h("p", { class: "muted" }, "Pas de paiement en ligne : la demande arrive chez vous, vous confirmez avec le client et encaissez comme d'habitude."),
        h("a", { href: "/pro/inscription", class: "btn btn-primary" }, icon("flask", 17), "Créer mon atelier"),
      ),
    ),
    h("footer", { class: "lp-foot" }, h("p", null, "Accord · conçu et développé par ", h("a", { href: "https://joelbroutin.fr" }, "Joël Broutin"), ", Wimereux")),
  );
}
