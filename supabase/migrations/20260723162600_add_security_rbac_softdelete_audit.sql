/*
# G.A Tech Manager - Security & Access Control Schema

Creates user_profiles (RBAC), audit_logs, soft-delete columns on all data tables,
helper functions (get_user_role, is_owner, assign_first_user_as_owner), and
updates RLS policies to filter soft-deleted records.

Order: tables FIRST, then functions, then policies (functions reference tables).
*/

-- =========================
-- 1. user_profiles table
-- =========================
CREATE TABLE IF NOT EXISTS user_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'funcionario'
    CHECK (role IN ('owner','funcionario')),
  full_name text,
  active boolean NOT NULL DEFAULT true,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_user_profiles_user ON user_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_profiles_role ON user_profiles(role);
CREATE INDEX IF NOT EXISTS idx_user_profiles_active ON user_profiles(active);

-- updated_at trigger
DROP TRIGGER IF EXISTS trg_user_profiles_updated ON user_profiles;
CREATE TRIGGER trg_user_profiles_updated BEFORE UPDATE ON user_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =========================
-- 2. Helper functions (table now exists)
-- =========================
CREATE OR REPLACE FUNCTION public.get_user_role(p_user_id uuid)
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM user_profiles WHERE user_id = p_user_id LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM user_profiles
    WHERE user_id = auth.uid() AND role = 'owner'
  );
$$;

-- =========================
-- 3. Trigger: first user becomes OWNER
-- =========================
CREATE OR REPLACE FUNCTION public.assign_first_user_as_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  owner_exists boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM user_profiles WHERE role = 'owner' LIMIT 1
  ) INTO owner_exists;

  IF NOT owner_exists THEN
    NEW.role := 'owner';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_assign_first_owner ON user_profiles;
CREATE TRIGGER trg_assign_first_owner
  BEFORE INSERT ON user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.assign_first_user_as_owner();

-- =========================
-- 4. RLS policies for user_profiles
-- =========================
DROP POLICY IF EXISTS "select_user_profiles" ON user_profiles;
CREATE POLICY "select_user_profiles" ON user_profiles FOR SELECT
  TO authenticated USING (
    auth.uid() = user_id OR public.is_owner()
  );

DROP POLICY IF EXISTS "insert_user_profiles" ON user_profiles;
CREATE POLICY "insert_user_profiles" ON user_profiles FOR INSERT
  TO authenticated WITH CHECK (
    auth.uid() = user_id OR public.is_owner()
  );

DROP POLICY IF EXISTS "update_user_profiles" ON user_profiles;
CREATE POLICY "update_user_profiles" ON user_profiles FOR UPDATE
  TO authenticated USING (
    auth.uid() = user_id OR public.is_owner()
  ) WITH CHECK (
    auth.uid() = user_id OR public.is_owner()
  );

DROP POLICY IF EXISTS "delete_user_profiles" ON user_profiles;
CREATE POLICY "delete_user_profiles" ON user_profiles FOR DELETE
  TO authenticated USING (public.is_owner());

-- =========================
-- 5. audit_logs table
-- =========================
CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  user_email text,
  action text NOT NULL,
  module text NOT NULL,
  description text,
  entity_type text,
  entity_id text,
  ip_address text,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_module ON audit_logs(module);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at);

DROP POLICY IF EXISTS "select_audit_logs" ON audit_logs;
CREATE POLICY "select_audit_logs" ON audit_logs FOR SELECT
  TO authenticated USING (public.is_owner());

DROP POLICY IF EXISTS "insert_audit_logs" ON audit_logs;
CREATE POLICY "insert_audit_logs" ON audit_logs FOR INSERT
  TO authenticated WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "update_audit_logs" ON audit_logs;
CREATE POLICY "update_audit_logs" ON audit_logs FOR UPDATE
  TO authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "delete_audit_logs" ON audit_logs;
CREATE POLICY "delete_audit_logs" ON audit_logs FOR DELETE
  TO authenticated USING (public.is_owner());

-- =========================
-- 6. Soft-delete columns on all data tables
-- =========================
ALTER TABLE clients ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_clients_deleted ON clients(deleted_at);

ALTER TABLE devices ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_devices_deleted ON devices(deleted_at);

ALTER TABLE service_orders ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE service_orders ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_service_orders_deleted ON service_orders(deleted_at);

ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_inventory_deleted ON inventory_items(deleted_at);

ALTER TABLE catalog_parts ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE catalog_parts ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_catalog_deleted ON catalog_parts(deleted_at);

ALTER TABLE transactions ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_transactions_deleted ON transactions(deleted_at);

