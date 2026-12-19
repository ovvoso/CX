import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import { baseColumns, softDelete } from "./columns.ts";
import { currencyEnum, devicePlatformEnum, staffRoleEnum } from "./enums.ts";

/** Restaurant client de CX. Sa propre ligne porte `restaurant_id = id` pour la RLS. */
export const restaurants = pgTable(
  "restaurants",
  {
    ...baseColumns,
    name: text("name").notNull(),
    address: text("address"),
    phone: text("phone"),
    currency: currencyEnum("currency").notNull().default("GNF"),
    timezone: text("timezone").notNull().default("Africa/Conakry"),
    receiptFooter: text("receipt_footer"),
  },
  (t) => [check("restaurants_self_tenant", sql`${t.restaurantId} = ${t.id}`)],
);

/** Poste de caisse enregistré par un manager. `code` sert à la numérotation hors ligne. */
export const devices = pgTable(
  "devices",
  {
    ...baseColumns,
    name: text("name").notNull(),
    platform: devicePlatformEnum("platform").notNull(),
    code: smallint("code").notNull(),
    tokenHash: text("token_hash").notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [
    foreignKey({ columns: [t.restaurantId], foreignColumns: [restaurants.id] }),
    unique("devices_tenant_id").on(t.restaurantId, t.id),
    unique("devices_code").on(t.restaurantId, t.code),
    check("devices_code_range", sql`${t.code} between 1 and 99`),
  ],
);

/** Employé. Le PIN est haché (Argon2id) ; jamais stocké en clair. */
export const staffMembers = pgTable(
  "staff_members",
  {
    ...baseColumns,
    ...softDelete,
    fullName: text("full_name").notNull(),
    role: staffRoleEnum("role").notNull(),
    pinHash: text("pin_hash").notNull(),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [
    foreignKey({ columns: [t.restaurantId], foreignColumns: [restaurants.id] }),
    unique("staff_members_tenant_id").on(t.restaurantId, t.id),
  ],
);
