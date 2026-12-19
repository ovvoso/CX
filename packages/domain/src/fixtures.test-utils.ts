import type { Payment, Product } from "@cx/contracts";

/** Identifiants lisibles pour les tests (format UUID valide). */
export const ids = {
  burger: "00000000-0000-7000-8000-000000000001",
  category: "00000000-0000-7000-8000-000000000002",
  size: "00000000-0000-7000-8000-000000000010",
  sizeNormal: "00000000-0000-7000-8000-000000000011",
  sizeLarge: "00000000-0000-7000-8000-000000000012",
  extras: "00000000-0000-7000-8000-000000000020",
  extraCheese: "00000000-0000-7000-8000-000000000021",
  extraEgg: "00000000-0000-7000-8000-000000000022",
  noFries: "00000000-0000-7000-8000-000000000023",
  unknown: "00000000-0000-7000-8000-000000000099",
} as const;

/** Cheese burger à 40 000 GNF : taille obligatoire (1 choix), suppléments facultatifs (0 à 2). */
export function makeBurger(overrides: Partial<Product> = {}): Product {
  return {
    id: ids.burger,
    categoryId: ids.category,
    name: "Cheese burger",
    price: 40_000,
    isAvailable: true,
    options: [
      {
        id: ids.size,
        name: "Taille",
        minChoices: 1,
        maxChoices: 1,
        choices: [
          { id: ids.sizeNormal, name: "Normal", priceDelta: 0 },
          { id: ids.sizeLarge, name: "Grand", priceDelta: 5_000 },
        ],
      },
      {
        id: ids.extras,
        name: "Suppléments",
        minChoices: 0,
        maxChoices: 2,
        choices: [
          { id: ids.extraCheese, name: "Fromage", priceDelta: 3_000 },
          { id: ids.extraEgg, name: "Œuf", priceDelta: 2_000 },
          { id: ids.noFries, name: "Sans frites", priceDelta: -5_000 },
        ],
      },
    ],
    ...overrides,
  };
}

export function cash(amount: number, received = amount): Payment {
  return {
    method: "cash",
    amount,
    amountReceived: received,
    changeGiven: received - amount,
    transactionRef: null,
    reason: null,
  };
}

export function orangeMoney(amount: number): Payment {
  return {
    method: "orange_money",
    amount,
    amountReceived: null,
    changeGiven: null,
    transactionRef: "OM123456",
    reason: null,
  };
}