ALTER TABLE notifications ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE tech_tickets ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE tech_tickets ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_tech_tickets_deleted ON tech_tickets(deleted_at);

ALTER TABLE device_brands ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE device_brands ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE device_models ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE device_models ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE device_accessories ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE device_accessories ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE part_categories ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE part_categories ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE inventory_locations ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE inventory_locations ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE payment_methods ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE payment_methods ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE knowledge_articles ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE knowledge_articles ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE part_compatibility ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE part_compatibility ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE part_quality ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE part_quality ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE part_tests ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE part_tests ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE firmwares ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE firmwares ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE binaries ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE binaries ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE procedures ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE procedures ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE service_order_photos ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE service_order_photos ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE service_order_checklists ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE service_order_checklists ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE cash_register ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE cash_register ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE expenses ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE revenues ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE revenues ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- =========================
-- 7. Update policies to exclude soft-deleted records
-- =========================

-- clients
DROP POLICY IF EXISTS "select_own_clients" ON clients;
CREATE POLICY "select_own_clients" ON clients FOR SELECT
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL);
DROP POLICY IF EXISTS "update_own_clients" ON clients;
CREATE POLICY "update_own_clients" ON clients FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL)
  WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_clients" ON clients;
CREATE POLICY "delete_own_clients" ON clients FOR DELETE
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL);

-- devices
DROP POLICY IF EXISTS "select_own_devices" ON devices;
CREATE POLICY "select_own_devices" ON devices FOR SELECT
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL);
DROP POLICY IF EXISTS "update_own_devices" ON devices;
CREATE POLICY "update_own_devices" ON devices FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL)
  WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_devices" ON devices;
CREATE POLICY "delete_own_devices" ON devices FOR DELETE
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL);

-- service_orders
DROP POLICY IF EXISTS "select_own_service_orders" ON service_orders;
CREATE POLICY "select_own_service_orders" ON service_orders FOR SELECT
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL);
DROP POLICY IF EXISTS "update_own_service_orders" ON service_orders;
CREATE POLICY "update_own_service_orders" ON service_orders FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL)
  WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_service_orders" ON service_orders;
CREATE POLICY "delete_own_service_orders" ON service_orders FOR DELETE
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL);

-- inventory_items
DROP POLICY IF EXISTS "select_own_inventory" ON inventory_items;
CREATE POLICY "select_own_inventory" ON inventory_items FOR SELECT
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL);
DROP POLICY IF EXISTS "update_own_inventory" ON inventory_items;
CREATE POLICY "update_own_inventory" ON inventory_items FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL)
  WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_inventory" ON inventory_items;
CREATE POLICY "delete_own_inventory" ON inventory_items FOR DELETE
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL);

-- catalog_parts
DROP POLICY IF EXISTS "select_own_catalog" ON catalog_parts;
CREATE POLICY "select_own_catalog" ON catalog_parts FOR SELECT
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL);
DROP POLICY IF EXISTS "update_own_catalog" ON catalog_parts;
CREATE POLICY "update_own_catalog" ON catalog_parts FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL)
  WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_catalog" ON catalog_parts;
CREATE POLICY "delete_own_catalog" ON catalog_parts FOR DELETE
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL);

-- transactions
DROP POLICY IF EXISTS "select_own_transactions" ON transactions;
CREATE POLICY "select_own_transactions" ON transactions FOR SELECT
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL);
DROP POLICY IF EXISTS "update_own_transactions" ON transactions;
CREATE POLICY "update_own_transactions" ON transactions FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL)
  WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_transactions" ON transactions;
CREATE POLICY "delete_own_transactions" ON transactions FOR DELETE
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL);

-- notifications
DROP POLICY IF EXISTS "select_own_notifications" ON notifications;
CREATE POLICY "select_own_notifications" ON notifications FOR SELECT
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL);
DROP POLICY IF EXISTS "update_own_notifications" ON notifications;
CREATE POLICY "update_own_notifications" ON notifications FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL)
  WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_notifications" ON notifications;
CREATE POLICY "delete_own_notifications" ON notifications FOR DELETE
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL);

-- tech_tickets
DROP POLICY IF EXISTS "select_own_tech_tickets" ON tech_tickets;
CREATE POLICY "select_own_tech_tickets" ON tech_tickets FOR SELECT
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL);
DROP POLICY IF EXISTS "update_own_tech_tickets" ON tech_tickets;
CREATE POLICY "update_own_tech_tickets" ON tech_tickets FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL)
  WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_tech_tickets" ON tech_tickets;
CREATE POLICY "delete_own_tech_tickets" ON tech_tickets FOR DELETE
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL);
