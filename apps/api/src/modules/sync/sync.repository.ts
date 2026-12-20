import { schema, type TenantTransaction } from "@cx/db";
import { eq } from "drizzle-orm";

const { processedMutations } = schema;

export type ProcessedMutationRow = typeof processedMutations.$inferSelect;

export async function findProcessedMutation(
  tx: TenantTransaction,
  id: string,
): Promise<ProcessedMutationRow | undefined> {
  const [row] = await tx.select().from(processedMutations).where(eq(processedMutations.id, id));
  return row;
}

export async function recordProcessedMutation(
  tx: TenantTransaction,
  row: typeof processedMutations.$inferInsert,
): Promise<void> {
  // Un renvoi simultané de la même mutation ne doit pas faire échouer le lot.
  await tx.insert(processedMutations).values(row).onConflictDoNothing();
}
