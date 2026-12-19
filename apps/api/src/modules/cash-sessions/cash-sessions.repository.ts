import type { CashMovement } from "@cx/contracts";
import { schema, type TenantTransaction } from "@cx/db";
import { and, eq, isNull, sql } from "drizzle-orm";

export type CashSessionRow = typeof schema.cashSessions.$inferSelect;

const { cashSessions, cashMovements, orders } = schema;

export async function findSession(
  tx: TenantTransaction,
  id: string,
): Promise<CashSessionRow | undefined> {
  const [row] = await tx.select().from(cashSessions).where(eq(cashSessions.id, id));
  return row;
}

/** Session ouverte de la caisse, verrouillée jusqu'à la fin de la transaction. */
export async function findOpenSession(
  tx: TenantTransaction,
  deviceId: string,
): Promise<CashSessionRow | undefined> {
  const [row] = await tx
    .select()
    .from(cashSessions)
    .where(and(eq(cashSessions.deviceId, deviceId), isNull(cashSessions.closedAt)))
    .for("update");
  return row;
}

export async function insertSession(
  tx: TenantTransaction,
  row: typeof cashSessions.$inferInsert,
): Promise<void> {
  await tx.insert(cashSessions).values(row);
}

export async function closeSessionRow(
  tx: TenantTransaction,
  id: string,
  values: {
    closedBy: string;
    closedAt: Date;
    expectedCash: number;
    countedCash: number;
    variance: number;
    varianceReason: string | null;
  },
): Promise<void> {
  await tx
    .update(cashSessions)
    .set({ ...values, updatedAt: values.closedAt, version: sql`${cashSessions.version} + 1` })
    .where(eq(cashSessions.id, id));
}

export async function movementExists(tx: TenantTransaction, id: string): Promise<boolean> {
  const [row] = await tx
    .select({ id: cashMovements.id })
    .from(cashMovements)
    .where(eq(cashMovements.id, id));
  return row !== undefined;
}

export async function insertMovement(
  tx: TenantTransaction,
  row: typeof cashMovements.$inferInsert,
): Promise<void> {
  await tx.insert(cashMovements).values(row);
}

export async function listMovements(
  tx: TenantTransaction,
  cashSessionId: string,
): Promise<CashMovement[]> {
  return tx
    .select({
      kind: cashMovements.kind,
      amount: cashMovements.amount,
      reason: cashMovements.reason,
    })
    .from(cashMovements)
    .where(eq(cashMovements.cashSessionId, cashSessionId));
}

export async function countOpenOrders(
  tx: TenantTransaction,
  cashSessionId: string,
): Promise<number> {
  const [row] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(orders)
    .where(and(eq(orders.cashSessionId, cashSessionId), eq(orders.status, "open")));
  return row?.n ?? 0;
}
