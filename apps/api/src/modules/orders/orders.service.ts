import type { CancelOrderInput, CreateOrderInput, OrderView } from "@cx/contracts";
import { type Database, type TenantTransaction, withRestaurant } from "@cx/db";
import { buildOrderLine, computeOrderTotals, remainingToPay } from "@cx/domain";
import { ApiError, notFound } from "../../lib/errors.ts";
import { auditPos, type DeviceActor } from "../../lib/pos-actor.ts";
import { requireOpenSession } from "../cash-sessions/cash-sessions.service.ts";
import { loadProducts } from "../menu/menu.repository.ts";
import {
  listOrderPayments,
  toPayment,
  toRecordedPayment,
} from "../payments/payments.repository.ts";
import { assertActiveStaff, assertApprover } from "../staff/staff.service.ts";
import {
  findOrderForUpdate,
  insertOrder,
  loadLines,
  markCancelled,
  nextReceiptNumber,
  type OrderRow,
  restaurantTimezone,
} from "./orders.repository.ts";

/** Date du jour dans le fuseau du restaurant (AAAA-MM-JJ), pour la journée comptable. */
export function businessDateOf(at: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

/** Numéro lisible : code de la caisse puis rang du jour, ex. « 01-0042 ». */
export function formatReceiptNumber(deviceCode: number, rank: number): string {
  return `${String(deviceCode).padStart(2, "0")}-${String(rank).padStart(4, "0")}`;
}

export async function orderView(tx: TenantTransaction, row: OrderRow): Promise<OrderView> {
  const payments = await listOrderPayments(tx, row.id);
  return {
    id: row.id,
    number: row.number,
    businessDate: row.businessDate,
    type: row.type,
    status: row.status,
    staffMemberId: row.staffMemberId,
    subtotal: row.subtotal,
    discount: row.discount,
    total: row.total,
    remaining: row.status === "open" ? remainingToPay(row.total, payments.map(toPayment)) : 0,
    lines: await loadLines(tx, row.id),
    payments: payments.map(toRecordedPayment),
    cancelReason: row.cancelReason,
    createdAt: row.createdAt.toISOString(),
    paidAt: row.paidAt?.toISOString() ?? null,
    cancelledAt: row.cancelledAt?.toISOString() ?? null,
  };
}

/** Commande de cette caisse ; une autre caisse du restaurant ne la voit pas par cette route. */
export async function requireDeviceOrder(
  tx: TenantTransaction,
  device: DeviceActor,
  id: string,
): Promise<OrderRow> {
  const row = await findOrderForUpdate(tx, id);
  if (row === undefined || row.deviceId !== device.deviceId) {
    throw notFound("Commande");
  }
  return row;
}

/**
 * Crée une commande. Les prix viennent du menu en base, jamais de la caisse : le serveur
 * reconstruit chaque ligne et les totaux avec `@cx/domain`, puis refuse la commande si le total
 * affiché par la caisse diffère (`TOTALS_MISMATCH`). Une remise exige la validation d'un manager.
 */
export function createOrder(
  db: Database,
  device: DeviceActor,
  input: CreateOrderInput,
): Promise<OrderView> {
  return withRestaurant(db, device.restaurantId, async (tx) => {
    const existing = await findOrderForUpdate(tx, input.id);
    if (existing !== undefined) {
      if (existing.deviceId !== device.deviceId) {
        throw new ApiError(409, "ID_CONFLICT", "Identifiant déjà utilisé");
      }
      return orderView(tx, existing);
    }
    await assertActiveStaff(tx, input.staffMemberId);
    if (input.discount !== null) {
      await assertApprover(tx, input.approvedBy);
    }
    const session = await requireOpenSession(tx, device.deviceId);

    const products = await loadProducts(tx, {
      productIds: [...new Set(input.items.map((i) => i.productId))],
    });
    const byId = new Map(products.map((p) => [p.id, p]));
    const lines = input.items.map((item) => {
      const product = byId.get(item.productId);
      if (product === undefined) {
        throw new ApiError(422, "UNKNOWN_PRODUCT", "Produit inconnu ou retiré du menu");
      }
      return buildOrderLine(product, item.quantity, item.choiceIds);
    });
    const totals = computeOrderTotals(lines, input.discount);
    if (totals.total !== input.expectedTotal) {
      throw new ApiError(
        409,
        "TOTALS_MISMATCH",
        "Le total ne correspond pas au menu actuel : resynchronisez",
        {
          expectedTotal: totals.total,
        },
      );
    }

    const now = new Date();
    const businessDate = businessDateOf(now, await restaurantTimezone(tx, device.restaurantId));
    const rank = await nextReceiptNumber(tx, device.restaurantId, device.deviceId, businessDate);
    await insertOrder(
      tx,
      {
        id: input.id,
        restaurantId: device.restaurantId,
        cashSessionId: session.id,
        deviceId: device.deviceId,
        staffMemberId: input.staffMemberId,
        businessDate,
        number: formatReceiptNumber(device.deviceCode, rank),
        type: input.type,
        ...totals,
      },
      lines,
    );
    await auditPos(tx, device, input.staffMemberId, "order.created", "orders", input.id, {
      after: totals,
    });
    if (input.discount !== null) {
      await auditPos(
        tx,
        device,
        input.staffMemberId,
        "order.discount_applied",
        "orders",
        input.id,
        {
          after: {
            discount: input.discount,
            amount: totals.discount,
            approvedBy: input.approvedBy,
          },
        },
      );
    }
    return orderView(tx, await requireDeviceOrder(tx, device, input.id));
  });
}

export function getOrder(db: Database, device: DeviceActor, id: string): Promise<OrderView> {
  return withRestaurant(db, device.restaurantId, async (tx) =>
    orderView(tx, await requireDeviceOrder(tx, device, id)),
  );
}

/**
 * Annule une commande encore ouverte et sans paiement. Une commande payée ne s'annule pas :
 * on la rembourse (validation manager).
 */
export function cancelOrder(
  db: Database,
  device: DeviceActor,
  id: string,
  input: CancelOrderInput,
): Promise<OrderView> {
  return withRestaurant(db, device.restaurantId, async (tx) => {
    const order = await requireDeviceOrder(tx, device, id);
    if (order.status === "cancelled") {
      return orderView(tx, order);
    }
    if (order.status !== "open") {
      throw new ApiError(
        409,
        "ORDER_SETTLED",
        "Une commande payée se rembourse, elle ne s'annule pas",
      );
    }
    if ((await listOrderPayments(tx, id)).length > 0) {
      throw new ApiError(409, "ORDER_HAS_PAYMENTS", "Cette commande a déjà reçu un paiement");
    }
    await assertActiveStaff(tx, input.staffMemberId);
    await markCancelled(tx, id, input.reason, new Date());
    await auditPos(tx, device, input.staffMemberId, "order.cancelled", "orders", id, {
      before: { total: order.total },
      after: { reason: input.reason },
    });
    return orderView(tx, await requireDeviceOrder(tx, device, id));
  });
}
