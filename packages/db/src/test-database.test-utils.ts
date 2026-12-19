import { sql } from "drizzle-orm";
import { createDatabase, type Database } from "./client.ts";
import { schema } from "./index.ts";
import { runMigrations } from "./migrate.ts";
import { withRestaurant } from "./tenant.ts";

/** Base de test : DATABASE_URL doit pointer vers une base jetable (elle est vidée). */
export async function freshDatabase(): Promise<{ db: Database; close: () => Promise<void> }> {
  const url = process.env.DATABASE_URL;
  if (url === undefined || url === "") {
    throw new Error("DATABASE_URL est requis pour les tests d'intégration de @cx/db");
  }
  const connection = createDatabase(url);
  await connection.db.execute(sql`drop schema if exists drizzle cascade`);
  await connection.db.execute(sql`drop schema if exists public cascade`);
  await connection.db.execute(sql`create schema public`);
  await runMigrations(connection.db);
  return connection;
}

let counter = 0;
/** UUID de test déterministe et lisible. */
export function uid(): string {
  counter += 1;
  return `00000000-0000-7000-8000-${counter.toString(16).padStart(12, "0")}`;
}

export interface Tenant {
  readonly restaurantId: string;
  readonly deviceId: string;
  readonly staffId: string;
  readonly categoryId: string;
  readonly productId: string;
  readonly sessionId: string;
}

/** Crée un restaurant complet minimal : caisse, caissier, catégorie, produit, session ouverte. */
export async function seedTenant(db: Database, name: string): Promise<Tenant> {
  const t: Tenant = {
    restaurantId: uid(),
    deviceId: uid(),
    staffId: uid(),
    categoryId: uid(),
    productId: uid(),
    sessionId: uid(),
  };
  await withRestaurant(db, t.restaurantId, async (tx) => {
    await tx
      .insert(schema.restaurants)
      .values({ id: t.restaurantId, restaurantId: t.restaurantId, name });
    await tx.insert(schema.devices).values({
      id: t.deviceId,
      restaurantId: t.restaurantId,
      name: "Caisse 1",
      platform: "windows",
      code: 1,
      tokenHash: "hash",
    });
    await tx.insert(schema.staffMembers).values({
      id: t.staffId,
      restaurantId: t.restaurantId,
      fullName: "Aminata",
      role: "cashier",
      pinHash: "hash",
    });
    await tx
      .insert(schema.categories)
      .values({ id: t.categoryId, restaurantId: t.restaurantId, name: "Burgers" });
    await tx.insert(schema.products).values({
      id: t.productId,
      restaurantId: t.restaurantId,
      categoryId: t.categoryId,
      name: "Cheese burger",
      price: 40_000,
    });
    await tx.insert(schema.cashSessions).values({
      id: t.sessionId,
      restaurantId: t.restaurantId,
      deviceId: t.deviceId,
      openedBy: t.staffId,
      openingFloat: 50_000,
      openedAt: new Date(),
    });
  });
  return t;
}

/** Crée une commande ouverte d'une ligne (2 × 40 000). */
export async function seedOrder(db: Database, t: Tenant, number: string): Promise<string> {
  const orderId = uid();
  await withRestaurant(db, t.restaurantId, async (tx) => {
    await tx.insert(schema.orders).values({
      id: orderId,
      restaurantId: t.restaurantId,
      cashSessionId: t.sessionId,
      deviceId: t.deviceId,
      staffMemberId: t.staffId,
      businessDate: "2026-12-19",
      number,
      type: "takeaway",
      subtotal: 80_000,
      total: 80_000,
    });
    await tx.insert(schema.orderLines).values({
      id: uid(),
      restaurantId: t.restaurantId,
      orderId,
      productId: t.productId,
      productName: "Cheese burger",
      basePrice: 40_000,
      unitPrice: 40_000,
      quantity: 2,
      lineTotal: 80_000,
      position: 1,
    });
  });
  return orderId;
}
