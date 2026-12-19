import { z } from "zod";
import { cashMovementSchema, cashSessionCloseInputSchema } from "./cash-session.ts";
import { idSchema } from "./ids.ts";
import { amountSchema, signedAmountSchema } from "./money.ts";
import {
  cartItemInputSchema,
  discountSchema,
  orderLineSchema,
  orderStatusSchema,
  orderTypeSchema,
} from "./order.ts";
import { paymentInputSchema, paymentMethodSchema, paymentSchema } from "./payment.ts";

/*
 * Opérations de la caisse (jeton d'appareil). Chaque envoi porte l'employé qui agit
 * (`staffMemberId`, PIN vérifié par la caisse) et, pour les actions sensibles, le manager qui
 * les valide (`approvedBy`, docs/06). Les identifiants sont créés par la caisse (UUIDv7) : un
 * renvoi du même identifiant ne crée pas de doublon.
 */

const reasonSchema = z.string().trim().min(3).max(200);

export const openCashSessionInputSchema = z.strictObject({
  id: idSchema,
  staffMemberId: idSchema,
  openingFloat: amountSchema,
});

export const cashMovementInputSchema = z.strictObject({
  ...cashMovementSchema.shape,
  id: idSchema,
  staffMemberId: idSchema,
});

export const closeCashSessionInputSchema = z.strictObject({
  ...cashSessionCloseInputSchema.shape,
  staffMemberId: idSchema,
  /** Obligatoire si le comptage ne tombe pas juste. */
  approvedBy: idSchema.nullable(),
});

export const cashSessionSummarySchema = z.object({
  openingFloat: amountSchema,
  cashSales: signedAmountSchema,
  cashIn: amountSchema,
  cashOut: amountSchema,
  expectedCash: signedAmountSchema,
  totalsByMethod: z.record(paymentMethodSchema, signedAmountSchema),
});

export const cashSessionSchema = z.object({
  id: idSchema,
  deviceId: idSchema,
  openedBy: idSchema,
  openedAt: z.iso.datetime(),
  closedBy: idSchema.nullable(),
  closedAt: z.iso.datetime().nullable(),
  countedCash: amountSchema.nullable(),
  variance: signedAmountSchema.nullable(),
  summary: cashSessionSummarySchema,
});

export const createOrderInputSchema = z.strictObject({
  id: idSchema,
  staffMemberId: idSchema,
  type: orderTypeSchema,
  items: z.array(cartItemInputSchema).min(1).max(100),
  discount: discountSchema.nullable().default(null),
  /** Manager qui valide la remise. */
  approvedBy: idSchema.nullable().default(null),
  /** Total affiché par la caisse : refusé s'il ne correspond pas au calcul du serveur. */
  expectedTotal: amountSchema,
});

export const addPaymentInputSchema = z.strictObject({
  id: idSchema,
  staffMemberId: idSchema,
  payment: paymentInputSchema,
});

export const cancelOrderInputSchema = z.strictObject({
  staffMemberId: idSchema,
  reason: reasonSchema,
});

export const refundInputSchema = z.strictObject({
  id: idSchema,
  staffMemberId: idSchema,
  approvedBy: idSchema,
  method: paymentMethodSchema,
  amount: amountSchema.positive(),
  reason: reasonSchema,
});

export const recordedPaymentSchema = paymentSchema.extend({
  id: idSchema,
  createdAt: z.iso.datetime(),
});

/** Commande telle que la caisse l'affiche et l'imprime. */
export const orderSchema = z.object({
  id: idSchema,
  number: z.string(),
  businessDate: z.iso.date(),
  type: orderTypeSchema,
  status: orderStatusSchema,
  staffMemberId: idSchema,
  subtotal: amountSchema,
  discount: amountSchema,
  total: amountSchema,
  remaining: amountSchema,
  lines: z.array(orderLineSchema),
  payments: z.array(recordedPaymentSchema),
  cancelReason: z.string().nullable(),
  createdAt: z.iso.datetime(),
  paidAt: z.iso.datetime().nullable(),
  cancelledAt: z.iso.datetime().nullable(),
});

export type OpenCashSessionInput = z.infer<typeof openCashSessionInputSchema>;
export type CashMovementInput = z.infer<typeof cashMovementInputSchema>;
export type CloseCashSessionInput = z.infer<typeof closeCashSessionInputSchema>;
export type CashSessionView = z.infer<typeof cashSessionSchema>;
export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;
export type AddPaymentInput = z.infer<typeof addPaymentInputSchema>;
export type CancelOrderInput = z.infer<typeof cancelOrderInputSchema>;
export type RefundInput = z.infer<typeof refundInputSchema>;
export type RecordedPayment = z.infer<typeof recordedPaymentSchema>;
export type OrderView = z.infer<typeof orderSchema>;
