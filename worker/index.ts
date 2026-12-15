import { api } from "./api";
import { type Env, HttpError, json } from "./http";

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    // Les requêtes qui modifient des données doivent venir du site lui-même
    if (req.method !== "GET") {
      const origin = req.headers.get("origin");
      if (origin && origin !== url.origin) return json({ error: "Origine refusée." }, { status: 403 });
    }
    try {
      return await api(req, env, url);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, { status: e.status });
      console.error(e);
      return json({ error: "Une erreur est survenue. Réessayez dans un instant." }, { status: 500 });
    }
  },
};
