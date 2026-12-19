import { defineConfig } from "vitest/config";

// Couverture exigée par docs/11-tests-qualite.md : ≥ 95 % sur packages/domain.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/**/*.test-utils.ts", "src/index.ts"],
      thresholds: { lines: 95, functions: 95, branches: 95, statements: 95 },
    },
  },
});
