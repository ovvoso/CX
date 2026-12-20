import type {
  DeviceStaffMember,
  Menu,
  MenuProduct,
  ProductOption,
  ReceiptHeader,
} from "@cx/contracts";
import type { DeviceIdentity } from "../session.ts";

/*
 * Données fictives du mode démo : un restaurant, une caisse, deux employés et un petit menu.
 * Rien de tout cela n'existe sur le serveur.
 */

/** Jeton du mode démo. Il n'a pas la forme d'un vrai jeton : le coffre et l'API le refusent. */
export const DEMO_TOKEN = "demo";

const id = (n: number) => `0190a000-0000-7000-8000-${String(n).padStart(12, "0")}`;

export const DEMO_DEVICE: DeviceIdentity = {
  id: id(1),
  restaurantId: id(2),
  code: 1,
  name: "Caisse de démonstration",
};

/** Restaurant fictif, imprimé en tête des tickets de démo. */
export const DEMO_RESTAURANT: ReceiptHeader = {
  name: "Restaurant de démonstration",
  address: "Kaloum, Conakry",
  phone: null,
  receiptFooter: "Ticket de démonstration, sans valeur",
};

/** PIN en clair, affichés dans le bandeau de démo pour que l'on puisse se connecter. */
export const DEMO_PINS = [
  { name: "Mamadou Bah", pin: "2580" },
  { name: "Kadiatou Sylla", pin: "1379" },
] as const;

/** PIN hachés comme le fait l'API (Argon2id, 19 Mio, 2 itérations) : la vérification est la vraie. */
export const DEMO_STAFF: DeviceStaffMember[] = [
  {
    id: id(10),
    fullName: "Mamadou Bah",
    role: "cashier",
    isActive: true,
    pinHash:
      "$argon2id$v=19$m=19456,t=2,p=1$xwLqhge3HZmL5e4JUo1idA$oQQLznu/dfW17sW4yL3X5YhyO5+CX7Q6iXmzEJbLk3w",
  },
  {
    id: id(11),
    fullName: "Kadiatou Sylla",
    role: "manager",
    isActive: true,
    pinHash:
      "$argon2id$v=19$m=19456,t=2,p=1$pmvAdJhmIcBdQDKcyIM6+w$j0LPbSUj5piFOmfICSG/1LfhTFiMW7pKoidszksGr7Y",
  },
];

const BURGERS = id(100);
const SIDES = id(101);
const DRINKS = id(102);
const DESSERTS = id(103);

const size: ProductOption = {
  id: id(200),
  name: "Taille",
  minChoices: 1,
  maxChoices: 1,
  choices: [
    { id: id(201), name: "Normal", priceDelta: 0 },
    { id: id(202), name: "Grand", priceDelta: 10_000 },
  ],
};

const extras: ProductOption = {
  id: id(210),
  name: "Suppléments",
  minChoices: 0,
  maxChoices: 2,
  choices: [
    { id: id(211), name: "Fromage", priceDelta: 5_000 },
    { id: id(212), name: "Œuf", priceDelta: 3_000 },
    { id: id(213), name: "Sans oignons", priceDelta: 0 },
  ],
};

let next = 300;
function product(
  categoryId: string,
  name: string,
  price: number,
  options: ProductOption[] = [],
): MenuProduct {
  const n = next++;
  return {
    id: id(n),
    categoryId,
    name,
    price,
    isAvailable: true,
    options,
    sortOrder: n,
    imageUrl: null,
  };
}

export const DEMO_MENU: Menu = {
  categories: [
    { id: BURGERS, name: "Burgers", color: "#C2410C", sortOrder: 0, isActive: true },
    { id: SIDES, name: "Accompagnements", color: "#CA8A04", sortOrder: 1, isActive: true },
    { id: DRINKS, name: "Boissons", color: "#0E7490", sortOrder: 2, isActive: true },
    { id: DESSERTS, name: "Desserts", color: "#BE185D", sortOrder: 3, isActive: true },
  ],
  products: [
    product(BURGERS, "Burger classique", 35_000, [size, extras]),
    product(BURGERS, "Burger poulet", 40_000, [size, extras]),
    product(BURGERS, "Chawarma", 30_000, [extras]),
    product(SIDES, "Frites", 15_000, [size]),
    product(SIDES, "Alloco", 15_000),
    product(DRINKS, "Jus de bissap", 10_000),
    product(DRINKS, "Jus de gingembre", 10_000),
    product(DRINKS, "Coca-Cola", 8_000),
    product(DRINKS, "Eau minérale", 5_000),
    product(DESSERTS, "Glace vanille", 12_000),
    product(DESSERTS, "Salade de fruits", 15_000),
  ],
};
