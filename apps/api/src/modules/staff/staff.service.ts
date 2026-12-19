import type {
  CreateStaffInput,
  DeviceStaffMember,
  StaffMember,
  StaffRole,
  UpdateStaffInput,
} from "@cx/contracts";
import { type Database, type TenantTransaction, withRestaurant } from "@cx/db";
import type { Actor } from "../../lib/actor.ts";
import { writeAudit } from "../../lib/audit.ts";
import { ApiError, notFound } from "../../lib/errors.ts";
import { hashSecret } from "../../lib/hashing.ts";
import { newId } from "../../lib/ids.ts";
import {
  findStaff,
  insertStaff,
  listStaff,
  patchStaff,
  type StaffRow,
} from "./staff.repository.ts";

function toView(row: StaffRow): StaffMember {
  return { id: row.id, fullName: row.fullName, role: row.role, isActive: row.isActive };
}

/* Le PIN et son hachage n'apparaissent JAMAIS dans le journal d'audit. */
function audit(tx: TenantTransaction, actor: Actor, action: string, id: string, extra = {}) {
  return writeAudit(tx, {
    restaurantId: actor.restaurantId,
    actorType: "user",
    actorId: actor.userId,
    action,
    entity: "staff_members",
    entityId: id,
    ...extra,
  });
}

export function getStaff(db: Database, restaurantId: string): Promise<StaffMember[]> {
  return withRestaurant(db, restaurantId, async (tx) => (await listStaff(tx)).map(toView));
}

/**
 * Personnel actif pour la caisse, avec les PIN hachés : la caisse vérifie les PIN elle-même,
 * y compris hors ligne, et verrouille après 5 essais ratés (docs/06).
 */
export function getStaffForDevice(
  db: Database,
  restaurantId: string,
): Promise<DeviceStaffMember[]> {
  return withRestaurant(db, restaurantId, async (tx) =>
    (await listStaff(tx, { onlyActive: true })).map((row) => ({
      ...toView(row),
      pinHash: row.pinHash,
    })),
  );
}

export async function createStaff(
  db: Database,
  actor: Actor,
  input: CreateStaffInput,
): Promise<StaffMember> {
  const pinHash = await hashSecret(input.pin);
  return withRestaurant(db, actor.restaurantId, async (tx) => {
    const id = newId();
    await insertStaff(tx, {
      id,
      restaurantId: actor.restaurantId,
      fullName: input.fullName,
      role: input.role,
      pinHash,
    });
    await audit(tx, actor, "staff.created", id, {
      after: { fullName: input.fullName, role: input.role },
    });
    return toView(await requireStaff(tx, id));
  });
}

export function updateStaff(
  db: Database,
  actor: Actor,
  id: string,
  input: UpdateStaffInput,
): Promise<StaffMember> {
  return withRestaurant(db, actor.restaurantId, async (tx) => {
    const before = await requireStaff(tx, id);
    await patchStaff(tx, id, input);
    const after = await requireStaff(tx, id);
    if (before.role !== after.role) {
      await audit(tx, actor, "staff.role_changed", id, {
        before: { role: before.role },
        after: { role: after.role },
      });
    }
    await audit(tx, actor, "staff.updated", id, { before: toView(before), after: toView(after) });
    return toView(after);
  });
}

export async function resetPin(db: Database, actor: Actor, id: string, pin: string): Promise<void> {
  const pinHash = await hashSecret(pin);
  await withRestaurant(db, actor.restaurantId, async (tx) => {
    await requireStaff(tx, id);
    await patchStaff(tx, id, { pinHash });
    await audit(tx, actor, "staff.pin_reset", id);
  });
}

/** Retire un employé (suppression logique) : ses ventes passées gardent son nom. */
export function deleteStaff(db: Database, actor: Actor, id: string): Promise<void> {
  return withRestaurant(db, actor.restaurantId, async (tx) => {
    await requireStaff(tx, id);
    await patchStaff(tx, id, { deletedAt: new Date(), isActive: false });
    await audit(tx, actor, "staff.deleted", id);
  });
}

async function requireStaff(tx: TenantTransaction, id: string): Promise<StaffRow> {
  const row = await findStaff(tx, id);
  if (row === undefined) {
    throw notFound("Employé");
  }
  return row;
}

/**
 * Vérifie l'employé qui agit à la caisse : il doit exister, être actif et, si `roles` est donné,
 * avoir l'un de ces rôles. Sert aussi à vérifier le manager qui valide une action sensible.
 */
export async function assertActiveStaff(
  tx: TenantTransaction,
  id: string,
  roles?: readonly StaffRole[],
): Promise<StaffRow> {
  const row = await findStaff(tx, id);
  if (row === undefined || !row.isActive) {
    throw new ApiError(403, "STAFF_NOT_ALLOWED", "Employé inconnu ou désactivé");
  }
  if (roles !== undefined && !roles.includes(row.role)) {
    throw new ApiError(
      403,
      "MANAGER_APPROVAL_REQUIRED",
      "Cette action doit être validée par un manager",
    );
  }
  return row;
}

/** Manager (ou propriétaire) qui valide : remise, remboursement, écart de caisse. */
export function assertApprover(tx: TenantTransaction, id: string | null): Promise<StaffRow> {
  if (id === null) {
    throw new ApiError(
      403,
      "MANAGER_APPROVAL_REQUIRED",
      "Cette action doit être validée par un manager",
    );
  }
  return assertActiveStaff(tx, id, ["manager", "owner"]);
}
