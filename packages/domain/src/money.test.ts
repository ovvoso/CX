import { describe, expect, it } from "vitest";
import { DomainError } from "./errors.ts";
import { assertAmount, formatGnf, multiplyAmount, sumAmounts } from "./money.ts";

describe("assertAmount", () => {
  it("accepte zéro et les entiers positifs", () => {
    expect(assertAmount(0)).toBe(0);
    expect(assertAmount(125_000)).toBe(125_000);
  });

  it.each([-1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1])("refuse %s", (value) => {
    expect(() => assertAmount(value)).toThrow(DomainError);
  });

  it("précise le libellé dans le message", () => {
    expect(() => assertAmount(-5, "Fond de caisse")).toThrow("Fond de caisse invalide : -5");
  });
});

describe("sumAmounts", () => {
  it("additionne des montants signés", () => {
    expect(sumAmounts([40_000, 5_000, -5_000])).toBe(40_000);
    expect(sumAmounts([])).toBe(0);
  });

  it("refuse une somme hors des entiers sûrs", () => {
    expect(() => sumAmounts([Number.MAX_SAFE_INTEGER, 1])).toThrow(DomainError);
  });
});

describe("multiplyAmount", () => {
  it("multiplie par la quantité", () => {
    expect(multiplyAmount(35_000, 3)).toBe(105_000);
  });

  it("refuse un résultat hors limites", () => {
    expect(() => multiplyAmount(Number.MAX_SAFE_INTEGER, 2)).toThrow(DomainError);
  });
});

describe("formatGnf", () => {
  it("groupe les milliers avec une espace insécable", () => {
    expect(formatGnf(125_000)).toBe("125\u00A0000\u00A0GNF");
    expect(formatGnf(1_250_000)).toBe("1\u00A0250\u00A0000\u00A0GNF");
  });

  it("gère les petits montants, zéro et les négatifs", () => {
    expect(formatGnf(500)).toBe("500\u00A0GNF");
    expect(formatGnf(0)).toBe("0\u00A0GNF");
    expect(formatGnf(-74_000)).toBe("-74\u00A0000\u00A0GNF");
  });

  it("propose un format ticket (espace simple, sans devise)", () => {
    expect(formatGnf(126_000, { separator: " " })).toBe("126 000 GNF");
    expect(formatGnf(126_000, { separator: " ", withCurrency: false })).toBe("126 000");
  });
});
