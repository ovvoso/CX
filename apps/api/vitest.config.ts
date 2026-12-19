import { defineConfig } from "vitest/config";

// Tests d'intégration de l'API sur un vrai PostgreSQL (docs/11) : DATABASE_URL obligatoire.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
    env: { NODE_ENV: "test" },
  },
});
