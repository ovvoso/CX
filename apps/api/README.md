# @cx/api

API REST (Hono + OpenAPI) : seule porte d'entrée vers PostgreSQL.

- **Dépend de** : `@cx/contracts`, `@cx/domain`, `@cx/db`.
- **Organisation** : `routes → service → (domaine + repository)`, un dossier par module dans `src/modules/` (docs/01).
- **Assemblage** : `src/app.ts` (testable, dépendances injectées) ; serveur : `src/server.ts`.
- **Contrat** : `GET /openapi.json` (OpenAPI 3.1, généré depuis les schémas Zod).
- **Erreurs** : toujours `{ "error": { "code", "message", "details?" } }`.

## Routes

| Méthode | Chemin | Accès |
|---|---|---|
| GET | `/health` | public |
| GET, POST | `/api/auth/*` | Better Auth (inscription, connexion, déconnexion, session) |
| GET | `/v1/me/restaurants` | compte connecté |
| POST | `/v1/restaurants/{restaurantId}/devices` | propriétaire ou manager — renvoie le jeton **une seule fois** |
| GET | `/v1/restaurants/{restaurantId}/devices` | propriétaire ou manager |
| POST | `/v1/restaurants/{restaurantId}/devices/{deviceId}/revoke` | propriétaire ou manager |
| GET | `/v1/device/me` | caisse (`Authorization: Bearer cxd.…`) |
| GET | `/v1/restaurants/{restaurantId}/menu` | propriétaire ou manager (tout le menu) |
| POST, PATCH, DELETE | `/v1/restaurants/{restaurantId}/menu/categories[/{id}]` | propriétaire ou manager |
| POST, PATCH, DELETE | `/v1/restaurants/{restaurantId}/menu/products[/{id}]` | propriétaire ou manager — `options` remplace toutes les options |
| PUT, DELETE | `/v1/restaurants/{restaurantId}/menu/products/{id}/photo` | propriétaire ou manager — le corps du PUT est l'image (JPEG, PNG, WebP, 2 Mo au plus) ; 503 si le stockage n'est pas configuré |
| GET | `/v1/device/menu` | caisse (catégories actives, produits disponibles) |
| GET | `/v1/restaurants/{restaurantId}/staff` | propriétaire ou manager |
| POST, PATCH, DELETE | `/v1/restaurants/{restaurantId}/staff[/{id}]` | propriétaire |
| POST | `/v1/restaurants/{restaurantId}/staff/{id}/pin` | propriétaire |
| GET | `/v1/device/staff` | caisse (personnel actif, PIN hachés) |
| POST, GET | `/v1/device/cash-sessions`, `/current`, `/{id}/movements`, `/{id}/close` | caisse |
| POST, GET | `/v1/device/orders`, `/{id}`, `/{id}/payments`, `/{id}/refunds`, `/{id}/cancel` | caisse |

Détail des routes de caisse et de leurs refus : [docs/09](../../docs/09-paiements.md#api-de-la-caisse-étape-2c).

Suppressions : toujours **logiques** (`deleted_at`) pour le menu et le personnel, car les tickets passés y font référence.

## Configuration (`apps/api/.env`, jamais commité)

| Variable | Exemple |
|---|---|
| `DATABASE_URL` | `postgres://cx_owner:cx@localhost:5432/cx` |
| `AUTH_SECRET` | 32 caractères aléatoires au moins (`openssl rand -base64 32`) |
| `PUBLIC_URL` | `http://localhost:3001` (adresse du back-office, qui relaie `/api/auth`) |
| `CORS_ORIGINS` | `http://localhost:3001` |
| `PORT` | `3000` |
| `SENTRY_DSN` | Facultatif. Adresse du projet Sentry (`https://<clé>@<hôte>/<projet>`) : les erreurs inattendues y sont envoyées, sans données de la requête. |
| `SENTRY_ENVIRONMENT` | Facultatif, `NODE_ENV` par défaut (`production`, `staging`…). |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL` | Stockage des photos (ADR 0009), tout ou rien. Sans elles, l'envoi de photos est désactivé. `S3_REGION` vaut `auto` par défaut. |

Une variable laissée vide compte comme absente.

## Déploiement (ADR 0011)

- Image : `docker build -f apps/api/Dockerfile .` depuis la racine. Elle garde la forme du monorepo (Node n'exécute pas de TypeScript dans `node_modules`).
- Migrations avant chaque version : `node ../../packages/db/src/scripts/migrate.ts` (dans l'image), lancé par Render (`preDeployCommand` de `render.yaml`).
- Santé : `GET /health`.
- Première mise en ligne : Render > Blueprints > New, choisir le dépôt ; Render lit `render.yaml` et demande `PUBLIC_URL`, `CORS_ORIGINS`, `SENTRY_DSN` et les `S3_*` (laisser vide ce qui n'est pas prêt).

## Commandes

- `pnpm --filter @cx/api dev` : lance l'API.
- `pnpm --filter @cx/api restaurant:create "Le Bon Goût" proprio@exemple.com` : crée un restaurant pour un compte déjà inscrit.
- `pnpm typecheck`, `pnpm test` (depuis la racine ; voir docs/11 pour la base de test).
