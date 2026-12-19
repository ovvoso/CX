import { schema, withRestaurant } from "@cx/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addMember,
  asDevice,
  asUser,
  seedDevice,
  seedOwner,
  setupTestApp,
  type TestContext,
} from "../../test-app.test-utils.ts";

let ctx: TestContext;
let owner: string;
let manager: string;
let stranger: string;
let restaurantId: string;
let token: string;

interface ProductBody {
  id: string;
  price: number;
  options: { id: string; name: string; choices: { id: string; priceDelta: number }[] }[];
}
interface MenuBody {
  categories: { id: string; name: string; isActive: boolean }[];
  products: ProductBody[];
}

beforeAll(async () => {
  ctx = await setupTestApp();
  ({ cookie: owner, restaurantId } = await seedOwner(ctx, "proprio@exemple.gn"));
  manager = await addMember(ctx, "manager@exemple.gn", restaurantId, "manager");
  ({ cookie: stranger } = await seedOwner(ctx, "autre@exemple.gn", "Ailleurs"));
  token = await seedDevice(ctx, owner, restaurantId);
});

afterAll(async () => {
  await ctx.close();
});

const url = (path: string) => `/v1/restaurants/${restaurantId}/menu${path}`;

async function post<T>(cookie: string, path: string, payload: unknown): Promise<T> {
  const response = await ctx.app.request(url(path), asUser(cookie, "POST", payload));
  expect(response.status).toBe(201);
  return (await response.json()) as T;
}

describe("menu", () => {
  let burgers: string;
  let drinks: string;
  let burger: ProductBody;

  it("un manager crée des catégories et un produit avec ses options", async () => {
    burgers = (
      await post<{ id: string }>(manager, "/categories", { name: "Burgers", color: "#C2410C" })
    ).id;
    drinks = (
      await post<{ id: string }>(manager, "/categories", { name: "Boissons", sortOrder: 2 })
    ).id;
    burger = await post<ProductBody>(manager, "/products", {
      categoryId: burgers,
      name: "Cheese burger",
      price: 40_000,
      options: [
        {
          name: "Taille",
          minChoices: 1,
          maxChoices: 1,
          choices: [
            { name: "Normal", priceDelta: 0 },
            { name: "Grand", priceDelta: 5_000 },
          ],
        },
      ],
    });
    expect(burger.options[0]?.choices.map((c) => c.priceDelta)).toEqual([0, 5_000]);
    await post(manager, "/products", { categoryId: drinks, name: "Bissap", price: 10_000 });
  });

  it("refuse un produit dans une catégorie inconnue (404) ou d'un autre restaurant (403)", async () => {
    const unknown = await ctx.app.request(
      url("/products"),
      asUser(owner, "POST", {
        categoryId: "00000000-0000-7000-8000-00000000abcd",
        name: "X",
        price: 1,
      }),
    );
    expect(unknown.status).toBe(404);
    const foreign = await ctx.app.request(
      url("/categories"),
      asUser(stranger, "POST", { name: "Intrus" }),
    );
    expect(foreign.status).toBe(403);
  });

  it("refuse un prix négatif ou décimal", async () => {
    for (const price of [-1, 10.5]) {
      const response = await ctx.app.request(
        url("/products"),
        asUser(owner, "POST", { categoryId: burgers, name: "X", price }),
      );
      expect(response.status).toBe(400);
    }
  });

  it("change le prix et trace l'ancien et le nouveau", async () => {
    const response = await ctx.app.request(
      url(`/products/${burger.id}`),
      asUser(manager, "PATCH", { price: 45_000 }),
    );
    expect(response.status).toBe(200);
    expect(((await response.json()) as ProductBody).price).toBe(45_000);
    const logs = await withRestaurant(ctx.db, restaurantId, (tx) =>
      tx.select().from(schema.auditLogs),
    );
    const change = logs.find((l) => l.action === "product.price_changed");
    expect(change?.before).toEqual({ price: 40_000 });
    expect(change?.after).toEqual({ price: 45_000 });
  });

  it("remplace les options sans effacer les anciennes (les tickets y font référence)", async () => {
    const response = await ctx.app.request(
      url(`/products/${burger.id}`),
      asUser(owner, "PATCH", {
        options: [
          {
            name: "Sauce",
            minChoices: 0,
            maxChoices: 1,
            choices: [{ name: "Piment", priceDelta: 0 }],
          },
        ],
      }),
    );
    const updated = (await response.json()) as ProductBody;
    expect(updated.options.map((o) => o.name)).toEqual(["Sauce"]);
    const rows = await withRestaurant(ctx.db, restaurantId, (tx) =>
      tx.select().from(schema.productOptions),
    );
    expect(rows).toHaveLength(2);
    expect(rows.filter((r) => r.deletedAt !== null)).toHaveLength(1);
  });

  it("la caisse ne voit que les catégories actives et les produits disponibles", async () => {
    await ctx.app.request(
      url(`/categories/${drinks}`),
      asUser(owner, "PATCH", { isActive: false }),
    );
    const pos = await ctx.app.request("/v1/device/menu", asDevice(token));
    expect(pos.status).toBe(200);
    const menu = (await pos.json()) as MenuBody;
    expect(menu.categories.map((c) => c.name)).toEqual(["Burgers"]);
    expect(menu.products.map((p) => p.id)).toEqual([burger.id]);

    await ctx.app.request(
      url(`/products/${burger.id}`),
      asUser(owner, "PATCH", { isAvailable: false }),
    );
    const empty = (await (
      await ctx.app.request("/v1/device/menu", asDevice(token))
    ).json()) as MenuBody;
    expect(empty.products).toEqual([]);

    const full = (await (await ctx.app.request(url(""), asUser(manager))).json()) as MenuBody;
    expect(full.categories).toHaveLength(2);
    expect(full.products).toHaveLength(2);
  });

  it("refuse de supprimer une catégorie qui contient des produits, puis l'accepte une fois vide", async () => {
    const refused = await ctx.app.request(url(`/categories/${burgers}`), asUser(owner, "DELETE"));
    expect(refused.status).toBe(409);
    expect(((await refused.json()) as { error: { code: string } }).error.code).toBe(
      "CATEGORY_NOT_EMPTY",
    );

    expect(
      (await ctx.app.request(url(`/products/${burger.id}`), asUser(owner, "DELETE"))).status,
    ).toBe(204);
    expect(
      (await ctx.app.request(url(`/categories/${burgers}`), asUser(owner, "DELETE"))).status,
    ).toBe(204);
    expect(
      (await ctx.app.request(url(`/products/${burger.id}`), asUser(owner, "PATCH", { price: 1 })))
        .status,
    ).toBe(404);
  });

  it("refuse le menu de la caisse sans jeton", async () => {
    expect((await ctx.app.request("/v1/device/menu")).status).toBe(401);
  });
});
