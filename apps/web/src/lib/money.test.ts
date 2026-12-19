import { describe, expect, it } from "vitest";
import { formatDelta, formatGnf } from "./money.ts";

describe("formatGnf", () => {
  it("sépare les milliers et n'affiche jamais de décimales", () => {
    expect(formatGnf(1_250_000).replace(/\s/g, " ")).toBe("1 250 000 GNF");
  });

  it("formate les suppléments", () => {
    expect(formatDelta(0)).toBe("inclus");
    expect(formatDelta(5_000).replace(/\s/g, " ")).toBe("+5 000 GNF");
    expect(formatDelta(-2_000).replace(/\s/g, " ")).toBe("−2 000 GNF");
  });
});
