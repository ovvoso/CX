-- Migration écrite à la main (docs/04-base-de-donnees.md, docs/06-securite.md).
-- 1. Isolation par restaurant : Row-Level Security sur toutes les tables, forcée même pour
--    le propriétaire des tables. Le restaurant courant est fixé par transaction :
--    SELECT set_config('app.restaurant_id', '<uuid>', true);
-- 2. Immuabilité : paiements, mouvements de caisse, journal d'audit et mutations traitées ne
--    sont jamais modifiés ni supprimés ; une commande payée ou annulée est figée.

CREATE FUNCTION cx_current_restaurant() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.restaurant_id', true), '')::uuid $$;
--> statement-breakpoint
ALTER TABLE "restaurants" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "restaurants" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "restaurants_tenant_isolation" ON "restaurants"
  USING (restaurant_id = cx_current_restaurant())
  WITH CHECK (restaurant_id = cx_current_restaurant());
--> statement-breakpoint
ALTER TABLE "devices" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "devices" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "devices_tenant_isolation" ON "devices"
  USING (restaurant_id = cx_current_restaurant())
  WITH CHECK (restaurant_id = cx_current_restaurant());
--> statement-breakpoint
ALTER TABLE "staff_members" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "staff_members" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "staff_members_tenant_isolation" ON "staff_members"
  USING (restaurant_id = cx_current_restaurant())
  WITH CHECK (restaurant_id = cx_current_restaurant());
--> statement-breakpoint
ALTER TABLE "categories" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "categories" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "categories_tenant_isolation" ON "categories"
  USING (restaurant_id = cx_current_restaurant())
  WITH CHECK (restaurant_id = cx_current_restaurant());
--> statement-breakpoint
ALTER TABLE "products" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "products" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "products_tenant_isolation" ON "products"
  USING (restaurant_id = cx_current_restaurant())
  WITH CHECK (restaurant_id = cx_current_restaurant());
--> statement-breakpoint
ALTER TABLE "product_options" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "product_options" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "product_options_tenant_isolation" ON "product_options"
  USING (restaurant_id = cx_current_restaurant())
  WITH CHECK (restaurant_id = cx_current_restaurant());
--> statement-breakpoint
ALTER TABLE "option_choices" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "option_choices" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "option_choices_tenant_isolation" ON "option_choices"
  USING (restaurant_id = cx_current_restaurant())
  WITH CHECK (restaurant_id = cx_current_restaurant());
--> statement-breakpoint
ALTER TABLE "cash_sessions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "cash_sessions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "cash_sessions_tenant_isolation" ON "cash_sessions"
  USING (restaurant_id = cx_current_restaurant())
  WITH CHECK (restaurant_id = cx_current_restaurant());
--> statement-breakpoint
ALTER TABLE "cash_movements" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "cash_movements" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "cash_movements_tenant_isolation" ON "cash_movements"
  USING (restaurant_id = cx_current_restaurant())
  WITH CHECK (restaurant_id = cx_current_restaurant());
--> statement-breakpoint
ALTER TABLE "orders" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "orders" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "orders_tenant_isolation" ON "orders"
  USING (restaurant_id = cx_current_restaurant())
  WITH CHECK (restaurant_id = cx_current_restaurant());
--> statement-breakpoint
ALTER TABLE "order_lines" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "order_lines" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "order_lines_tenant_isolation" ON "order_lines"
  USING (restaurant_id = cx_current_restaurant())
  WITH CHECK (restaurant_id = cx_current_restaurant());
--> statement-breakpoint
ALTER TABLE "order_line_choices" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "order_line_choices" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "order_line_choices_tenant_isolation" ON "order_line_choices"
  USING (restaurant_id = cx_current_restaurant())
  WITH CHECK (restaurant_id = cx_current_restaurant());
--> statement-breakpoint
ALTER TABLE "payments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "payments" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "payments_tenant_isolation" ON "payments"
  USING (restaurant_id = cx_current_restaurant())
  WITH CHECK (restaurant_id = cx_current_restaurant());
--> statement-breakpoint
ALTER TABLE "receipt_counters" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "receipt_counters" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "receipt_counters_tenant_isolation" ON "receipt_counters"
  USING (restaurant_id = cx_current_restaurant())
  WITH CHECK (restaurant_id = cx_current_restaurant());
--> statement-breakpoint
ALTER TABLE "processed_mutations" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "processed_mutations" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "processed_mutations_tenant_isolation" ON "processed_mutations"
  USING (restaurant_id = cx_current_restaurant())
  WITH CHECK (restaurant_id = cx_current_restaurant());
--> statement-breakpoint
ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "audit_logs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "audit_logs_tenant_isolation" ON "audit_logs"
  USING (restaurant_id = cx_current_restaurant())
  WITH CHECK (restaurant_id = cx_current_restaurant());
--> statement-breakpoint
CREATE FUNCTION cx_forbid_change() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  RAISE EXCEPTION 'IMMUTABLE_RECORD: % est en ajout seul (% interdit)', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'P0001';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "payments_immutable" BEFORE UPDATE OR DELETE ON "payments"
  FOR EACH ROW EXECUTE FUNCTION cx_forbid_change();
--> statement-breakpoint
CREATE TRIGGER "cash_movements_immutable" BEFORE UPDATE OR DELETE ON "cash_movements"
  FOR EACH ROW EXECUTE FUNCTION cx_forbid_change();
--> statement-breakpoint
CREATE TRIGGER "audit_logs_immutable" BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION cx_forbid_change();
--> statement-breakpoint
CREATE TRIGGER "processed_mutations_immutable" BEFORE UPDATE OR DELETE ON "processed_mutations"
  FOR EACH ROW EXECUTE FUNCTION cx_forbid_change();
--> statement-breakpoint
CREATE TRIGGER "order_line_choices_immutable" BEFORE UPDATE OR DELETE ON "order_line_choices"
  FOR EACH ROW EXECUTE FUNCTION cx_forbid_change();
--> statement-breakpoint
CREATE FUNCTION cx_guard_settled_order() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  IF OLD.status <> 'open' THEN
    RAISE EXCEPTION 'ORDER_SETTLED: la commande % est figée (statut %)', OLD.id, OLD.status
      USING ERRCODE = 'P0001';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "orders_settled_guard" BEFORE UPDATE OR DELETE ON "orders"
  FOR EACH ROW EXECUTE FUNCTION cx_guard_settled_order();
--> statement-breakpoint
CREATE FUNCTION cx_guard_order_lines() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
DECLARE
  parent_status order_status;
BEGIN
  SELECT status INTO parent_status FROM orders
    WHERE restaurant_id = COALESCE(NEW.restaurant_id, OLD.restaurant_id)
      AND id = COALESCE(NEW.order_id, OLD.order_id);
  IF parent_status IS DISTINCT FROM 'open' THEN
    RAISE EXCEPTION 'ORDER_SETTLED: les lignes d''une commande figée ne changent plus'
      USING ERRCODE = 'P0001';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "order_lines_settled_guard" BEFORE INSERT OR UPDATE OR DELETE ON "order_lines"
  FOR EACH ROW EXECUTE FUNCTION cx_guard_order_lines();
