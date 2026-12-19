CREATE TYPE "public"."cash_movement_kind" AS ENUM('in', 'out');--> statement-breakpoint
CREATE TYPE "public"."currency" AS ENUM('GNF');--> statement-breakpoint
CREATE TYPE "public"."device_platform" AS ENUM('windows', 'android', 'web');--> statement-breakpoint
CREATE TYPE "public"."mutation_result" AS ENUM('accepted', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."order_status" AS ENUM('open', 'paid', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."order_type" AS ENUM('dine_in', 'takeaway', 'counter');--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('cash', 'orange_money', 'mtn_momo');--> statement-breakpoint
CREATE TYPE "public"."staff_role" AS ENUM('owner', 'manager', 'cashier');--> statement-breakpoint
CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY NOT NULL,
	"restaurant_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"name" text NOT NULL,
	"color" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "categories_tenant_id" UNIQUE("restaurant_id","id")
);
--> statement-breakpoint
CREATE TABLE "option_choices" (
	"id" uuid PRIMARY KEY NOT NULL,
	"restaurant_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"option_id" uuid NOT NULL,
	"name" text NOT NULL,
	"price_delta" bigint DEFAULT 0 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "option_choices_tenant_id" UNIQUE("restaurant_id","id")
);
--> statement-breakpoint
CREATE TABLE "product_options" (
	"id" uuid PRIMARY KEY NOT NULL,
	"restaurant_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"product_id" uuid NOT NULL,
	"name" text NOT NULL,
	"min_choices" integer DEFAULT 0 NOT NULL,
	"max_choices" integer DEFAULT 1 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "product_options_tenant_id" UNIQUE("restaurant_id","id"),
	CONSTRAINT "product_options_choices_range" CHECK ("product_options"."min_choices" >= 0 and "product_options"."max_choices" >= 1 and "product_options"."min_choices" <= "product_options"."max_choices")
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY NOT NULL,
	"restaurant_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"category_id" uuid NOT NULL,
	"name" text NOT NULL,
	"price" bigint NOT NULL,
	"image_key" text,
	"is_available" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "products_tenant_id" UNIQUE("restaurant_id","id"),
	CONSTRAINT "products_price_positive" CHECK ("products"."price" >= 0)
);
--> statement-breakpoint
CREATE TABLE "devices" (
	"id" uuid PRIMARY KEY NOT NULL,
	"restaurant_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"name" text NOT NULL,
	"platform" "device_platform" NOT NULL,
	"code" smallint NOT NULL,
	"token_hash" text NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "devices_tenant_id" UNIQUE("restaurant_id","id"),
	CONSTRAINT "devices_code" UNIQUE("restaurant_id","code"),
	CONSTRAINT "devices_code_range" CHECK ("devices"."code" between 1 and 99)
);
--> statement-breakpoint
CREATE TABLE "restaurants" (
	"id" uuid PRIMARY KEY NOT NULL,
	"restaurant_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"name" text NOT NULL,
	"address" text,
	"phone" text,
	"currency" "currency" DEFAULT 'GNF' NOT NULL,
	"timezone" text DEFAULT 'Africa/Conakry' NOT NULL,
	"receipt_footer" text,
	CONSTRAINT "restaurants_self_tenant" CHECK ("restaurants"."restaurant_id" = "restaurants"."id")
);
--> statement-breakpoint
CREATE TABLE "staff_members" (
	"id" uuid PRIMARY KEY NOT NULL,
	"restaurant_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"full_name" text NOT NULL,
	"role" "staff_role" NOT NULL,
	"pin_hash" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "staff_members_tenant_id" UNIQUE("restaurant_id","id")
);
--> statement-breakpoint
CREATE TABLE "cash_movements" (
	"id" uuid PRIMARY KEY NOT NULL,
	"restaurant_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"cash_session_id" uuid NOT NULL,
	"staff_member_id" uuid NOT NULL,
	"kind" "cash_movement_kind" NOT NULL,
	"amount" bigint NOT NULL,
	"reason" text NOT NULL,
	CONSTRAINT "cash_movements_amount_positive" CHECK ("cash_movements"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "cash_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"restaurant_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"device_id" uuid NOT NULL,
	"opened_by" uuid NOT NULL,
	"closed_by" uuid,
	"opening_float" bigint NOT NULL,
	"expected_cash" bigint,
	"counted_cash" bigint,
	"variance" bigint,
	"variance_reason" text,
	"opened_at" timestamp with time zone NOT NULL,
	"closed_at" timestamp with time zone,
	CONSTRAINT "cash_sessions_tenant_id" UNIQUE("restaurant_id","id"),
	CONSTRAINT "cash_sessions_float_positive" CHECK ("cash_sessions"."opening_float" >= 0),
	CONSTRAINT "cash_sessions_closing_complete" CHECK (("cash_sessions"."closed_at" is null and "cash_sessions"."closed_by" is null and "cash_sessions"."counted_cash" is null and "cash_sessions"."expected_cash" is null and "cash_sessions"."variance" is null)
        or ("cash_sessions"."closed_at" is not null and "cash_sessions"."closed_by" is not null and "cash_sessions"."counted_cash" is not null and "cash_sessions"."expected_cash" is not null and "cash_sessions"."variance" = "cash_sessions"."counted_cash" - "cash_sessions"."expected_cash"))
);
--> statement-breakpoint
CREATE TABLE "order_line_choices" (
	"id" uuid PRIMARY KEY NOT NULL,
	"restaurant_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"order_line_id" uuid NOT NULL,
	"choice_id" uuid NOT NULL,
	"name" text NOT NULL,
	"price_delta" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "order_lines" (
	"id" uuid PRIMARY KEY NOT NULL,
	"restaurant_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"order_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"product_name" text NOT NULL,
	"base_price" bigint NOT NULL,
	"unit_price" bigint NOT NULL,
	"quantity" integer NOT NULL,
	"line_total" bigint NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "order_lines_tenant_id" UNIQUE("restaurant_id","id"),
	CONSTRAINT "order_lines_quantity_range" CHECK ("order_lines"."quantity" between 1 and 999),
	CONSTRAINT "order_lines_total_consistent" CHECK ("order_lines"."unit_price" >= 0 and "order_lines"."line_total" = "order_lines"."unit_price" * "order_lines"."quantity")
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" uuid PRIMARY KEY NOT NULL,
	"restaurant_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"cash_session_id" uuid NOT NULL,
	"device_id" uuid NOT NULL,
	"staff_member_id" uuid NOT NULL,
	"business_date" date NOT NULL,
	"number" text NOT NULL,
	"type" "order_type" NOT NULL,
	"status" "order_status" DEFAULT 'open' NOT NULL,
	"subtotal" bigint DEFAULT 0 NOT NULL,
	"discount" bigint DEFAULT 0 NOT NULL,
	"total" bigint DEFAULT 0 NOT NULL,
	"cancel_reason" text,
	"paid_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	CONSTRAINT "orders_tenant_id" UNIQUE("restaurant_id","id"),
	CONSTRAINT "orders_number_per_day" UNIQUE("restaurant_id","business_date","number"),
	CONSTRAINT "orders_totals_consistent" CHECK ("orders"."subtotal" >= 0 and "orders"."discount" >= 0 and "orders"."discount" <= "orders"."subtotal" and "orders"."total" = "orders"."subtotal" - "orders"."discount"),
	CONSTRAINT "orders_paid_has_date" CHECK (("orders"."status" = 'paid') = ("orders"."paid_at" is not null)),
	CONSTRAINT "orders_cancelled_has_reason" CHECK (("orders"."status" = 'cancelled' and "orders"."cancelled_at" is not null and "orders"."cancel_reason" is not null)
        or ("orders"."status" <> 'cancelled' and "orders"."cancelled_at" is null and "orders"."cancel_reason" is null))
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"restaurant_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"order_id" uuid NOT NULL,
	"staff_member_id" uuid NOT NULL,
	"method" "payment_method" NOT NULL,
	"amount" bigint NOT NULL,
	"amount_received" bigint,
	"change_given" bigint,
	"transaction_ref" text,
	"reason" text,
	CONSTRAINT "payments_amount_not_zero" CHECK ("payments"."amount" <> 0),
	CONSTRAINT "payments_cash_fields" CHECK (("payments"."method" = 'cash' and "payments"."amount" > 0) = ("payments"."amount_received" is not null and "payments"."change_given" is not null)),
	CONSTRAINT "payments_mobile_ref" CHECK ("payments"."method" = 'cash' or "payments"."amount" < 0 or "payments"."transaction_ref" is not null),
	CONSTRAINT "payments_refund_reason" CHECK ("payments"."amount" > 0 or "payments"."reason" is not null)
);
--> statement-breakpoint
CREATE TABLE "receipt_counters" (
	"id" uuid PRIMARY KEY NOT NULL,
	"restaurant_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"device_id" uuid NOT NULL,
	"business_date" date NOT NULL,
	"last_number" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "receipt_counters_device_day" UNIQUE("restaurant_id","device_id","business_date")
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"restaurant_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"actor_type" text NOT NULL,
	"actor_id" uuid,
	"device_id" uuid,
	"action" text NOT NULL,
	"entity" text NOT NULL,
	"entity_id" uuid,
	"before" jsonb,
	"after" jsonb
);
--> statement-breakpoint
CREATE TABLE "processed_mutations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"restaurant_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"device_id" uuid NOT NULL,
	"type" text NOT NULL,
	"result" "mutation_result" NOT NULL,
	"error_code" text,
	"occurred_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_restaurant_id_restaurants_id_fk" FOREIGN KEY ("restaurant_id") REFERENCES "public"."restaurants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "option_choices" ADD CONSTRAINT "option_choices_restaurant_id_option_id_product_options_restaurant_id_id_fk" FOREIGN KEY ("restaurant_id","option_id") REFERENCES "public"."product_options"("restaurant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_options" ADD CONSTRAINT "product_options_restaurant_id_product_id_products_restaurant_id_id_fk" FOREIGN KEY ("restaurant_id","product_id") REFERENCES "public"."products"("restaurant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_restaurant_id_category_id_categories_restaurant_id_id_fk" FOREIGN KEY ("restaurant_id","category_id") REFERENCES "public"."categories"("restaurant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_restaurant_id_restaurants_id_fk" FOREIGN KEY ("restaurant_id") REFERENCES "public"."restaurants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_members" ADD CONSTRAINT "staff_members_restaurant_id_restaurants_id_fk" FOREIGN KEY ("restaurant_id") REFERENCES "public"."restaurants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_restaurant_id_cash_session_id_cash_sessions_restaurant_id_id_fk" FOREIGN KEY ("restaurant_id","cash_session_id") REFERENCES "public"."cash_sessions"("restaurant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_restaurant_id_staff_member_id_staff_members_restaurant_id_id_fk" FOREIGN KEY ("restaurant_id","staff_member_id") REFERENCES "public"."staff_members"("restaurant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_sessions" ADD CONSTRAINT "cash_sessions_restaurant_id_device_id_devices_restaurant_id_id_fk" FOREIGN KEY ("restaurant_id","device_id") REFERENCES "public"."devices"("restaurant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_sessions" ADD CONSTRAINT "cash_sessions_restaurant_id_opened_by_staff_members_restaurant_id_id_fk" FOREIGN KEY ("restaurant_id","opened_by") REFERENCES "public"."staff_members"("restaurant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_sessions" ADD CONSTRAINT "cash_sessions_restaurant_id_closed_by_staff_members_restaurant_id_id_fk" FOREIGN KEY ("restaurant_id","closed_by") REFERENCES "public"."staff_members"("restaurant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_line_choices" ADD CONSTRAINT "order_line_choices_restaurant_id_order_line_id_order_lines_restaurant_id_id_fk" FOREIGN KEY ("restaurant_id","order_line_id") REFERENCES "public"."order_lines"("restaurant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_restaurant_id_order_id_orders_restaurant_id_id_fk" FOREIGN KEY ("restaurant_id","order_id") REFERENCES "public"."orders"("restaurant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_restaurant_id_cash_session_id_cash_sessions_restaurant_id_id_fk" FOREIGN KEY ("restaurant_id","cash_session_id") REFERENCES "public"."cash_sessions"("restaurant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_restaurant_id_device_id_devices_restaurant_id_id_fk" FOREIGN KEY ("restaurant_id","device_id") REFERENCES "public"."devices"("restaurant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_restaurant_id_staff_member_id_staff_members_restaurant_id_id_fk" FOREIGN KEY ("restaurant_id","staff_member_id") REFERENCES "public"."staff_members"("restaurant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_restaurant_id_order_id_orders_restaurant_id_id_fk" FOREIGN KEY ("restaurant_id","order_id") REFERENCES "public"."orders"("restaurant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_restaurant_id_staff_member_id_staff_members_restaurant_id_id_fk" FOREIGN KEY ("restaurant_id","staff_member_id") REFERENCES "public"."staff_members"("restaurant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipt_counters" ADD CONSTRAINT "receipt_counters_restaurant_id_device_id_devices_restaurant_id_id_fk" FOREIGN KEY ("restaurant_id","device_id") REFERENCES "public"."devices"("restaurant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_restaurant_id_restaurants_id_fk" FOREIGN KEY ("restaurant_id") REFERENCES "public"."restaurants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "processed_mutations" ADD CONSTRAINT "processed_mutations_restaurant_id_device_id_devices_restaurant_id_id_fk" FOREIGN KEY ("restaurant_id","device_id") REFERENCES "public"."devices"("restaurant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cash_movements_session_idx" ON "cash_movements" USING btree ("restaurant_id","cash_session_id");--> statement-breakpoint
CREATE INDEX "order_line_choices_line_idx" ON "order_line_choices" USING btree ("restaurant_id","order_line_id");--> statement-breakpoint
CREATE INDEX "order_lines_order_idx" ON "order_lines" USING btree ("restaurant_id","order_id");--> statement-breakpoint
CREATE INDEX "orders_session_idx" ON "orders" USING btree ("restaurant_id","cash_session_id");--> statement-breakpoint
CREATE INDEX "payments_order_idx" ON "payments" USING btree ("restaurant_id","order_id");--> statement-breakpoint
CREATE INDEX "audit_logs_tenant_date_idx" ON "audit_logs" USING btree ("restaurant_id","created_at");--> statement-breakpoint
CREATE INDEX "processed_mutations_device_idx" ON "processed_mutations" USING btree ("restaurant_id","device_id");