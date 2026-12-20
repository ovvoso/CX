import { z } from "zod";
import { idSchema } from "./ids.ts";
import { menuSchema } from "./menu.ts";
import { discountSchema, orderLineSchema, orderTotalsSchema, orderTypeSchema } from "./order.ts";
import {
  addPaymentInputSchema,
  cancelOrderInputSchema,
  closeCashSessionInputSchema,
  openCashSessionInputSchema,
} from "./pos.ts";
import { receiptHeaderSchema } from "./restaurant.ts";
import { deviceStaffMemberSchema } from "./staff.ts";

/*
 * Synchronisation hors ligne (docs/07, ADR 0006). La caisse écrit chaque action dans sa base
 * locale et dans sa file (`outbox`), puis envoie les mutations dans l'ordre à `POST /sync/push`.
 * Chaque mutation a son propre identifiant : le serveur ne l'applique qu'une fois.
 */

/** Numéro de ticket attribué par la caisse : code de la caisse puis rang du jour (« 01-0042 »). */
export const receiptNumberSchema = z.string().regex(/^\d{2}-\d{4,6}$/, "Numéro de ticket invalide");

/**
 * Commande vendue par la caisse, éventuellement hors ligne. Les lignes portent les prix affichés
 * au moment de la vente : la caisse fait foi pour ses ventes (docs/07). Le serveur vérifie
 * seulement que les calculs sont justes, et trace un écart avec le menu actuel.
 */
export const syncedOrderSchema = z.strictObject({
  id: idSchema,
  staffMemberId: idSchema,
  type: orderTypeSchema,
  number: receiptNumberSchema,
  businessDate: z.iso.date(),
  lines: z.array(orderLineSchema).min(1).max(100),
  discount: discountSchema.nullable(),
  /** Manager qui a validé la remise. */
  approvedBy: idSchema.nullable(),
  totals: orderTotalsSchema,
});

const base = {
  id: idSchema,
  /** Heure de l'action sur la caisse (son horloge). */
  occurredAt: z.iso.datetime(),
};

export const syncMutationSchema = z.discriminatedUnion("type", [
  z.strictObject({
    ...base,
    type: z.literal("cash_session.opened"),
    payload: openCashSessionInputSchema,
  }),
  z.strictObject({ ...base, type: z.literal("order.created"), payload: syncedOrderSchema }),
  z.strictObject({
    ...base,
    type: z.literal("payment.recorded"),
    payload: z.strictObject({ ...addPaymentInputSchema.shape, orderId: idSchema }),
  }),
  z.strictObject({
    ...base,
    type: z.literal("order.cancelled"),
    payload: z.strictObject({ ...cancelOrderInputSchema.shape, orderId: idSchema }),
  }),
  z.strictObject({
    ...base,
    type: z.literal("cash_session.closed"),
    payload: z.strictObject({ ...closeCashSessionInputSchema.shape, sessionId: idSchema }),
  }),
]);

export const SYNC_BATCH_MAX = 100;

export const syncPushInputSchema = z.strictObject({
  mutations: z.array(syncMutationSchema).min(1).max(SYNC_BATCH_MAX),
});

/**
 * Sort d'une mutation : `accepted` (appliquée), `already_processed` (déjà reçue, rien refait),
 * `rejected` (refusée pour de bon, avec un code : la caisse la met de côté et prévient).
 */
export const syncMutationStatusSchema = z.enum(["accepted", "already_processed", "rejected"]);

export const syncResultSchema = z.object({
  id: idSchema,
  status: syncMutationStatusSchema,
  code: z.string().nullable(),
  message: z.string().nullable(),
});

export const syncPushResultSchema = z.object({ results: z.array(syncResultSchema) });

/**
 * Ce que la caisse reçoit du serveur. `menu`, `staff` et `restaurant` (en-tête des tickets)
 * valent `null` quand rien n'a changé
 * depuis le curseur envoyé. Le compteur de tickets du jour sert à reprendre la numérotation
 * après une réinstallation.
 */
export const syncPullResultSchema = z.object({
  cursor: z.string(),
  timezone: z.string(),
  deviceCode: z.number().int(),
  receiptCounter: z.object({ businessDate: z.iso.date(), lastNumber: z.number().int() }),
  menu: menuSchema.nullable(),
  staff: z.array(deviceStaffMemberSchema).nullable(),
  restaurant: receiptHeaderSchema.nullable(),
});

export type SyncedOrder = z.infer<typeof syncedOrderSchema>;
export type SyncMutation = z.infer<typeof syncMutationSchema>;
export type SyncMutationType = SyncMutation["type"];
export type SyncPushInput = z.infer<typeof syncPushInputSchema>;
export type SyncMutationStatus = z.infer<typeof syncMutationStatusSchema>;
export type SyncResult = z.infer<typeof syncResultSchema>;
export type SyncPushResult = z.infer<typeof syncPushResultSchema>;
export type SyncPullResult = z.infer<typeof syncPullResultSchema>;
