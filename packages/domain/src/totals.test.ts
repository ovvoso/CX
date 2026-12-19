import type { OrderLine } from "@cx/contracts";
import { describe, expect, it } from "vitest";
import { ids, makeBurger } from "./fixtures.test-utils.ts";
import { buildOrderLine } from "./order-line.ts";
import { computeOrderTotals } from "./totals.ts";

function line(total: number): OrderLine {
  return { ...buildOrderLine(makeBurger({ options: [] }), 1, []), lineTotal: total };
}

describe("computeOrderTotals", () => {
  it("additionne les lignes sans remise", () => {
    const lines = [
      buildOrderLine(makeBurger(), 2, [ids.sizeNormal]),
      buildOrderLine(makeBurger({ options: [], price: 30_000 }), 1, []),
      buildOrderLine(makeBurger({ options: [], price: 8_000 }), 2, []),
    ];
    expect(computeOrderTotals(lines)).toEqual({ subtotal: 126_000, discount: 0, total: 126_000 });
  });

  it("renvoie zéro pour une commande vide", () => {
    expect(computeOrderTotals([])).toEqual({ subtotal: 0, discount: 0, total: 0 });
  });

  it("applique une remise en montant", () => {
    expect(computeOrderTotals([line(50_000)], { kind: "amount", value: 5_000 })).toEqual({
      subtotal: 50_000,
      discount: 5_000,
      total: 45_000,
    });
  });

  it("plafonne une remise en montant au sous-total", () => {
    expect(computeOrderTotals([line(3_000)], { kind: "amount", value: 5_000 }).total).toBe(0);
  });

  it("applique une remise en pourcentage arrondie au franc inférieur", () => {
    expect(computeOrderTotals([line(35_005)], { kind: "percent", value: 10 })).toEqual({
      subtotal: 35_005,
      discount: 3_500,
      total: 31_505,
    });
  });

  it("accepte une remise de 100 %", () => {
    expect(computeOrderTotals([line(20_000)], { kind: "percent", value: 100 }).total).toBe(0);
  });
});
