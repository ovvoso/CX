import { schema, type TenantTransaction } from "@cx/db";
import { newId } from "./ids.ts";

export interface AuditEntry {
  readonly restaurantId: string;
  readonly actorType: "user" | "device" | "staff" | "system";
  readonly actorId: string | null;
  readonly deviceId?: string | null;
  readonly action: string;
  readonly entity: string;
  readonly entityId: string | null;
  readonly before?: unknown;
  readonly after?: unknown;
}

/** Ajoute une entrée au journal d'audit (ajout seul), dans la transaction en cours. */
export async function writeAudit(tx: TenantTransaction, entry: AuditEntry): Promise<void> {
  await tx.insert(schema.auditLogs).values({
    id: newId(),
    restaurantId: entry.restaurantId,
    actorType: entry.actorType,
    actorId: entry.actorId,
    deviceId: entry.deviceId ?? null,
    action: entry.action,
    entity: entry.entity,
    entityId: entry.entityId,
    before: entry.before ?? null,
    after: entry.after ?? null,
  });
}
