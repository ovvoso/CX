import type { OrderStatus, PaymentMethod } from "@cx/contracts";
import { schema, type TenantTransaction } from "@cx/db";
import { type AnyColumn, and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

const { orders, orderLines, payments, cashSessions, devices, staffMembers } = schema;

/** Somme SQL d'une colonne d'argent, rendue en `number` (0 quand il n'y a rien). */
const total = (column: AnyColumn) =>
  sql<number>`coalesce(sum(${column}), 0)::bigint`.mapWith(Number);

/** Nombre et montants des commandes du jour, par statut. Lecture limitée au restaurant (RLS). */
export function ordersByStatus(tx: TenantTransaction, date: string) {
  return tx
    .select({
      status: orders.status,
      count: sql<number>`count(*)::int`.mapWith(Number),
      total: total(orders.total),
      discount: total(orders.discount),
    })
    .from(orders)
    .where(eq(orders.businessDate, date))
    .groupBy(orders.status) as Promise<
    { status: OrderStatus; count: number; total: number; discount: number }[]
  >;
}

/** Argent encaissé pour les commandes du jour, par moyen de paiement (remboursements compris). */
export function paymentsByMethod(tx: TenantTransaction, date: string) {
  return tx
    .select({ method: payments.method, amount: total(payments.amount) })
    .from(payments)
    .innerJoin(orders, eq(orders.id, payments.orderId))
    .where(eq(orders.businessDate, date))
    .groupBy(payments.method) as Promise<{ method: PaymentMethod; amount: number }[]>;
}

/**
 * Quantités et montants par produit, ventes payées seulement. Le nom affiché est celui de la
 * vente la plus récente (un produit renommé dans la journée reste une seule ligne).
 */
export function salesByProduct(tx: TenantTransaction, date: string) {
  const revenue = total(orderLines.lineTotal);
  return tx
    .select({
      productId: orderLines.productId,
      productName: sql<string>`(array_agg(${orderLines.productName} order by ${orders.createdAt} desc))[1]`,
      quantity: sql<number>`sum(${orderLines.quantity})::int`.mapWith(Number),
      revenue,
    })
    .from(orderLines)
    .innerJoin(orders, eq(orders.id, orderLines.orderId))
    .where(and(eq(orders.businessDate, date), eq(orders.status, "paid")))
    .groupBy(orderLines.productId)
    .orderBy(desc(revenue), asc(orderLines.productId));
}

const opener = alias(staffMembers, "opener");
const closer = alias(staffMembers, "closer");

/** Sessions de caisse ouvertes ce jour-là (fuseau du restaurant) ou portant des ventes du jour. */
export function sessionsOfDay(tx: TenantTransaction, date: string, timezone: string) {
  const withOrders = tx
    .selectDistinct({ id: orders.cashSessionId })
    .from(orders)
    .where(eq(orders.businessDate, date));
  return tx
    .select({
      id: cashSessions.id,
      deviceName: devices.name,
      openedBy: opener.fullName,
      openedAt: cashSessions.openedAt,
      openingFloat: cashSessions.openingFloat,
      closedBy: closer.fullName,
      closedAt: cashSessions.closedAt,
      expectedCash: cashSessions.expectedCash,
      countedCash: cashSessions.countedCash,
      variance: cashSessions.variance,
      varianceReason: cashSessions.varianceReason,
    })
    .from(cashSessions)
    .innerJoin(devices, eq(devices.id, cashSessions.deviceId))
    .innerJoin(opener, eq(opener.id, cashSessions.openedBy))
    .leftJoin(closer, eq(closer.id, cashSessions.closedBy))
    .where(
      sql`${inArray(cashSessions.id, withOrders)} or (${cashSessions.openedAt} at time zone ${timezone})::date = ${date}::date`,
    )
    .orderBy(asc(cashSessions.openedAt));
}
