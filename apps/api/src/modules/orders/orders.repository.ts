import type { OrderLine, ReceiptHeader } from "@cx/contracts";
import { schema, type TenantTransaction } from "@cx/db";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { newId } from "../../lib/ids.ts";

export type OrderRow = typeof schema.orders.$inferSelect;

const { orders, orderLines, orderLineChoices, receiptCounters, restaurants } = schema;

/** Commande, verrouillée jusqu'à la fin de la transaction (deux encaissements simultanés). */
export async function findOrderForUpdate(
  tx: TenantTransaction,
  id: string,
): Promise<OrderRow | undefined> {
  const [row] = await tx.select().from(orders).where(eq(orders.id, id)).for("update");
  return row;
}

/** Fuseau et coordonnées du restaurant (en-tête des tickets). */
export async function restaurantProfile(
  tx: TenantTransaction,
  restaurantId: string,
): Promise<{ timezone: string; header: ReceiptHeader }> {
  const [row] = await tx
    .select({
      timezone: restaurants.timezone,
      name: restaurants.name,
      address: restaurants.address,
      phone: restaurants.phone,
      receiptFooter: restaurants.receiptFooter,
    })
    .from(restaurants)
    .where(eq(restaurants.id, restaurantId));
  if (row === undefined) {
    throw new Error(`Restaurant introuvable : ${restaurantId}`);
  }
  const { timezone, ...header } = row;
  return { timezone, header };
}

export async function restaurantTimezone(
  tx: TenantTransaction,
  restaurantId: string,
): Promise<string> {
  const [row] = await tx
    .select({ timezone: restaurants.timezone })
    .from(restaurants)
    .where(eq(restaurants.id, restaurantId));
  return row?.timezone ?? "Africa/Conakry";
}

/** Prochain numéro de ticket de la caisse pour la journée (compteur atomique). */
export async function nextReceiptNumber(
  tx: TenantTransaction,
  restaurantId: string,
  deviceId: string,
  businessDate: string,
): Promise<number> {
  const [row] = await tx
    .insert(receiptCounters)
    .values({ id: newId(), restaurantId, deviceId, businessDate, lastNumber: 1 })
    .onConflictDoUpdate({
      target: [
        receiptCounters.restaurantId,
        receiptCounters.deviceId,
        receiptCounters.businessDate,
      ],
      set: { lastNumber: sql`${receiptCounters.lastNumber} + 1`, updatedAt: new Date() },
    })
    .returning({ lastNumber: receiptCounters.lastNumber });
  return row?.lastNumber ?? 1;
}

export async function insertOrder(
  tx: TenantTransaction,
  order: typeof orders.$inferInsert,
  lines: readonly OrderLine[],
): Promise<void> {
  await tx.insert(orders).values(order);
  for (const [position, line] of lines.entries()) {
    const lineId = newId();
    await tx.insert(orderLines).values({
      id: lineId,
      restaurantId: order.restaurantId,
      orderId: order.id,
      productId: line.productId,
      productName: line.productName,
      basePrice: line.basePrice,
      unitPrice: line.unitPrice,
      quantity: line.quantity,
      lineTotal: line.lineTotal,
      position: position + 1,
    });
    if (line.choices.length > 0) {
      await tx.insert(orderLineChoices).values(
        line.choices.map((choice) => ({
          id: newId(),
          restaurantId: order.restaurantId,
          orderLineId: lineId,
          choiceId: choice.choiceId,
          name: choice.name,
          priceDelta: choice.priceDelta,
        })),
      );
    }
  }
}

export async function loadLines(tx: TenantTransaction, orderId: string): Promise<OrderLine[]> {
  const lines = await tx
    .select()
    .from(orderLines)
    .where(eq(orderLines.orderId, orderId))
    .orderBy(asc(orderLines.position));
  const choices =
    lines.length === 0
      ? []
      : await tx
          .select()
          .from(orderLineChoices)
          .where(
            inArray(
              orderLineChoices.orderLineId,
              lines.map((l) => l.id),
            ),
          );
  return lines.map((line) => ({
    productId: line.productId,
    productName: line.productName,
    basePrice: line.basePrice,
    unitPrice: line.unitPrice,
    quantity: line.quantity,
    lineTotal: line.lineTotal,
    choices: choices
      .filter((choice) => choice.orderLineId === line.id)
      .map((choice) => ({
        choiceId: choice.choiceId,
        name: choice.name,
        priceDelta: choice.priceDelta,
      })),
  }));
}

export async function markPaid(tx: TenantTransaction, id: string, at: Date): Promise<void> {
  await tx
    .update(orders)
    .set({ status: "paid", paidAt: at, updatedAt: at, version: sql`${orders.version} + 1` })
    .where(eq(orders.id, id));
}

export async function markCancelled(
  tx: TenantTransaction,
  id: string,
  reason: string,
  at: Date,
): Promise<void> {
  await tx
    .update(orders)
    .set({
      status: "cancelled",
      cancelReason: reason,
      cancelledAt: at,
      updatedAt: at,
      version: sql`${orders.version} + 1`,
    })
    .where(eq(orders.id, id));
}

/** Commande portant déjà ce numéro ce jour-là (numéros uniques par restaurant et par jour). */
export async function findOrderByNumber(
  tx: TenantTransaction,
  businessDate: string,
  number: string,
): Promise<OrderRow | undefined> {
  const [row] = await tx
    .select()
    .from(orders)
    .where(and(eq(orders.businessDate, businessDate), eq(orders.number, number)));
  return row;
}

/**
 * Numéro attribué par la caisse (hors ligne) : le compteur du serveur avance au moins jusqu'à
 * lui, pour que la numérotation reprenne au bon endroit après une réinstallation.
 */
export async function raiseReceiptCounter(
  tx: TenantTransaction,
  restaurantId: string,
  deviceId: string,
  businessDate: string,
  rank: number,
): Promise<void> {
  await tx
    .insert(receiptCounters)
    .values({ id: newId(), restaurantId, deviceId, businessDate, lastNumber: rank })
    .onConflictDoUpdate({
      target: [
        receiptCounters.restaurantId,
        receiptCounters.deviceId,
        receiptCounters.businessDate,
      ],
      set: {
        lastNumber: sql`greatest(${receiptCounters.lastNumber}, ${rank})`,
        updatedAt: new Date(),
      },
    });
}

/** Dernier numéro de ticket de la caisse ce jour-là (0 s'il n'y en a pas encore). */
export async function lastReceiptNumber(
  tx: TenantTransaction,
  deviceId: string,
  businessDate: string,
): Promise<number> {
  const [row] = await tx
    .select({ lastNumber: receiptCounters.lastNumber })
    .from(receiptCounters)
    .where(
      and(eq(receiptCounters.deviceId, deviceId), eq(receiptCounters.businessDate, businessDate)),
    );
  return row?.lastNumber ?? 0;
}
