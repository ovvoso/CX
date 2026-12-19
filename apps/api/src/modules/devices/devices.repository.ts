import { schema, type TenantTransaction } from "@cx/db";
import { asc, eq, max } from "drizzle-orm";

export type DeviceRow = typeof schema.devices.$inferSelect;

export async function nextDeviceCode(tx: TenantTransaction): Promise<number> {
  const [row] = await tx.select({ highest: max(schema.devices.code) }).from(schema.devices);
  return (row?.highest ?? 0) + 1;
}

export async function insertDevice(
  tx: TenantTransaction,
  device: typeof schema.devices.$inferInsert,
): Promise<void> {
  await tx.insert(schema.devices).values(device);
}

export function listDevices(tx: TenantTransaction): Promise<DeviceRow[]> {
  return tx.select().from(schema.devices).orderBy(asc(schema.devices.code));
}

export async function findDevice(
  tx: TenantTransaction,
  id: string,
): Promise<DeviceRow | undefined> {
  const [row] = await tx.select().from(schema.devices).where(eq(schema.devices.id, id));
  return row;
}

export async function markRevoked(tx: TenantTransaction, id: string, at: Date): Promise<void> {
  await tx
    .update(schema.devices)
    .set({ revokedAt: at, updatedAt: at })
    .where(eq(schema.devices.id, id));
}
