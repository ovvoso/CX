import type { OrderLine } from "@cx/contracts";
import { describe, expect, it } from "vitest";
import { ids, makeBurger } from "./fixtures.test-utils.ts";
import { buildOrderLine } from "./order-line.ts";
import { computeOrderTotals } from "./totals.ts";
import { verifyOrderTotals } from "./verify-order.ts";

const first = buildOrderLine(makeBurger(), 2, [ids.sizeLarge, ids.extraCheese]);
const second = buildOrderLine(makeBurger({ options: [], price: 8_000 }), 1, []);
const lines: OrderLine[] = [first, second];
const discount = { kind: "percent", value: 10 } as const;
const totals = computeOrderTotals(lines, discount);

describe("verifyOrderTotals", () => {
  it("accepte une commande juste, même à un prix qui n'est plus celui du menu", () => {
    expect(() => verifyOrderTotals(lines, discount, totals)).not.toThrow();
    const oldPrice = buildOrderLine(makeBurger({ options: [], price: 30_000 }), 3, []);
    expect(() => verifyOrderTotals([oldPrice], null, computeOrderTotals([oldPrice]))).not.toThrow();
  });

  it("refuse un prix unitaire qui ne correspond pas aux suppléments", () => {
    const wrong = { ...first, unitPrice: first.unitPrice - 1_000 };
    expect(() => verifyOrderTotals([wrong, second], discount, totals)).toThrow(
      expect.objectContaining({ code: "INCONSISTENT_ORDER" }),
    );
  });

  it("refuse un prix unitaire négatif", () => {
    const negative = {
      ...buildOrderLine(makeBurger({ options: [], price: 1_000 }), 1, []),
      choices: [{ choiceId: ids.noFries, name: "Sans frites", priceDelta: -2_000 }],
      unitPrice: -1_000,
      lineTotal: -1_000,
    };
    expect(() => verifyOrderTotals([negative], null, computeOrderTotals([negative]))).toThrow(
      /Prix unitaire faux/,
    );
  });

  it("refuse un total de ligne faux", () => {
    const wrong = { ...first, lineTotal: first.lineTotal + 1 };
    expect(() => verifyOrderTotals([wrong], null, computeOrderTotals([wrong]))).toThrow(
      /Total de ligne faux/,
    );
  });

  it("refuse des totaux qui ne correspondent pas aux lignes ou à la remise", () => {
    expect(() => verifyOrderTotals(lines, null, totals)).toThrow(/totaux/);
    expect(() =>
      verifyOrderTotals(lines, discount, { ...totals, total: totals.total - 1 }),
    ).toThrow(/totaux/);
    expect(() =>
      verifyOrderTotals(lines, discount, { ...totals, subtotal: totals.subtotal + 1 }),
    ).toThrow(/totaux/);
  });
});
