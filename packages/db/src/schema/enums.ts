import { pgEnum } from "drizzle-orm/pg-core";

export const currencyEnum = pgEnum("currency", ["GNF"]);
export const devicePlatformEnum = pgEnum("device_platform", ["windows", "android", "web"]);
export const staffRoleEnum = pgEnum("staff_role", ["owner", "manager", "cashier"]);
export const orderTypeEnum = pgEnum("order_type", ["dine_in", "takeaway", "counter"]);
export const orderStatusEnum = pgEnum("order_status", ["open", "paid", "cancelled"]);
export const paymentMethodEnum = pgEnum("payment_method", ["cash", "orange_money", "mtn_momo"]);
export const cashMovementKindEnum = pgEnum("cash_movement_kind", ["in", "out"]);
export const mutationResultEnum = pgEnum("mutation_result", ["accepted", "rejected"]);
