import { sql } from "drizzle-orm";
import {
  check,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { baseColumns, money } from "./columns.ts";
import {
  cashMovementKindEnum,
  orderStatusEnum,
  orderTypeEnum,
  paymentMethodEnum,
} from "./enums.ts";
import { devices, staffMembers } from "./restaurants.ts";

/** Session de caisse : de l'ouverture (fond) à la clôture (comptage, écart). */
export const cashSessions = pgTable(
  "cash_sessions",
  {
    ...baseColumns,
    deviceId: uuid("device_id").notNull(),
    openedBy: uuid("opened_by").notNull(),
    closedBy: uuid("closed_by"),
    openingFloat: money("opening_float").notNull(),
    expectedCash: money("expected_cash"),
    countedCash: money("counted_cash"),
    variance: money("variance"),
    varianceReason: text("variance_reason"),
    openedAt: timestamp("opened_at", { withTimezone: true }).notNull(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (t) => [
    unique("cash_sessions_tenant_id").on(t.restaurantId, t.id),
    foreignKey({
      columns: [t.restaurantId, t.deviceId],
      foreignColumns: [devices.restaurantId, devices.id],
    }),
    foreignKey({
      columns: [t.restaurantId, t.openedBy],
      foreignColumns: [staffMembers.restaurantId, staffMembers.id],
    }),
    foreignKey({
      columns: [t.restaurantId, t.closedBy],
      foreignColumns: [staffMembers.restaurantId, staffMembers.id],
    }),
    check("cash_sessions_float_positive", sql`${t.openingFloat} >= 0`),
    check(
      "cash_sessions_closing_complete",
      sql`(${t.closedAt} is null and ${t.closedBy} is null and ${t.countedCash} is null and ${t.expectedCash} is null and ${t.variance} is null)
        or (${t.closedAt} is not null and ${t.closedBy} is not null and ${t.countedCash} is not null and ${t.expectedCash} is not null and ${t.variance} = ${t.countedCash} - ${t.expectedCash})`,
    ),
  ],
);

/** Apport ou retrait d'espèces hors vente. Immuable. */
export const cashMovements = pgTable(
  "cash_movements",
  {
    ...baseColumns,
    cashSessionId: uuid("cash_session_id").notNull(),
    staffMemberId: uuid("staff_member_id").notNull(),
    kind: cashMovementKindEnum("kind").notNull(),
    amount: money("amount").notNull(),
    reason: text("reason").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.restaurantId, t.cashSessionId],
      foreignColumns: [cashSessions.restaurantId, cashSessions.id],
    }),
    foreignKey({
      columns: [t.restaurantId, t.staffMemberId],
      foreignColumns: [staffMembers.restaurantId, staffMembers.id],
    }),
    index("cash_movements_session_idx").on(t.restaurantId, t.cashSessionId),
    check("cash_movements_amount_positive", sql`${t.amount} > 0`),
  ],
);

