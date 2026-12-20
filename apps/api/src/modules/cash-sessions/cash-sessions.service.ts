import type {
  CashMovementInput,
  CashSessionView,
  CloseCashSessionInput,
  OpenCashSessionInput,
} from "@cx/contracts";
import { type Database, type TenantTransaction, withRestaurant } from "@cx/db";
import { closeCashSession, summarizeCashSession } from "@cx/domain";
import { ApiError } from "../../lib/errors.ts";
import { auditPos, type DeviceActor } from "../../lib/pos-actor.ts";
import { listSessionPayments, toPayment } from "../payments/payments.repository.ts";
import { assertActiveStaff, assertApprover } from "../staff/staff.service.ts";
import {
  type CashSessionRow,
  closeSessionRow,
  countOpenOrders,
  findOpenSession,
  findSession,
  insertMovement,
  insertSession,
  listMovements,
  movementExists,
} from "./cash-sessions.repository.ts";

async function toView(tx: TenantTransaction, row: CashSessionRow): Promise<CashSessionView> {
  const payments = (await listSessionPayments(tx, row.id)).map(toPayment);
  const summary = summarizeCashSession(row.openingFloat, payments, await listMovements(tx, row.id));
  return {
    id: row.id,
    deviceId: row.deviceId,
    openedBy: row.openedBy,
    openedAt: row.openedAt.toISOString(),
    closedBy: row.closedBy,
    closedAt: row.closedAt?.toISOString() ?? null,
    countedCash: row.countedCash,
    variance: row.variance,
    summary,
  };
}

/** Session ouverte de cette caisse ; sans elle, ni vente ni encaissement. */
export async function requireOpenSession(
  tx: TenantTransaction,
  deviceId: string,
): Promise<CashSessionRow> {
  const session = await findOpenSession(tx, deviceId);
  if (session === undefined) {
    throw new ApiError(409, "NO_OPEN_CASH_SESSION", "Ouvrez d'abord la caisse");
  }
  return session;
}

/** `at` : heure d'ouverture sur la caisse quand la session arrive par la synchronisation. */
export function openSession(
  db: Database,
  device: DeviceActor,
  input: OpenCashSessionInput,
  at: Date = new Date(),
): Promise<CashSessionView> {
  return withRestaurant(db, device.restaurantId, async (tx) => {
    const existing = await findSession(tx, input.id);
    if (existing !== undefined) {
      return replay(tx, existing, device);
    }
    await assertActiveStaff(tx, input.staffMemberId);
    if ((await findOpenSession(tx, device.deviceId)) !== undefined) {
      throw new ApiError(
        409,
        "CASH_SESSION_ALREADY_OPEN",
        "Une session est déjà ouverte sur cette caisse",
      );
    }
    await insertSession(tx, {
      id: input.id,
      restaurantId: device.restaurantId,
      deviceId: device.deviceId,
      openedBy: input.staffMemberId,
      openingFloat: input.openingFloat,
      openedAt: at,
    });
    await auditPos(
      tx,
      device,
      input.staffMemberId,
      "cash_session.opened",
      "cash_sessions",
      input.id,
      {
        after: { openingFloat: input.openingFloat },
      },
    );
    return replay(tx, await requireSession(tx, input.id), device);
  });
}

export function getCurrentSession(db: Database, device: DeviceActor): Promise<CashSessionView> {
  return withRestaurant(db, device.restaurantId, async (tx) =>
    toView(tx, await requireOpenSession(tx, device.deviceId)),
  );
}

export function addMovement(
  db: Database,
  device: DeviceActor,
  sessionId: string,
  input: CashMovementInput,
): Promise<CashSessionView> {
  return withRestaurant(db, device.restaurantId, async (tx) => {
    const session = await requireOpenSession(tx, device.deviceId);
    if (session.id !== sessionId) {
      throw new ApiError(409, "CASH_SESSION_CLOSED", "Cette session de caisse est fermée");
    }
    if (!(await movementExists(tx, input.id))) {
      await assertActiveStaff(tx, input.staffMemberId);
      await insertMovement(tx, {
        id: input.id,
        restaurantId: device.restaurantId,
        cashSessionId: session.id,
        staffMemberId: input.staffMemberId,
        kind: input.kind,
        amount: input.amount,
        reason: input.reason,
      });
      await auditPos(
        tx,
        device,
        input.staffMemberId,
        `cash_movement.${input.kind}`,
        "cash_movements",
        input.id,
        {
          after: { amount: input.amount, reason: input.reason },
        },
      );
    }
    return toView(tx, session);
  });
}

/**
 * Clôture : compte les espèces, calcule l'écart (domaine). Un écart non nul exige un motif et
 * la validation d'un manager ; il est tracé à part (docs/06). Refusée s'il reste des commandes
 * ouvertes.
 */
export function closeSession(
  db: Database,
  device: DeviceActor,
  sessionId: string,
  input: CloseCashSessionInput,
  at: Date = new Date(),
): Promise<CashSessionView> {
  return withRestaurant(db, device.restaurantId, async (tx) => {
    const existing = await requireSession(tx, sessionId);
    if (existing.deviceId !== device.deviceId) {
      throw new ApiError(404, "NOT_FOUND", "Session de caisse introuvable");
    }
    if (existing.closedAt !== null) {
      return toView(tx, existing);
    }
    await assertActiveStaff(tx, input.staffMemberId);
    if ((await countOpenOrders(tx, sessionId)) > 0) {
      throw new ApiError(
        409,
        "OPEN_ORDERS_REMAIN",
        "Encaissez ou annulez les commandes ouvertes avant la clôture",
      );
    }
    const { summary } = await toView(tx, existing);
    const closing = closeCashSession(summary.expectedCash, input.countedCash, input.varianceReason);
    if (closing.variance !== 0) {
      await assertApprover(tx, input.approvedBy);
    }
    const closedAt = at;
    await closeSessionRow(tx, sessionId, {
      closedBy: input.staffMemberId,
      closedAt,
      expectedCash: closing.expectedCash,
      countedCash: closing.countedCash,
      variance: closing.variance,
      varianceReason: input.varianceReason,
    });
    await auditPos(
      tx,
      device,
      input.staffMemberId,
      "cash_session.closed",
      "cash_sessions",
      sessionId,
      {
        after: { ...closing, totalsByMethod: summary.totalsByMethod },
      },
    );
    if (closing.variance !== 0) {
      await auditPos(
        tx,
        device,
        input.staffMemberId,
        "cash_session.variance",
        "cash_sessions",
        sessionId,
        {
          after: {
            variance: closing.variance,
            reason: input.varianceReason,
            approvedBy: input.approvedBy,
          },
        },
      );
    }
    return toView(tx, await requireSession(tx, sessionId));
  });
}

async function requireSession(tx: TenantTransaction, id: string): Promise<CashSessionRow> {
  const row = await findSession(tx, id);
  if (row === undefined) {
    throw new ApiError(404, "NOT_FOUND", "Session de caisse introuvable");
  }
  return row;
}

/** Un renvoi du même identifiant rend la session existante, s'il vient de la même caisse. */
function replay(
  tx: TenantTransaction,
  row: CashSessionRow,
  device: DeviceActor,
): Promise<CashSessionView> {
  if (row.deviceId !== device.deviceId) {
    throw new ApiError(409, "ID_CONFLICT", "Identifiant déjà utilisé");
  }
  return toView(tx, row);
}
