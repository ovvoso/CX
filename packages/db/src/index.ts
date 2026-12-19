/**
 * @cx/db — Schéma PostgreSQL (Drizzle), migrations, isolation par restaurant (RLS).
 * Utilisé uniquement par apps/api. Tout accès aux données métier passe par `withRestaurant`.
 */
export * from "./client.ts";
export * from "./migrate.ts";
export * as schema from "./schema/index.ts";
export * from "./tenant.ts";
