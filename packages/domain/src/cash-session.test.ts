import { describe, expect, it } from "vitest";
import { closeCashSession, summarizeCashSession } from "./cash-session.ts";
import { DomainError } from "./errors.ts";
import { cash, orangeMoney } from "./fixtures.test-utils.ts";

describe("summarizeCashSession", () => {
  it("calcule les espèces attendues et les totaux par moyen", () => {
    const summary = summarizeCashSession(
      50_000,
      [cash(126_000, 200_000), orangeMoney(45_000), cash(-10_000)],
      [
        { kind: "in", amount: 20_000, reason: "Monnaie" },
        { kind: "out", amount: 15_000, reason: "Achat gaz" },
      ],
    );
    expect(summary).toEqual({
      openingFloat: 50_000,
      cashSales: 116_000,
      cashIn: 20_000,
      cashOut: 15_000,
      expectedCash: 171_000,
      totalsByMethod: { cash: 116_000, orange_money: 45_000, mtn_momo: 0 },
    });
  });

  it("refuse un fond de caisse invalide", () => {
    expect(() => summarizeCashSession(-1, [], [])).toThrow(DomainError);
  });
});

describe("closeCashSession", () => {
  it("clôture sans écart sans motif", () => {
    expect(closeCashSession(171_000, 171_000, null)).toEqual({
      expectedCash: 171_000,
      countedCash: 171_000,
      variance: 0,
    });
  });

  it("calcule un manque et exige un motif", () => {
    expect(() => closeCashSession(171_000, 170_000, null)).toThrow("doit être justifié");
    expect(() => closeCashSession(171_000, 170_000, "  ")).toThrow(DomainError);
    expect(closeCashSession(171_000, 170_000, "Erreur de rendu").variance).toBe(-1_000);
  });

  it("calcule un excédent", () => {
    expect(closeCashSession(171_000, 172_000, "Pourboire oublié").variance).toBe(1_000);
  });
});
