import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "./client.ts";
import { schema } from "./index.ts";
import { withRestaurant } from "./tenant.ts";
import {
  freshDatabase,
  seedOrder,
  seedTenant,
  type Tenant,
  uid,
} from "./test-database.test-utils.ts";

let db: Database;
let close: () => Promise<void>;
let a: Tenant;
let b: Tenant;

beforeAll(async () => {
  ({ db, close } = await freshDatabase());
  a = await seedTenant(db, "Restaurant A");
  b = await seedTenant(db, "Restaurant B");
});

afterAll(async () => {
  await close();
});

/** Renvoie le message de l'erreur PostgreSQL d'origine (Drizzle l'enveloppe). */
async function failure(work: () => Promise<unknown>): Promise<string> {
  try {
    await work();
  } catch (error) {
    const cause = (error as { cause?: { message?: string } }).cause;
    return cause?.message ?? (error as Error).message;
  }
  throw new Error("L'opération aurait dû échouer");
}

describe("isolation par restaurant (RLS)", () => {
  it("ne montre que les données du restaurant courant", async () => {
    const products = await withRestaurant(db, a.restaurantId, (tx) =>
      tx.select().from(schema.products),
    );
    expect(products.map((p) => p.restaurantId)).toEqual([a.restaurantId]);

    const restaurants = await withRestaurant(db, b.restaurantId, (tx) =>
      tx.select().from(schema.restaurants),
    );
    expect(restaurants.map((r) => r.name)).toEqual(["Restaurant B"]);
  });

  it("ne montre rien sans restaurant courant", async () => {
    const products = await db.select().from(schema.products);
    expect(products).toEqual([]);
  });

  it("ne garde pas le restaurant après la transaction", async () => {
    await withRestaurant(db, a.restaurantId, (tx) => tx.select().from(schema.products));
    const rows = await db.execute(sql`select cx_current_restaurant() as current`);
    expect(rows[0]?.current ?? null).toBeNull();
  });

  it("refuse d'écrire une ligne pour un autre restaurant", async () => {
    const message = await failure(() =>
      withRestaurant(db, a.restaurantId, (tx) =>
        tx
          .insert(schema.categories)
          .values({ id: uid(), restaurantId: b.restaurantId, name: "Intrus" }),
      ),
    );
    expect(message).toContain("row-level security");
  });

  it("refuse une référence vers la donnée d'un autre restaurant", async () => {
    const message = await failure(() =>
      withRestaurant(db, a.restaurantId, (tx) =>
        tx.insert(schema.products).values({
          id: uid(),
          restaurantId: a.restaurantId,
          categoryId: b.categoryId,
          name: "Burger volé",
          price: 1_000,
        }),
      ),
    );
    expect(message).toContain("foreign key");
  });

  it("ne modifie pas les données d'un autre restaurant", async () => {
    await withRestaurant(db, a.restaurantId, (tx) =>
      tx.update(schema.products).set({ price: 1 }).where(eq(schema.products.id, b.productId)),
    );
    const [product] = await withRestaurant(db, b.restaurantId, (tx) =>
      tx.select().from(schema.products).where(eq(schema.products.id, b.productId)),
    );
    expect(product?.price).toBe(40_000);
  });

  it("refuse un identifiant de restaurant mal formé", async () => {
    await expect(withRestaurant(db, "1' or '1'='1", async () => 1)).rejects.toThrow("invalide");
  });
});

