import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  integer,
  pgTable,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { baseColumns, money, softDelete } from "./columns.ts";
import { restaurants } from "./restaurants.ts";

export const categories = pgTable(
  "categories",
  {
    ...baseColumns,
    ...softDelete,
    name: text("name").notNull(),
    color: text("color"),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [
    foreignKey({ columns: [t.restaurantId], foreignColumns: [restaurants.id] }),
    unique("categories_tenant_id").on(t.restaurantId, t.id),
  ],
);

export const products = pgTable(
  "products",
  {
    ...baseColumns,
    ...softDelete,
    categoryId: uuid("category_id").notNull(),
    name: text("name").notNull(),
    price: money("price").notNull(),
    imageKey: text("image_key"),
    isAvailable: boolean("is_available").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [
    unique("products_tenant_id").on(t.restaurantId, t.id),
    foreignKey({
      columns: [t.restaurantId, t.categoryId],
      foreignColumns: [categories.restaurantId, categories.id],
    }),
    check("products_price_positive", sql`${t.price} >= 0`),
  ],
);

export const productOptions = pgTable(
  "product_options",
  {
    ...baseColumns,
    ...softDelete,
    productId: uuid("product_id").notNull(),
    name: text("name").notNull(),
    minChoices: integer("min_choices").notNull().default(0),
    maxChoices: integer("max_choices").notNull().default(1),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [
    unique("product_options_tenant_id").on(t.restaurantId, t.id),
    foreignKey({
      columns: [t.restaurantId, t.productId],
      foreignColumns: [products.restaurantId, products.id],
    }),
    check(
      "product_options_choices_range",
      sql`${t.minChoices} >= 0 and ${t.maxChoices} >= 1 and ${t.minChoices} <= ${t.maxChoices}`,
    ),
  ],
);

export const optionChoices = pgTable(
  "option_choices",
  {
    ...baseColumns,
    ...softDelete,
    optionId: uuid("option_id").notNull(),
    name: text("name").notNull(),
    priceDelta: money("price_delta").notNull().default(0),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [
    unique("option_choices_tenant_id").on(t.restaurantId, t.id),
    foreignKey({
      columns: [t.restaurantId, t.optionId],
      foreignColumns: [productOptions.restaurantId, productOptions.id],
    }),
  ],
);
