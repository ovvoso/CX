import { eq } from "drizzle-orm";
import type { LocalDatabase } from "./executor.ts";
import { keyValues } from "./schema.ts";

export async function getValue(db: LocalDatabase, key: string): Promise<string | null> {
  const [row] = await db.select().from(keyValues).where(eq(keyValues.key, key));
  return row?.value ?? null;
}

export async function setValue(db: LocalDatabase, key: string, value: string): Promise<void> {
  await db
    .insert(keyValues)
    .values({ key, value })
    .onConflictDoUpdate({ target: keyValues.key, set: { value } });
}
