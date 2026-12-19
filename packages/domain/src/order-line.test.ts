import { describe, expect, it } from "vitest";
import { DomainError } from "./errors.ts";
import { ids, makeBurger } from "./fixtures.test-utils.ts";
import { buildOrderLine } from "./order-line.ts";

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (error) {
    return error instanceof DomainError ? error.code : "AUTRE";
  }
  return undefined;
}

describe("buildOrderLine", () => {
  it("calcule le prix unitaire avec les suppléments et le total de ligne", () => {
    const line = buildOrderLine(makeBurger(), 2, [ids.sizeLarge, ids.extraCheese]);
    expect(line.unitPrice).toBe(48_000);
    expect(line.lineTotal).toBe(96_000);
    expect(line.basePrice).toBe(40_000);
    expect(line.choices.map((c) => c.name)).toEqual(["Grand", "Fromage"]);
  });

  it("copie le nom et les prix du menu au moment de la vente", () => {
    const product = makeBurger();
    const line = buildOrderLine(product, 1, [ids.sizeNormal]);
    product.name = "Nouveau nom";
    product.price = 99_000;
    expect(line.productName).toBe("Cheese burger");
    expect(line.unitPrice).toBe(40_000);
  });

  it("accepte un supplément négatif", () => {
    const line = buildOrderLine(makeBurger(), 1, [ids.sizeNormal, ids.noFries]);
    expect(line.unitPrice).toBe(35_000);
  });

  it("accepte un produit sans option", () => {
    const line = buildOrderLine(makeBurger({ options: [] }), 3, []);
    expect(line.lineTotal).toBe(120_000);
    expect(line.choices).toEqual([]);
  });

  it("refuse un produit indisponible", () => {
    expect(
      codeOf(() => buildOrderLine(makeBurger({ isAvailable: false }), 1, [ids.sizeNormal])),
    ).toBe("PRODUCT_UNAVAILABLE");
  });

  it.each([0, -1, 1.5, 1000])("refuse la quantité %s", (quantity) => {
    expect(codeOf(() => buildOrderLine(makeBurger(), quantity, [ids.sizeNormal]))).toBe(
      "INVALID_QUANTITY",
    );
  });

  it("exige le choix obligatoire", () => {
    expect(codeOf(() => buildOrderLine(makeBurger(), 1, []))).toBe("TOO_FEW_CHOICES");
  });

  it("refuse trop de choix pour une option", () => {
    expect(codeOf(() => buildOrderLine(makeBurger(), 1, [ids.sizeNormal, ids.sizeLarge]))).toBe(
      "TOO_MANY_CHOICES",
    );
  });

  it("refuse un choix inconnu", () => {
    expect(codeOf(() => buildOrderLine(makeBurger(), 1, [ids.sizeNormal, ids.unknown]))).toBe(
      "UNKNOWN_CHOICE",
    );
  });

  it("refuse un choix en double", () => {
    expect(codeOf(() => buildOrderLine(makeBurger(), 1, [ids.sizeNormal, ids.sizeNormal]))).toBe(
      "UNKNOWN_CHOICE",
    );
  });

  it("refuse un prix unitaire négatif", () => {
    const cheap = makeBurger({ price: 2_000 });
    expect(codeOf(() => buildOrderLine(cheap, 1, [ids.sizeNormal, ids.noFries]))).toBe(
      "NEGATIVE_UNIT_PRICE",
    );
  });
});
