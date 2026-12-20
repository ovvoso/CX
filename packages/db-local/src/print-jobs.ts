import { and, asc, eq, inArray, lt, sql } from "drizzle-orm";
import type { LocalDatabase } from "./executor.ts";
import { type PrintJobStatus, printJobs } from "./schema.ts";

export interface PrintJob {
  readonly id: string;
  readonly label: string;
  /** Description du ticket, en JSON : l'application la revalide avant de l'imprimer. */
  readonly ticket: string;
  readonly createdAt: string;
  readonly status: PrintJobStatus;
  readonly attempts: number;
  readonly error: string | null;
}

/** Met un ticket dans la file. Le même identifiant deux fois ne crée qu'un ticket. */
export async function addPrintJob(
  db: LocalDatabase,
  job: { id: string; label: string; ticket: string; createdAt: string },
): Promise<void> {
  await db.insert(printJobs).values(job).onConflictDoNothing({ target: printJobs.id });
}

/** Tickets pas encore imprimés (en attente ou en échec), du plus ancien au plus récent. */
export async function waitingPrintJobs(db: LocalDatabase): Promise<PrintJob[]> {
  return db
    .select()
    .from(printJobs)
    .where(inArray(printJobs.status, ["pending", "failed"]))
    .orderBy(asc(printJobs.position));
}

export async function markPrinted(db: LocalDatabase, id: string): Promise<void> {
  await db
    .update(printJobs)
    .set({ status: "printed", error: null, attempts: sql`${printJobs.attempts} + 1` })
    .where(eq(printJobs.id, id));
}

export async function markPrintFailed(db: LocalDatabase, id: string, error: string): Promise<void> {
  await db
    .update(printJobs)
    .set({ status: "failed", error, attempts: sql`${printJobs.attempts} + 1` })
    .where(eq(printJobs.id, id));
}

/** Abandonne un ticket qu'on ne veut plus imprimer (il reste réimprimable depuis la vente). */
export async function cancelPrintJob(db: LocalDatabase, id: string): Promise<void> {
  await db.delete(printJobs).where(eq(printJobs.id, id));
}

/** Oublie les tickets imprimés avant une date. */
export async function prunePrinted(db: LocalDatabase, before: string): Promise<void> {
  await db
    .delete(printJobs)
    .where(and(eq(printJobs.status, "printed"), lt(printJobs.createdAt, before)));
}
