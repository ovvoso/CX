import type { Payment, RecordedPayment } from "@cx/contracts";
import { schema, type TenantTransaction } from "@cx/db";
import { asc, eq } from "drizzle-orm";

export type PaymentRow = typeof schema.payments.$inferSelect;

const { payments } = schema;

export function toRecordedPayment(row: PaymentRow): RecordedPayment {
  return {
    id: row.id,
    method: row.method,
    amount: row.amount,
    amountReceived: row.amountReceived,
    changeGiven: row.changeGiven,
    transactionRef: row.transactionRef,
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Forme attendue par `@cx/domain`. */
export function toPayment(row: PaymentRow): Payment {
  const { id: _id, createdAt: _at, ...payment } = toRecordedPayment(row);
  return payment;
}

export function listOrderPayments(tx: TenantTransaction, orderId: string): Promise<PaymentRow[]> {
  return tx
    .select()
    .from(payments)
    .where(eq(payments.orderId, orderId))
    .orderBy(asc(payments.createdAt));
}

export function listSessionPayments(
  tx: TenantTransaction,
  cashSessionId: string,
): Promise<PaymentRow[]> {
  return tx.select().from(payments).where(eq(payments.cashSessionId, cashSessionId));
}

export async function findPayment(
  tx: TenantTransaction,
  id: string,
): Promise<PaymentRow | undefined> {
  const [row] = await tx.select().from(payments).where(eq(payments.id, id));
  return row;
}

export async function insertPayment(
  tx: TenantTransaction,
  row: typeof payments.$inferInsert,
): Promise<void> {
  await tx.insert(payments).values(row);
}
