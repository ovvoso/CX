import type { TenantTransaction } from "@cx/db";
import type { Context } from "hono";
import type { AppEnv } from "../env.ts";
import { writeAudit } from "./audit.ts";

/** Caisse qui appelle (vérifiée par `requireDevice`). */
export interface DeviceActor {
  readonly restaurantId: string;
  readonly deviceId: string;
  readonly deviceCode: number;
}

export function deviceOf(c: Context<AppEnv>): DeviceActor {
  const device = c.get("device");
  return { restaurantId: device.restaurantId, deviceId: device.id, deviceCode: device.code };
}

/** Trace une action faite à la caisse par un employé. */
export function auditPos(
  tx: TenantTransaction,
  device: DeviceActor,
  staffId: string,
  action: string,
  entity: string,
  entityId: string,
  details: { before?: unknown; after?: unknown } = {},
): Promise<void> {
  return writeAudit(tx, {
    restaurantId: device.restaurantId,
    actorType: "staff",
    actorId: staffId,
    deviceId: device.deviceId,
    action,
    entity,
    entityId,
    ...details,
  });
}
