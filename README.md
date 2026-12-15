# Accord

Compositeur de parfum en ligne, en marque blanche, pour les ateliers de création de parfum.

- **Côté client** (`/a/<atelier>`) : l'orgue de l'atelier, la formule goutte à goutte, la pyramide, l'évolution sur la peau, le caractère, la vérification IFRA, le prix calculé par le serveur ; comptes clients, formules gardées, demandes et suivi.
- **Côté atelier** (`/pro`) : tableau de bord, demandes (statut, note au client, coût de revient, fiche de fabrication PDF), orgue (saisie et import CSV), tarifs, apparence, clients.
- Pas de paiement en ligne : la demande arrive à l'atelier qui confirme et encaisse.

Pile : Vite + TypeScript (sans framework), Cloudflare Worker + D1, pdf-lib. Les prix d'achat ne quittent jamais le serveur.

Aucun catalogue de matières n'est fourni : chaque atelier importe son propre orgue. La démo utilise un orgue fictif de notes génériques, et les limites IFRA y sont des exemples.

## Démo

- Compositeur : `/a/atelier-embruns`, client `client@demo-accord.fr` / `client-demo`
- Atelier : `/pro`, `atelier@demo-accord.fr` / `embruns-demo` (orgue, tarifs et apparence en lecture seule)

## Développement

```bash
npm install
npm test
npx wrangler d1 migrations apply accord --local
npm run build && npx wrangler dev
```

`npx vite-node scripts/demo.ts` régénère `migrations/0002_demo.sql`.

## Mise en ligne

```bash
npx wrangler d1 create accord        # copier l'id dans wrangler.jsonc
npm run db:remote
npm run deploy                        # route : accord.joelbroutin.fr
```
