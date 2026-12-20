import { describe, expect, it } from "vitest";
import {
  businessDateOf,
  formatReceiptNumber,
  mergeReceiptCounter,
  nextReceiptCounter,
} from "./receipt.ts";

describe("numérotation des tickets", () => {
  it("donne le jour d'exploitation dans le fuseau du restaurant", () => {
    expect(businessDateOf(new Date("2026-12-19T23:30:00Z"), "Africa/Conakry")).toBe("2026-12-19");
    expect(businessDateOf(new Date("2026-12-19T23:30:00Z"), "Asia/Tokyo")).toBe("2026-12-20");
  });

  it("formate le numéro avec le code de la caisse", () => {
    expect(formatReceiptNumber(1, 42)).toBe("01-0042");
    expect(formatReceiptNumber(12, 12345)).toBe("12-12345");
  });

  it("passe au rang suivant, et repart à 1 un nouveau jour", () => {
    expect(nextReceiptCounter(null, "2026-12-20")).toEqual({
      businessDate: "2026-12-20",
      lastNumber: 1,
    });
    const today = { businessDate: "2026-12-20", lastNumber: 41 };
    expect(nextReceiptCounter(today, "2026-12-20").lastNumber).toBe(42);
    expect(nextReceiptCounter(today, "2026-12-21").lastNumber).toBe(1);
  });

  it("garde le plus grand compteur pour un même jour", () => {
    const local = { businessDate: "2026-12-20", lastNumber: 10 };
    expect(mergeReceiptCounter(null, local)).toEqual(local);
    expect(mergeReceiptCounter(local, { businessDate: "2026-12-20", lastNumber: 7 })).toEqual(
      local,
    );
    expect(
      mergeReceiptCounter(local, { businessDate: "2026-12-20", lastNumber: 15 }).lastNumber,
    ).toBe(15);
    expect(mergeReceiptCounter(local, { businessDate: "2026-12-19", lastNumber: 99 })).toEqual(
      local,
    );
    expect(mergeReceiptCounter(local, { businessDate: "2026-12-21", lastNumber: 0 })).toEqual({
      businessDate: "2026-12-21",
      lastNumber: 0,
    });
  });
});