describe("immuabilité des ventes", () => {
  it("fige une commande payée et ses lignes", async () => {
    const orderId = await seedOrder(db, a, "0001");
    await withRestaurant(db, a.restaurantId, async (tx) => {
      await tx.insert(schema.payments).values({
        id: uid(),
        restaurantId: a.restaurantId,
        orderId,
        cashSessionId: a.sessionId,
        staffMemberId: a.staffId,
        method: "cash",
        amount: 80_000,
        amountReceived: 100_000,
        changeGiven: 20_000,
      });
      await tx
        .update(schema.orders)
        .set({ status: "paid", paidAt: new Date() })
        .where(eq(schema.orders.id, orderId));
    });

    const updateOrder = await failure(() =>
      withRestaurant(db, a.restaurantId, (tx) =>
        tx
          .update(schema.orders)
          .set({ total: 1, subtotal: 1 })
          .where(eq(schema.orders.id, orderId)),
      ),
    );
    expect(updateOrder).toContain("ORDER_SETTLED");

    const addLine = await failure(() =>
      withRestaurant(db, a.restaurantId, (tx) =>
        tx.insert(schema.orderLines).values({
          id: uid(),
          restaurantId: a.restaurantId,
          orderId,
          productId: a.productId,
          productName: "Ajout",
          basePrice: 1_000,
          unitPrice: 1_000,
          quantity: 1,
          lineTotal: 1_000,
          position: 2,
        }),
      ),
    );
    expect(addLine).toContain("ORDER_SETTLED");
  });

  it("interdit de modifier ou supprimer un paiement", async () => {
    const orderId = await seedOrder(db, a, "0002");
    const paymentId = uid();
    await withRestaurant(db, a.restaurantId, (tx) =>
      tx.insert(schema.payments).values({
        id: paymentId,
        restaurantId: a.restaurantId,
        orderId,
        cashSessionId: a.sessionId,
        staffMemberId: a.staffId,
        method: "orange_money",
        amount: 80_000,
        transactionRef: "OM123456",
      }),
    );
    const update = await failure(() =>
      withRestaurant(db, a.restaurantId, (tx) =>
        tx.update(schema.payments).set({ amount: 1 }).where(eq(schema.payments.id, paymentId)),
      ),
    );
    expect(update).toContain("IMMUTABLE_RECORD");
    const remove = await failure(() =>
      withRestaurant(db, a.restaurantId, (tx) =>
        tx.delete(schema.payments).where(eq(schema.payments.id, paymentId)),
      ),
    );
    expect(remove).toContain("IMMUTABLE_RECORD");
  });

  it("laisse modifier une commande encore ouverte", async () => {
    const orderId = await seedOrder(db, a, "0003");
    await withRestaurant(db, a.restaurantId, (tx) =>
      tx.update(schema.orders).set({ type: "dine_in" }).where(eq(schema.orders.id, orderId)),
    );
    const [order] = await withRestaurant(db, a.restaurantId, (tx) =>
      tx.select().from(schema.orders).where(eq(schema.orders.id, orderId)),
    );
    expect(order?.type).toBe("dine_in");
  });
});

describe("contraintes de cohérence", () => {
  it("refuse des totaux incohérents", async () => {
    const message = await failure(() =>
      withRestaurant(db, a.restaurantId, (tx) =>
        tx.insert(schema.orders).values({
          id: uid(),
          restaurantId: a.restaurantId,
          cashSessionId: a.sessionId,
          deviceId: a.deviceId,
          staffMemberId: a.staffId,
          businessDate: "2026-12-19",
          number: "0099",
          type: "counter",
          subtotal: 10_000,
          discount: 0,
          total: 9_000,
        }),
      ),
    );
    expect(message).toContain("orders_totals_consistent");
  });

  it("exige une référence pour un paiement mobile money", async () => {
    const orderId = await seedOrder(db, a, "0004");
    const message = await failure(() =>
      withRestaurant(db, a.restaurantId, (tx) =>
        tx.insert(schema.payments).values({
          id: uid(),
          restaurantId: a.restaurantId,
          orderId,
          cashSessionId: a.sessionId,
          staffMemberId: a.staffId,
          method: "mtn_momo",
          amount: 80_000,
        }),
      ),
    );
    expect(message).toContain("payments_mobile_ref");
  });

  it("refuse deux commandes avec le même numéro le même jour", async () => {
    await seedOrder(db, b, "0001");
    const message = await failure(() => seedOrder(db, b, "0001"));
    expect(message).toContain("orders_number_per_day");
  });

  it("refuse un montant négatif sur un produit", async () => {
    const message = await failure(() =>
      withRestaurant(db, a.restaurantId, (tx) =>
        tx.insert(schema.products).values({
          id: uid(),
          restaurantId: a.restaurantId,
          categoryId: a.categoryId,
          name: "Négatif",
          price: -5,
        }),
      ),
    );
    expect(message).toContain("products_price_positive");
  });
});
