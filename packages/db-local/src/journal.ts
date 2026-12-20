import { type SyncMutation, syncMutationSchema } from "@cx/contracts";
import { and, asc, eq, inArray, lt, sql } from "drizzle-orm";
import type { LocalDatabase } from "./executor.ts";
import { type JournalStatus, journal } from "./schema.ts";

export interface JournalEntry {
  readonly position: number;
  readonly mutation: SyncMutation;
  readonly status: JournalStatus;
  readonly attempts: number;
  readonly errorCode: string | null;
  readonly errorMessage: string | null;
}

type Row = typeof journal.$inferSelect;

function toEntry(row: Row): JournalEntry {
  return {
    position: row.position,
    // Relu et revalidé : une ligne abîmée est signalée tout de suite, jamais envoyée en l'état.
    mutation: syncMutationSchema.parse({
      id: row.id,
      type: row.type,
      occurredAt: row.occurredAt,
      payload: JSON.parse(row.payload),
    }),
    status: row.status,
    attempts: row.attempts,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
  };
}

/**
 * Écrit une action dans le journal, en une seule insertion : c'est à la fois l'enregistrement
 * local et la file d'envoi. Réécrire la même action (même identifiant) ne fait rien.
 */
export async function appendAction(db: LocalDatabase, mutation: SyncMutation): Promise<void> {
  const valid = syncMutationSchema.parse(mutation);
  await db
    .insert(journal)
    .values({
      id: valid.id,
      type: valid.type,
      payload: JSON.stringify(valid.payload),
      occurredAt: valid.occurredAt,
    })
    .onConflictDoNothing({ target: journal.id });
}

/** Actions encore à envoyer, dans l'ordre où elles ont été faites. */
export async function pendingActions(db: LocalDatabase, limit: number): Promise<SyncMutation[]> {
  const rows = await db
    .select()
    .from(journal)
    .where(eq(journal.status, "pending"))
    .orderBy(asc(journal.position))
    .limit(limit);
  return rows.map((row) => toEntry(row).mutation);
}

/** Tout le journal (ou à partir d'une position), pour recalculer l'état du jour. */
export async function listActions(db: LocalDatabase, fromPosition = 0): Promise<JournalEntry[]> {
  const rows = await db
    .select()
    .from(journal)
    .where(sql`${journal.position} > ${fromPosition}`)
    .orderBy(asc(journal.position));
  return rows.map(toEntry);
}

export async function markSent(
  db: LocalDatabase,
  ids: readonly string[],
  at: string,
): Promise<void> {
  if (ids.length > 0) {
    await db
      .update(journal)
      .set({ status: "sent", sentAt: at, errorCode: null, errorMessage: null })
      .where(inArray(journal.id, [...ids]));
  }
}

export async function markRejected(
  db: LocalDatabase,
  id: string,
  code: string | null,
  message: string | null,
): Promise<void> {
  await db
    .update(journal)
    .set({ status: "rejected", errorCode: code, errorMessage: message })
    .where(eq(journal.id, id));
}

/** Compte un essai d'envoi raté (réseau, serveur), pour le suivi. */
export async function recordAttempt(
  db: LocalDatabase,
  ids: readonly string[],
  error: string,
): Promise<void> {
  if (ids.length > 0) {
    await db
      .update(journal)
      .set({ attempts: sql`${journal.attempts} + 1`, errorMessage: error })
      .where(and(inArray(journal.id, [...ids]), eq(journal.status, "pending")));
  }
}

export async function countByStatus(db: LocalDatabase): Promise<Record<JournalStatus, number>> {
  const rows = await db
    .select({ status: journal.status, count: sql<number>`count(*)` })
    .from(journal)
    .groupBy(journal.status);
  const counts: Record<JournalStatus, number> = { pending: 0, sent: 0, rejected: 0 };
  for (const row of rows) {
    counts[row.status] = Number(row.count);
  }
  return counts;
}

/** Oublie les actions envoyées avant une date (le serveur les a) ; garde le reste. */
export async function pruneSent(db: LocalDatabase, before: string): Promise<void> {
  await db.delete(journal).where(and(eq(journal.status, "sent"), lt(journal.sentAt, before)));
}
