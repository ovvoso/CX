# Décisions d'architecture (ADR)

Un ADR trace **une** décision : le contexte, le choix, les conséquences. Il ne se réécrit pas : pour changer d'avis, on crée un nouvel ADR qui remplace l'ancien.

Modèle : [0000-modele.md](0000-modele.md).

Statuts : **proposé** (en discussion) → **accepté** (validé par le propriétaire du projet) ou **rejeté**. Plus tard, un ADR accepté peut devenir **remplacé par NNNN**. Aucun document ni code ne suit une décision tant qu'elle n'est pas acceptée.

| N° | Décision | Statut |
|---|---|---|
| [0001](0001-monorepo-pnpm-turborepo.md) | Monorepo pnpm + Turborepo | Accepté |
| [0002](0002-caisse-react-vite-tauri.md) | Caisse en React + Vite emballée par Tauri 2 | Accepté |
| [0003](0003-api-hono-rest-openapi.md) | API REST avec Hono et OpenAPI | Accepté |
| [0004](0004-drizzle-orm.md) | Drizzle comme ORM unique | Accepté |
| [0005](0005-postgresql-rls-restaurant-id.md) | PostgreSQL, `restaurant_id` partout et RLS | Accepté |
| [0006](0006-synchro-outbox-idempotente.md) | Synchronisation par file de mutations idempotentes | Accepté |
| [0007](0007-pas-de-redis-au-mvp.md) | Pas de Redis au MVP | Accepté |
| [0008](0008-better-auth-et-pin.md) | Better Auth + PIN sur la caisse | Accepté |
| [0009](0009-photos-stockage-compatible-s3.md) | Photos des produits : stockage compatible S3, fournisseur choisi au déploiement | Accepté |
| [0010](0010-journal-local-unique.md) | Base locale de la caisse : un journal d'actions unique | Accepté |
| [0011](0011-hebergement-plateformes-gerees.md) | Hébergement du pilote : Render (API, PostgreSQL) et Vercel (back-office), en Europe | Accepté |
