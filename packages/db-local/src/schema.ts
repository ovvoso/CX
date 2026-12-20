import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/*
 * Base locale de la caisse (SQLite). Un seul journal d'actions : chaque action de la caisse
 * (ouverture, vente, paiement, annulation) y est écrite en UNE seule insertion, qui vaut à la
 * fois enregistrement local et file d'envoi (`outbox`, docs/07). Une coupure de courant ne peut
 * donc pas laisser une vente sans son envoi. L'état du jour se recalcule à partir du journal.
 */

/** Sort d'une action : à envoyer, reçue par le serveur, ou refusée (signalée au manager). */
export const JOURNAL_STATUSES = ["pending", "sent", "rejected"] as const;
export type JournalStatus = (typeof JOURNAL_STATUSES)[number];

export const journal = sqliteTable("journal", {
  /** Ordre d'écriture : les mutations partent dans cet ordre. */
  position: integer("position").primaryKey({ autoIncrement: true }),
  /** Identifiant de la mutation (UUIDv7), clé anti-doublon côté serveur. */
  id: text("id").notNull().unique(),
  type: text("type").notNull(),
  /** Charge utile JSON, validée par le schéma Zod du type à l'écriture et à la lecture. */
  payload: text("payload").notNull(),
  occurredAt: text("occurred_at").notNull(),
  status: text("status", { enum: JOURNAL_STATUSES }).notNull().default("pending"),
  attempts: integer("attempts").notNull().default(0),
  errorCode: text("error_code"),
  errorMessage: text("error_message"),
  sentAt: text("sent_at"),
});

/** Petites valeurs persistantes : curseur de synchro, référentiels reçus, compteur de tickets. */
export const keyValues = sqliteTable("key_values", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

/** Sort d'un ticket à imprimer (docs/08) : en attente, imprimé, ou en échec (à réessayer). */
export const PRINT_JOB_STATUSES = ["pending", "printed", "failed"] as const;
export type PrintJobStatus = (typeof PRINT_JOB_STATUSES)[number];

/**
 * File d'impression locale : un ticket attend ici tant que l'imprimante ne l'a pas pris (éteinte,
 * sans papier). La description du ticket est gardée telle quelle, pour le réimprimer à l'identique.
 */
export const printJobs = sqliteTable("print_jobs", {
  position: integer("position").primaryKey({ autoIncrement: true }),
  id: text("id").notNull().unique(),
  /** Ce que voit le caissier : « Ticket client 01-0042 ». */
  label: text("label").notNull(),
  /** Description neutre du ticket (JSON, `@cx/printing`). */
  ticket: text("ticket").notNull(),
  createdAt: text("created_at").notNull(),
  status: text("status", { enum: PRINT_JOB_STATUSES }).notNull().default("pending"),
  attempts: integer("attempts").notNull().default(0),
  error: text("error"),
});
