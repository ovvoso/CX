# @cx/web

Site, back-office et super-admin (Next.js, App Router).

- **Dépend de** : `@cx/contracts`, `@cx/ui`. Jamais de base ni de domaine : tout passe par l'API (docs/01).
- **Relais vers l'API** : `/api/auth/*` et `/v1/*` sont relayés vers `API_URL` (`next.config.ts`).
- **Pages** : `/connexion`, `/inscription`, `/restaurants` (choix), `/r/{restaurantId}` (accueil), `/r/{restaurantId}/menu`, `/r/{restaurantId}/personnel` (modifiable par le propriétaire seul, lecture pour le manager), `/r/{restaurantId}/caisses`, `/r/{restaurantId}/rapports` (rapport du jour, choix du jour), `/r/{restaurantId}/reglages` (nom et coordonnées imprimés sur les tickets ; modifiables par le propriétaire seul).
- **Données** : React Query (`src/lib/queries.ts`) ; réponses validées par les schémas de `@cx/contracts`.

## Lancer en local

1. Base et API : `pnpm --filter @cx/db db:migrate`, puis `pnpm --filter @cx/api dev` (port 3000). Dans `apps/api/.env`, mettre `PUBLIC_URL=http://localhost:3001` et `CORS_ORIGINS=http://localhost:3001`.
2. Back-office : `pnpm --filter @cx/web dev`, puis ouvrir http://localhost:3001 (`API_URL` vaut `http://localhost:3000` par défaut).
3. Créer un compte sur `/inscription`, puis lui donner un restaurant : `pnpm --filter @cx/api restaurant:create "Le Bon Goût" <e-mail>`.
