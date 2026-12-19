# @cx/db

Schéma PostgreSQL (Drizzle), migrations, isolation par restaurant (RLS) et immuabilité des ventes.

- **Utilisé par** : `apps/api` uniquement.
- **Règle d'or** : tout accès aux données métier passe par `withRestaurant(db, restaurantId, travail)`.
- **Documentation** : [docs/04-base-de-donnees.md](../../docs/04-base-de-donnees.md).

## Commandes

| Commande | Rôle |
|---|---|
| `pnpm --filter @cx/db db:generate` | Génère une migration à partir du schéma |
| `pnpm --filter @cx/db db:custom` | Crée une migration SQL vide (RLS, triggers) |
| `DATABASE_URL=… pnpm --filter @cx/db test` | Tests d'intégration sur une base **jetable** (rôle non superutilisateur) |
