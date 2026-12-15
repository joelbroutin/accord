import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/newsreader";
import "./style.css";
import { link } from "./api";
import { h } from "./ui/dom";
import { renderLanding } from "./pages/landing";

const app = document.getElementById("app")!;
let seq = 0;

async function route() {
  const n = ++seq;
  const parts = location.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  const params = new URLSearchParams(location.search);
  let el: HTMLElement;
  try {
    if (!parts.length) el = renderLanding();
    else if (parts[0] === "a" && parts[1]) {
      if (parts[2] === "mes-creations") el = await (await import("./pages/creations")).renderCreations(parts[1]);
      else el = await (await import("./pages/composer")).renderComposer(parts[1], params);
    } else if (parts[0] === "pro") {
      const pro = await import("./pages/pro/shell");
      if (parts[1] === "connexion" || parts[1] === "inscription") el = pro.renderProLogin(parts[1]);
      else el = await pro.renderPro(parts.slice(1), params);
    } else el = notFound("Cette page n'existe pas.");
  } catch (e) {
    const status = (e as { status?: number }).status;
    el = notFound(status === 404 ? "Cet atelier n'existe pas ou a changé d'adresse." : (e as Error).message);
  }
  if (n !== seq) return;
  app.replaceChildren(el);
  document.body.dataset.space = parts[0] === "pro" ? "pro" : parts[0] === "a" ? "atelier" : "accord";
  window.scrollTo(0, 0);
  el.querySelector("h1")?.setAttribute("tabindex", "-1");
}

function notFound(msg: string) {
  document.title = "Page introuvable · Accord";
  return h("main", { class: "auth" }, h("div", { class: "auth-box" }, h("h1", null, "Introuvable"), h("p", { class: "muted" }, msg), h("a", { href: "/", class: "btn btn-primary" }, "Retour à l'accueil")));
}

document.addEventListener("click", link);
window.addEventListener("popstate", route);
route();
