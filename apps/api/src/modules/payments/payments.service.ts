import type { AddPaymentInput, OrderView, RefundInput } from "@cx/contracts";
import { type Database, withRestaurant } from "@cx/db";
import { createRefund, isSettled, recordPayment } from "@cx/domain";
import { ApiError } from "../../lib/errors.ts";
import { auditPos, type DeviceActor } from "../../lib/pos-actor.ts";
import { requireOpenSession } from "../cash-sessions/cash-sessions.service.ts";
import { markPaid } from "../orders/orders.repository.ts";
import { orderView, requireDeviceOrder } from "../orders/orders.service.ts";
import { assertActiveStaff, assertApprover } from "../staff/staff.service.ts";
import { findPayment, insertPayment, listOrderPayments, toPayment } from "./payments.repository.ts";

/**
 * Encaisse un paiement (espèces, Orange Money, MTN MoMo). Le montant imputé et la monnaie
 * rendue sont calculés par `@cx/domain` ; la commande passe à « payée » dès qu'elle est soldée.
 * La commande est verrouillée pendant l'opération : deux encaissements simultanés ne peuvent
 * pas dépasser le total.
 */
export function addPayment(
  db: Database,
  device: DeviceActor,
  orderId: string,
  input: AddPaymentInput,
): Promise<OrderView> {
  return withRestaurant(db, device.restaurantId, async (tx) => {
    const order = await requireDeviceOrder(tx, device, orderId);
    const replayed = await findPayment(tx, input.id);
    if (replayed !== undefined) {
      if (replayed.orderId !== orderId) {
        throw new ApiError(409, "ID_CONFLICT", "Identifiant déjà utilisé");
      }
      return orderView(tx, order);
    }
    if (order.status !== "open") {
      throw new ApiError(409, "ORDER_SETTLED", "Cette commande n'attend plus de paiement");
    }
    await assertActiveStaff(tx, input.staffMemberId);
    const session = await requireOpenSession(tx, device.deviceId);
    const previous = (await listOrderPayments(tx, orderId)).map(toPayment);
    const payment = recordPayment(order.total, previous, input.payment);
    await insertPayment(tx, {
      id: input.id,
      restaurantId: device.restaurantId,
      orderId,
      cashSessionId: session.id,
      staffMemberId: input.staffMemberId,
      ...payment,
    });
    await auditPos(tx, device, input.staffMemberId, "payment.recorded", "payments", input.id, {
      after: { orderId, method: payment.method, amount: payment.amount },
    });
    if (isSettled(order.total, [...previous, payment])) {
      await markPaid(tx, orderId, new Date());
    }
    return orderView(tx, await requireDeviceOrder(tx, device, orderId));
  });
}

/**
 * Rembourse tout ou partie d'une commande payée : paiement négatif, validé par un manager,
 * imputé à la session de caisse ouverte (l'argent sort aujourd'hui).
 */
export function refundOrder(
  db: Database,
  device: DeviceActor,
  orderId: string,
  input: RefundInput,
): Promise<OrderView> {
  return withRestaurant(db, device.restaurantId, async (tx) => {
    const order = await requireDeviceOrder(tx, device, orderId);
    const replayed = await findPayment(tx, input.id);
    if (replayed !== undefined) {
      if (replayed.orderId !== orderId) {
        throw new ApiError(409, "ID_CONFLICT", "Identifiant déjà utilisé");
      }
      return orderView(tx, order);
    }
    if (order.status !== "paid") {
      throw new ApiError(409, "ORDER_NOT_PAID", "Seule une commande payée peut être remboursée");
    }
    await assertActiveStaff(tx, input.staffMemberId);
    await assertApprover(tx, input.approvedBy);
    const session = await requireOpenSession(tx, device.deviceId);
    const previous = (await listOrderPayments(tx, orderId)).map(toPayment);
    const refund = createRefund(previous, input.method, input.amount, input.reason);
    await insertPayment(tx, {
      id: input.id,
      restaurantId: device.restaurantId,
      orderId,
      cashSessionId: session.id,
      staffMemberId: input.staffMemberId,
      ...refund,
    });
    await auditPos(tx, device, input.staffMemberId, "order.refunded", "payments", input.id, {
      after: {
        orderId,
        method: refund.method,
        amount: refund.amount,
        reason: input.reason,
        approvedBy: input.approvedBy,
      },
    });
    return orderView(tx, order);
  });
}
