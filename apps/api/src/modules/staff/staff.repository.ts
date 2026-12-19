import { schema, type TenantTransaction } from "@cx/db";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { Patch } from "../../lib/types.ts";

export type StaffRow = typeof schema.staffMembers.$inferSelect;

const { staffMembers } = schema;

export function listStaff(
  tx: TenantTransaction,
  filter: { onlyActive?: boolean } = {},
): Promise<StaffRow[]> {
  const conditions = [isNull(staffMembers.deletedAt)];
  if (filter.onlyActive === true) {
    conditions.push(eq(staffMembers.isActive, true));
  }
  return tx
    .select()
    .from(staffMembers)
    .where(and(...conditions))
    .orderBy(asc(staffMembers.fullName));
}

export async function findStaff(tx: TenantTransaction, id: string): Promise<StaffRow | undefined> {
  const [row] = await tx
    .select()
    .from(staffMembers)
    .where(and(eq(staffMembers.id, id), isNull(staffMembers.deletedAt)));
  return row;
}

export async function insertStaff(
  tx: TenantTransaction,
  row: typeof staffMembers.$inferInsert,
): Promise<void> {
  await tx.insert(staffMembers).values(row);
}

export async function patchStaff(
  tx: TenantTransaction,
  id: string,
  patch: Patch<Pick<StaffRow, "fullName" | "role" | "isActive" | "pinHash" | "deletedAt">>,
): Promise<void> {
  await tx
    .update(staffMembers)
    .set({ ...patch, updatedAt: new Date(), version: sql`${staffMembers.version} + 1` })
    .where(eq(staffMembers.id, id));
}
