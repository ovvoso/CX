import { foreignKey, index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { baseColumns } from "./columns.ts";
import { mutationResultEnum } from "./enums.ts";
import { devices, restaurants } from "./restaurants.ts";

/**
 * Mutations de synchronisation déjà traitées : garantit qu'une mutation envoyée deux fois
 * par la caisse n'est appliquée qu'une seule fois (docs/07). `id` = identifiant de la mutation.
 */
export const processedMutations = pgTable(
  "processed_mutations",
  {
    ...baseColumns,
    deviceId: uuid("device_id").notNull(),
    type: text("type").notNull(),
    result: mutationResultEnum("result").notNull(),
    errorCode: text("error_code"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.restaurantId, t.deviceId],
      foreignColumns: [devices.restaurantId, devices.id],
    }),
    index("processed_mutations_device_idx").on(t.restaurantId, t.deviceId),
  ],
);

/** Journal d'audit en ajout seul (docs/06). */
export const auditLogs = pgTable(
  "audit_logs",
  {
    ...baseColumns,
    actorType: text("actor_type").notNull(),
    actorId: text("actor_id"),
    deviceId: uuid("device_id"),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: uuid("entity_id"),
    before: jsonb("before"),
    after: jsonb("after"),
  },
  (t) => [
    foreignKey({ columns: [t.restaurantId], foreignColumns: [restaurants.id] }),
    index("audit_logs_tenant_date_idx").on(t.restaurantId, t.createdAt),
  ],
);