/** Commande. Figée dès qu'elle est payée ou annulée (trigger en base). */
export const orders = pgTable(
  "orders",
  {
    ...baseColumns,
    cashSessionId: uuid("cash_session_id").notNull(),
    deviceId: uuid("device_id").notNull(),
    staffMemberId: uuid("staff_member_id").notNull(),
    businessDate: date("business_date", { mode: "string" }).notNull(),
    number: text("number").notNull(),
    type: orderTypeEnum("type").notNull(),
    status: orderStatusEnum("status").notNull().default("open"),
    subtotal: money("subtotal").notNull().default(0),
    discount: money("discount").notNull().default(0),
    total: money("total").notNull().default(0),
    cancelReason: text("cancel_reason"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  },
  (t) => [
    unique("orders_tenant_id").on(t.restaurantId, t.id),
    index("orders_session_idx").on(t.restaurantId, t.cashSessionId),
    unique("orders_number_per_day").on(t.restaurantId, t.businessDate, t.number),
    foreignKey({
      columns: [t.restaurantId, t.cashSessionId],
      foreignColumns: [cashSessions.restaurantId, cashSessions.id],
    }),
    foreignKey({
      columns: [t.restaurantId, t.deviceId],
      foreignColumns: [devices.restaurantId, devices.id],
    }),
    foreignKey({
      columns: [t.restaurantId, t.staffMemberId],
      foreignColumns: [staffMembers.restaurantId, staffMembers.id],
    }),
    check(
      "orders_totals_consistent",
      sql`${t.subtotal} >= 0 and ${t.discount} >= 0 and ${t.discount} <= ${t.subtotal} and ${t.total} = ${t.subtotal} - ${t.discount}`,
    ),
    check("orders_paid_has_date", sql`(${t.status} = 'paid') = (${t.paidAt} is not null)`),
    check(
      "orders_cancelled_has_reason",
      sql`(${t.status} = 'cancelled' and ${t.cancelledAt} is not null and ${t.cancelReason} is not null)
        or (${t.status} <> 'cancelled' and ${t.cancelledAt} is null and ${t.cancelReason} is null)`,
    ),
  ],
);

/** Ligne de commande : nom et prix copiés au moment de la vente. */
export const orderLines = pgTable(
  "order_lines",
  {
    ...baseColumns,
    orderId: uuid("order_id").notNull(),
    productId: uuid("product_id").notNull(),
    productName: text("product_name").notNull(),
    basePrice: money("base_price").notNull(),
    unitPrice: money("unit_price").notNull(),
    quantity: integer("quantity").notNull(),
    lineTotal: money("line_total").notNull(),
    position: integer("position").notNull(),
  },
  (t) => [
    unique("order_lines_tenant_id").on(t.restaurantId, t.id),
    foreignKey({
      columns: [t.restaurantId, t.orderId],
      foreignColumns: [orders.restaurantId, orders.id],
    }),
    index("order_lines_order_idx").on(t.restaurantId, t.orderId),
    check("order_lines_quantity_range", sql`${t.quantity} between 1 and 999`),
    check(
      "order_lines_total_consistent",
      sql`${t.unitPrice} >= 0 and ${t.lineTotal} = ${t.unitPrice} * ${t.quantity}`,
    ),
  ],
);

export const orderLineChoices = pgTable(
  "order_line_choices",
  {
    ...baseColumns,
    orderLineId: uuid("order_line_id").notNull(),
    choiceId: uuid("choice_id").notNull(),
    name: text("name").notNull(),
    priceDelta: money("price_delta").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.restaurantId, t.orderLineId],
      foreignColumns: [orderLines.restaurantId, orderLines.id],
    }),
    index("order_line_choices_line_idx").on(t.restaurantId, t.orderLineId),
  ],
);

/** Paiement (négatif pour un remboursement). Immuable. */
export const payments = pgTable(
  "payments",
  {
    ...baseColumns,
    orderId: uuid("order_id").notNull(),
    /** Session de caisse où l'argent est entré ou sorti (un remboursement peut suivre un autre jour). */
    cashSessionId: uuid("cash_session_id").notNull(),
    staffMemberId: uuid("staff_member_id").notNull(),
    method: paymentMethodEnum("method").notNull(),
    amount: money("amount").notNull(),
    amountReceived: money("amount_received"),
    changeGiven: money("change_given"),
    transactionRef: text("transaction_ref"),
    reason: text("reason"),
  },
  (t) => [
    foreignKey({
      columns: [t.restaurantId, t.orderId],
      foreignColumns: [orders.restaurantId, orders.id],
    }),
    foreignKey({
      columns: [t.restaurantId, t.staffMemberId],
      foreignColumns: [staffMembers.restaurantId, staffMembers.id],
    }),
    foreignKey({
      columns: [t.restaurantId, t.cashSessionId],
      foreignColumns: [cashSessions.restaurantId, cashSessions.id],
    }),
    index("payments_order_idx").on(t.restaurantId, t.orderId),
    index("payments_session_idx").on(t.restaurantId, t.cashSessionId),
    check("payments_amount_not_zero", sql`${t.amount} <> 0`),
    check(
      "payments_cash_fields",
      sql`(${t.method} = 'cash' and ${t.amount} > 0) = (${t.amountReceived} is not null and ${t.changeGiven} is not null)`,
    ),
    check(
      "payments_mobile_ref",
      sql`${t.method} = 'cash' or ${t.amount} < 0 or ${t.transactionRef} is not null`,
    ),
    check("payments_refund_reason", sql`${t.amount} > 0 or ${t.reason} is not null`),
  ],
);

/** Dernier numéro de ticket attribué, par caisse et par jour. */
export const receiptCounters = pgTable(
  "receipt_counters",
  {
    ...baseColumns,
    deviceId: uuid("device_id").notNull(),
    businessDate: date("business_date", { mode: "string" }).notNull(),
    lastNumber: integer("last_number").notNull().default(0),
  },
  (t) => [
    unique("receipt_counters_device_day").on(t.restaurantId, t.deviceId, t.businessDate),
    foreignKey({
      columns: [t.restaurantId, t.deviceId],
      foreignColumns: [devices.restaurantId, devices.id],
    }),
  ],
);
