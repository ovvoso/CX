import { describe, expect, it } from "vitest";
import { DomainError } from "./errors.ts";
import { cash, orangeMoney } from "./fixtures.test-utils.ts";
import { createRefund, isSettled, recordPayment, remainingToPay, totalPaid } from "./payments.ts";

describe("totaux encaissés", () => {
  it("déduit les remboursements", () => {
    const payments = [cash(100_000), { ...orangeMoney(-20_000), transactionRef: null }];
    expect(totalPaid(payments)).toBe(80_000);
    expect(remainingToPay(100_000, payments)).toBe(20_000);
    expect(isSettled(100_000, payments)).toBe(false);
  });

  it("ne renvoie jamais un reste négatif", () => {
    expect(remainingToPay(50_000, [cash(60_000)])).toBe(0);
    expect(isSettled(50_000, [cash(50_000)])).toBe(true);
  });
});

describe("recordPayment — espèces", () => {
  it("calcule le rendu", () => {
    const payment = recordPayment(126_000, [], { method: "cash", amountReceived: 200_000 });
    expect(payment).toMatchObject({
      method: "cash",
      amount: 126_000,
      amountReceived: 200_000,
      changeGiven: 74_000,
    });
  });

  it("accepte le compte exact sans rendu", () => {
    expect(recordPayment(45_000, [], { method: "cash", amountReceived: 45_000 }).changeGiven).toBe(
      0,
    );
  });

  it("gère un paiement partiel (début de paiement mixte)", () => {
    const payment = recordPayment(126_000, [], { method: "cash", amountReceived: 100_000 });
    expect(payment).toMatchObject({ amount: 100_000, changeGiven: 0 });
  });

  it("refuse un montant reçu invalide", () => {
    expect(() => recordPayment(10_000, [], { method: "cash", amountReceived: 1.5 })).toThrow(
      DomainError,
    );
  });
});

describe("recordPayment — mobile money", () => {
  it("enregistre la référence et le montant", () => {
    const payment = recordPayment(45_000, [], {
      method: "orange_money",
      amount: 45_000,
      transactionRef: "OM98765",
    });
    expect(payment).toEqual({
      method: "orange_money",
      amount: 45_000,
      amountReceived: null,
      changeGiven: null,
      transactionRef: "OM98765",
      reason: null,
    });
  });

  it("refuse un montant supérieur au reste à payer", () => {
    expect(() =>
      recordPayment(45_000, [], { method: "mtn_momo", amount: 50_000, transactionRef: "MTN12345" }),
    ).toThrow("dépasse le reste à payer");
  });
});

describe("recordPayment — paiement mixte", () => {
  it("solde la commande avec espèces puis Orange Money", () => {
    const first = recordPayment(126_000, [], { method: "cash", amountReceived: 100_000 });
    const second = recordPayment(126_000, [first], {
      method: "orange_money",
      amount: 26_000,
      transactionRef: "OM55555",
    });
    expect(isSettled(126_000, [first, second])).toBe(true);
  });

  it("refuse un paiement sur une commande déjà réglée", () => {
    expect(() =>
      recordPayment(10_000, [cash(10_000)], { method: "cash", amountReceived: 5_000 }),
    ).toThrow("déjà réglée");
  });
});

describe("createRefund", () => {
  it("crée un paiement négatif avec motif", () => {
    const refund = createRefund([cash(50_000)], "cash", 20_000, "Produit manquant");
    expect(refund).toMatchObject({ method: "cash", amount: -20_000, reason: "Produit manquant" });
  });

  it("refuse de rembourser plus que l'encaissé", () => {
    expect(() => createRefund([cash(50_000)], "cash", 60_000, "Erreur")).toThrow(DomainError);
  });

  it("refuse un remboursement nul", () => {
    expect(() => createRefund([cash(50_000)], "cash", 0, "Erreur")).toThrow(DomainError);
  });
});
