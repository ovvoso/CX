import { defineConfig } from "vitest/config";

// Tests d'intégration sur un vrai PostgreSQL (docs/11) : DATABASE_URL obligatoire.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
