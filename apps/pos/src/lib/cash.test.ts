import { describe, expect, it } from "vitest";
import { quickAmounts } from "./cash.ts";

describe("montants rapides", () => {
  it("propose le montant exact puis les montants ronds au-dessus", () => {
    expect(quickAmounts(126_000)).toEqual([126_000, 130_000, 140_000, 150_000]);
    expect(quickAmounts(43_500)).toEqual([43_500, 45_000, 50_000, 60_000]);
  });

  it("évite les doublons quand le montant est déjà rond", () => {
    expect(quickAmounts(40_000)).toEqual([40_000, 50_000]);
    expect(quickAmounts(0)).toEqual([]);
  });
});
