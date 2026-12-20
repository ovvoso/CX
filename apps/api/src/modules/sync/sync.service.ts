import { createHash } from "node:crypto";
import type { SyncMutation, SyncPullResult, SyncPushResult, SyncResult } from "@cx/contracts";
import { type Database, withRestaurant } from "@cx/db";
import { businessDateOf, DomainError } from "@cx/domain";
import { ApiError } from "../../lib/errors.ts";
import { logger } from "../../lib/logger.ts";
import type { PhotoStorage } from "../../lib/photo-storage.ts";
import type { DeviceActor } from "../../lib/pos-actor.ts";
import { closeSession, openSession } from "../cash-sessions/cash-sessions.service.ts";
import { getMenu } from "../menu/menu.service.ts";
import { lastReceiptNumber, restaurantProfile } from "../orders/orders.repository.ts";
import { cancelOrder, importOrder } from "../orders/orders.service.ts";
import { addPayment } from "../payments/payments.service.ts";
import { getStaffForDevice } from "../staff/staff.service.ts";
import { findProcessedMutation, recordProcessedMutation } from "./sync.repository.ts";

/** Applique une mutation avec les mêmes règles que les routes en ligne (toutes idempotentes). */
async function apply(db: Database, device: DeviceActor, mutation: SyncMutation): Promise<void> {
  const at = new Date(mutation.occurredAt);
  switch (mutation.type) {
    case "cash_session.opened":
      await openSession(db, device, mutation.payload, at);
      return;
    case "order.created":
      await importOrder(db, device, mutation.payload, at);
      return;
    case "payment.recorded": {
      const { orderId, ...input } = mutation.payload;
      await addPayment(db, device, orderId, input);
      return;
    }
    case "order.cancelled": {
      const { orderId, ...input } = mutation.payload;
      await cancelOrder(db, device, orderId, input);
      return;
    }
    case "cash_session.closed": {
      const { sessionId, ...input } = mutation.payload;
      await closeSession(db, device, sessionId, input, at);
      return;
    }
  }
}

/** Refus définitif : la caisse met la mutation de côté et prévient le manager (docs/07). */
function rejection(error: unknown): { code: string; message: string } | null {
  if (error instanceof ApiError && error.status < 500) {
    return { code: error.code, message: error.message };
  }
  if (error instanceof DomainError) {
    return { code: error.code, message: error.message };
  }
  return null;
}

async function pushOne(
  db: Database,
  device: DeviceActor,
  mutation: SyncMutation,
): Promise<SyncResult> {
  const known = await withRestaurant(db, device.restaurantId, (tx) =>
    findProcessedMutation(tx, mutation.id),
  );
  if (known !== undefined) {
    return known.result === "accepted"
      ? { id: mutation.id, status: "already_processed", code: null, message: null }
      : { id: mutation.id, status: "rejected", code: known.errorCode, message: null };
  }

  let result: SyncResult;
  try {
    await apply(db, device, mutation);
    result = { id: mutation.id, status: "accepted", code: null, message: null };
  } catch (error) {
    const refused = rejection(error);
    if (refused === null) {
      // Panne du serveur : rien n'est mémorisé, la caisse renverra la mutation plus tard.
      throw error;
    }
    result = { id: mutation.id, status: "rejected", ...refused };
  }
  // Mémorisé après coup : si le serveur s'arrête entre les deux, le renvoi est sans effet
  // (chaque action est idempotente par son identifiant).
  await withRestaurant(db, device.restaurantId, (tx) =>
    recordProcessedMutation(tx, {
      id: mutation.id,
      restaurantId: device.restaurantId,
      deviceId: device.deviceId,
      type: mutation.type,
      result: result.status === "accepted" ? "accepted" : "rejected",
      errorCode: result.code,
      occurredAt: new Date(mutation.occurredAt),
    }),
  );
  if (result.status === "rejected") {
    logger.warn(
      { deviceId: device.deviceId, mutation: mutation.id, code: result.code },
      "Mutation refusée",
    );
  }
  return result;
}

/**
 * Reçoit un lot de mutations, dans l'ordre de la caisse. Un refus n'arrête pas le lot : les
 * mutations qui en dépendent (paiement d'une commande refusée) sont refusées à leur tour.
 */
export async function pushMutations(
  db: Database,
  device: DeviceActor,
  mutations: readonly SyncMutation[],
): Promise<SyncPushResult> {
  const results: SyncResult[] = [];
  for (const mutation of mutations) {
    results.push(await pushOne(db, device, mutation));
  }
  return { results };
}

/**
 * Référentiels de la caisse (menu, personnel, en-tête des tickets). Le curseur est l'empreinte de leur contenu : si
 * la caisse a déjà la même, on ne renvoie rien d'autre que le compteur de tickets du jour.
 */
export async function pullChanges(
  db: Database,
  photos: PhotoStorage | null,
  device: DeviceActor,
  cursor: string | undefined,
): Promise<SyncPullResult> {
  const [menu, staff] = await Promise.all([
    getMenu(db, photos, device.restaurantId, "pos"),
    getStaffForDevice(db, device.restaurantId),
  ]);
  const { timezone, businessDate, lastNumber, restaurant } = await withRestaurant(
    db,
    device.restaurantId,
    async (tx) => {
      const profile = await restaurantProfile(tx, device.restaurantId);
      const today = businessDateOf(new Date(), profile.timezone);
      return {
        timezone: profile.timezone,
        businessDate: today,
        lastNumber: await lastReceiptNumber(tx, device.deviceId, today),
        restaurant: profile.header,
      };
    },
  );
  const current = createHash("sha256")
    .update(JSON.stringify({ menu, staff, restaurant }))
    .digest("base64url");
  const unchanged = cursor === current;
  return {
    cursor: current,
    timezone,
    deviceCode: device.deviceCode,
    receiptCounter: { businessDate, lastNumber },
    menu: unchanged ? null : menu,
    staff: unchanged ? null : staff,
    restaurant: unchanged ? null : restaurant,
  };
}
