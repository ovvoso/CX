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
| GET | `/v1/restaurants/{restaurantId}/settings` | propriétaire ou manager — nom et coordonnées (en-tête des tickets) |
| PATCH | `/v1/restaurants/{restaurantId}/settings` | propriétaire — tracé `restaurant.updated` |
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
| POST | `/v1/sync/push` | caisse — lot d'actions du journal local (docs/07) |
| GET | `/v1/sync/pull` | caisse — menu, personnel, en-tête des tickets, numérotation (docs/07) |
| GET | `/v1/restaurants/{restaurantId}/reports/daily` | propriétaire ou manager — rapport du jour, `?date=AAAA-MM-JJ` facultatif (docs/05) |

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
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL` | Stockage des photos (ADR 0009), tout ou rien. Sans elles, l'envoi de photos est désactivé. `S3_REGION` vaut `auto` par défaut. |

## Commandes

- `pnpm --filter @cx/api dev` : lance l'API.
- `pnpm --filter @cx/api restaurant:create "Le Bon Goût" proprio@exemple.com` : crée un restaurant pour un compte déjà inscrit.
- `pnpm typecheck`, `pnpm test` (depuis la racine ; voir docs/11 pour la base de test).
