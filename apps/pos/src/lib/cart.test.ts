import type { MenuProduct } from "@cx/contracts";
import { describe, expect, it } from "vitest";
import { addItem, cartInputs, cartLines, changeQuantity, itemKey } from "./cart.ts";

const burger: MenuProduct = {
  id: "0193a000-0000-7000-8000-000000000001",
  categoryId: "0193a000-0000-7000-8000-0000000000c1",
  name: "Cheese burger",
  price: 40_000,
  isAvailable: true,
  sortOrder: 0,
  imageUrl: null,
  options: [
    {
      id: "0193a000-0000-7000-8000-0000000000a1",
      name: "Taille",
      minChoices: 1,
      maxChoices: 1,
      choices: [
        { id: "0193a000-0000-7000-8000-0000000000b1", name: "Normal", priceDelta: 0 },
        { id: "0193a000-0000-7000-8000-0000000000b2", name: "Grand", priceDelta: 5_000 },
      ],
    },
  ],
};
const normal = "0193a000-0000-7000-8000-0000000000b1";
const big = "0193a000-0000-7000-8000-0000000000b2";

describe("panier", () => {
  it("regroupe le même produit avec les mêmes choix, sépare les choix différents", () => {
    let items = addItem([], burger, [normal]);
    items = addItem(items, burger, [normal]);
    items = addItem(items, burger, [big]);
    expect(items.map((item) => item.quantity)).toEqual([2, 1]);
    expect(itemKey(burger.id, ["b", "a"])).toBe(itemKey(burger.id, ["a", "b"]));
  });

  it("calcule les lignes avec les règles du domaine (supplément compris)", () => {
    const items = addItem(addItem([], burger, [normal]), burger, [big]);
    expect(cartLines(items).map((line) => line.lineTotal)).toEqual([40_000, 45_000]);
    expect(cartInputs(items)[1]).toEqual({ productId: burger.id, quantity: 1, choiceIds: [big] });
  });

  it("retire l'article quand sa quantité tombe à zéro", () => {
    const items = addItem([], burger, [normal]);
    const key = items[0]?.key ?? "";
    expect(changeQuantity(items, key, 2)[0]?.quantity).toBe(3);
    expect(changeQuantity(items, key, -1)).toEqual([]);
  });
});
