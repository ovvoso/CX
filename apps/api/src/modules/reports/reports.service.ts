import type { DailyReport, PaymentMethod } from "@cx/contracts";
import { type Database, withRestaurant } from "@cx/db";
import { businessDateOf } from "@cx/domain";
import { restaurantTimezone } from "../orders/orders.repository.ts";
import {
  ordersByStatus,
  paymentsByMethod,
  salesByProduct,
  sessionsOfDay,
} from "./reports.repository.ts";

/**
 * Rapport d'une journée comptable : chiffres calculés en base, sur les ventes du restaurant
 * seulement (RLS). Les montants sont ceux enregistrés à la vente, jamais recalculés.
 */
export function dailyReport(
  db: Database,
  restaurantId: string,
  requested: string | undefined,
): Promise<DailyReport> {
  return withRestaurant(db, restaurantId, async (tx) => {
    const timezone = await restaurantTimezone(tx, restaurantId);
    const date = requested ?? businessDateOf(new Date(), timezone);
    const [statuses, methods, products, sessions] = await Promise.all([
      ordersByStatus(tx, date),
      paymentsByMethod(tx, date),
      salesByProduct(tx, date),
      sessionsOfDay(tx, date, timezone),
    ]);
    const of = (status: string) => statuses.find((row) => row.status === status);
    const paid = of("paid");
    const count = paid?.count ?? 0;
    const revenue = paid?.total ?? 0;
    const byPaymentMethod: Record<PaymentMethod, number> = {
      cash: 0,
      orange_money: 0,
      mtn_momo: 0,
    };
    for (const row of methods) {
      byPaymentMethod[row.method] = row.amount;
    }
    return {
      date,
      timezone,
      orders: count,
      revenue,
      averageTicket: count === 0 ? 0 : Math.floor(revenue / count),
      discounts: paid?.discount ?? 0,
      cancelledOrders: of("cancelled")?.count ?? 0,
      openOrders: of("open")?.count ?? 0,
      byPaymentMethod,
      byProduct: products,
      cashSessions: sessions.map((row) => ({
        ...row,
        openedAt: row.openedAt.toISOString(),
        closedAt: row.closedAt?.toISOString() ?? null,
      })),
    };
  });
}
