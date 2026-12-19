import { bigint, integer, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * Colonnes communes à toutes les tables métier (docs/04-base-de-donnees.md).
 * L'identifiant est généré par l'application (UUIDv7), y compris hors ligne par la caisse.
 */
export const baseColumns = {
  id: uuid("id").primaryKey(),
  restaurantId: uuid("restaurant_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  version: integer("version").notNull().default(1),
};

/** Suppression logique, réservée aux référentiels (menu, personnel). */
export const softDelete = {
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
};

/** Montant en GNF : `bigint` en base, `number` entier sûr côté TypeScript. */
export function money(name: string) {
  return bigint(name, { mode: "number" });
}
