import type { Device } from "@cx/contracts";
import { type Database, withRestaurant } from "@cx/db";
import { issueDeviceToken } from "../../auth/device-token.ts";
import { writeAudit } from "../../lib/audit.ts";
import { ApiError, notFound } from "../../lib/errors.ts";
import { newId } from "../../lib/ids.ts";
import {
  type DeviceRow,
  findDevice,
  insertDevice,
  listDevices,
  markRevoked,
  nextDeviceCode,
} from "./devices.repository.ts";

const MAX_DEVICES = 99;

export type DeviceView = Device;

function toView(row: DeviceRow): DeviceView {
  return {
    id: row.id,
    name: row.name,
    platform: row.platform,
    code: row.code,
    revokedAt: row.revokedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Enregistre une nouvelle caisse. Le jeton n'est renvoyé qu'UNE fois : seul son hachage est
 * conservé. Le code (1 à 99) sert de préfixe aux numéros de ticket hors ligne.
 */
export function registerDevice(
  db: Database,
  input: { restaurantId: string; userId: string; name: string; platform: DeviceRow["platform"] },
): Promise<{ device: DeviceView; token: string }> {
  return withRestaurant(db, input.restaurantId, async (tx) => {
    const code = await nextDeviceCode(tx);
    if (code > MAX_DEVICES) {
      throw new ApiError(409, "DEVICE_LIMIT_REACHED", "Nombre maximal de caisses atteint");
    }
    const id = newId();
    const { token, secretHash } = issueDeviceToken(input.restaurantId, id);
    await insertDevice(tx, {
      id,
      restaurantId: input.restaurantId,
      name: input.name,
      platform: input.platform,
      code,
      tokenHash: secretHash,
    });
    await writeAudit(tx, {
      restaurantId: input.restaurantId,
      actorType: "user",
      actorId: input.userId,
      action: "device.registered",
      entity: "devices",
      entityId: id,
      after: { name: input.name, platform: input.platform, code },
    });
    const device = await findDevice(tx, id);
    if (device === undefined) {
      throw notFound("Caisse");
    }
    return { device: toView(device), token };
  });
}

export function getDevices(db: Database, restaurantId: string): Promise<DeviceView[]> {
  return withRestaurant(db, restaurantId, async (tx) => (await listDevices(tx)).map(toView));
}

/** Révoque une caisse perdue ou volée : son jeton est refusé dès la requête suivante. */
export function revokeDevice(
  db: Database,
  input: { restaurantId: string; userId: string; deviceId: string },
): Promise<DeviceView> {
  return withRestaurant(db, input.restaurantId, async (tx) => {
    const device = await findDevice(tx, input.deviceId);
    if (device === undefined) {
      throw notFound("Caisse");
    }
    if (device.revokedAt === null) {
      const at = new Date();
      await markRevoked(tx, device.id, at);
      await writeAudit(tx, {
        restaurantId: input.restaurantId,
        actorType: "user",
        actorId: input.userId,
        action: "device.revoked",
        entity: "devices",
        entityId: device.id,
      });
      return toView({ ...device, revokedAt: at });
    }
    return toView(device);
  });
}
