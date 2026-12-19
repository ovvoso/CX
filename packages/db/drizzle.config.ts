import { defineConfig } from "drizzle-kit";

// Génération des migrations : `pnpm --filter @cx/db db:generate`.
// Les politiques RLS et les triggers d'immuabilité sont dans une migration SQL écrite à la main.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  out: "./migrations",
  casing: "snake_case",
});
