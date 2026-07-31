/*
# G.A Tech Manager - Core Schema

## Overview
Creates the complete data model for a technical service management system
(assistência técnica): clients, devices, service orders, inventory, catalog,
financial transactions, and technical tickets. All tables are owner-scoped to
the authenticated user (multi-tenant by user) with full CRUD RLS policies.

## New Tables
1. `clients` - Customer records (name, contact, document, address).
2. `devices` - Devices/appliances owned by clients (brand, model, serial).
3. `service_orders` - Work orders linking a client + device with status,
   diagnostics, costs, and financials.
4. `inventory_items` - Stock items (parts/supplies) with quantity and min stock.
5. `catalog_parts` - Technical catalog of reusable parts (reference data).
6. `transactions` - Financial entries (revenue/expense) tied to service orders
   or standalone.
7. `notifications` - In-app notification feed for the owner.
8. `tech_tickets` - Internal technical support tickets (Central Técnica).

## Security
- RLS enabled on every table.
- Each table has owner_id defaulting to auth.uid() and four CRUD policies
  scoped to authenticated owners (select/insert/update/delete).
- Owner column is NOT NULL DEFAULT auth.uid() so inserts that omit owner_id
  still satisfy WITH CHECK.

## Notes
1. status enums use TEXT with CHECK constraints to stay flexible.
2. All monetary columns are numeric(12,2).
3. created_at/updated_at default to now().
4. Indexes added on owner_id and common filter columns.
*/

-- Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =========================
-- clients
-- =========================
CREATE TABLE IF NOT EXISTS clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text,
  phone text,
  document text,
  address text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_clients_owner ON clients(owner_id);
CREATE INDEX IF NOT EXISTS idx_clients_name ON clients(name);

DROP POLICY IF EXISTS "select_own_clients" ON clients;
CREATE POLICY "select_own_clients" ON clients FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_clients" ON clients;
CREATE POLICY "insert_own_clients" ON clients FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_clients" ON clients;
CREATE POLICY "update_own_clients" ON clients FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_clients" ON clients;
CREATE POLICY "delete_own_clients" ON clients FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- devices
-- =========================
CREATE TABLE IF NOT EXISTS devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id uuid REFERENCES clients(id) ON DELETE SET NULL,
  type text NOT NULL,
  brand text,
  model text,
  serial text,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE devices ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_devices_owner ON devices(owner_id);
CREATE INDEX IF NOT EXISTS idx_devices_client ON devices(client_id);

DROP POLICY IF EXISTS "select_own_devices" ON devices;
CREATE POLICY "select_own_devices" ON devices FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_devices" ON devices;
CREATE POLICY "insert_own_devices" ON devices FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_devices" ON devices;
CREATE POLICY "update_own_devices" ON devices FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_devices" ON devices;
CREATE POLICY "delete_own_devices" ON devices FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- service_orders
-- =========================
CREATE TABLE IF NOT EXISTS service_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  number text NOT NULL,
  client_id uuid REFERENCES clients(id) ON DELETE SET NULL,
  device_id uuid REFERENCES devices(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'recebido'
    CHECK (status IN ('recebido','diagnostico','aguardando_aprovacao','aguardando_peca','em_reparo','em_testes','pronto','entregue','cancelada')),
  priority text NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('baixa','normal','alta','urgente')),
  problem_reported text,
  diagnosis text,
  service_description text,
  labor_cost numeric(12,2) NOT NULL DEFAULT 0,
  parts_cost numeric(12,2) NOT NULL DEFAULT 0,
  total_cost numeric(12,2) NOT NULL DEFAULT 0,
  received_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  completed_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE service_orders ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_service_orders_owner ON service_orders(owner_id);
CREATE INDEX IF NOT EXISTS idx_service_orders_status ON service_orders(status);
CREATE INDEX IF NOT EXISTS idx_service_orders_client ON service_orders(client_id);
CREATE INDEX IF NOT EXISTS idx_service_orders_number ON service_orders(number);

DROP POLICY IF EXISTS "select_own_service_orders" ON service_orders;
CREATE POLICY "select_own_service_orders" ON service_orders FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_service_orders" ON service_orders;
CREATE POLICY "insert_own_service_orders" ON service_orders FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_service_orders" ON service_orders;
CREATE POLICY "update_own_service_orders" ON service_orders FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_service_orders" ON service_orders;
CREATE POLICY "delete_own_service_orders" ON service_orders FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- inventory_items
-- =========================
CREATE TABLE IF NOT EXISTS inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  sku text NOT NULL,
  name text NOT NULL,
  category text,
  quantity integer NOT NULL DEFAULT 0,
  min_stock integer NOT NULL DEFAULT 0,
  unit_cost numeric(12,2) NOT NULL DEFAULT 0,
  location text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE inventory_items ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_inventory_owner ON inventory_items(owner_id);
CREATE INDEX IF NOT EXISTS idx_inventory_name ON inventory_items(name);

DROP POLICY IF EXISTS "select_own_inventory" ON inventory_items;
CREATE POLICY "select_own_inventory" ON inventory_items FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_inventory" ON inventory_items;
CREATE POLICY "insert_own_inventory" ON inventory_items FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_inventory" ON inventory_items;
CREATE POLICY "update_own_inventory" ON inventory_items FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_inventory" ON inventory_items;
CREATE POLICY "delete_own_inventory" ON inventory_items FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- catalog_parts
-- =========================
CREATE TABLE IF NOT EXISTS catalog_parts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  part_number text NOT NULL,
  name text NOT NULL,
  brand text,
  category text,
  compatibility text,
  reference_price numeric(12,2) NOT NULL DEFAULT 0,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE catalog_parts ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_catalog_owner ON catalog_parts(owner_id);
CREATE INDEX IF NOT EXISTS idx_catalog_name ON catalog_parts(name);

DROP POLICY IF EXISTS "select_own_catalog" ON catalog_parts;
CREATE POLICY "select_own_catalog" ON catalog_parts FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_catalog" ON catalog_parts;
CREATE POLICY "insert_own_catalog" ON catalog_parts FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_catalog" ON catalog_parts;
CREATE POLICY "update_own_catalog" ON catalog_parts FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_catalog" ON catalog_parts;
CREATE POLICY "delete_own_catalog" ON catalog_parts FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- transactions
-- =========================
CREATE TABLE IF NOT EXISTS transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('receita','despesa')),
  category text,
  description text NOT NULL,
  amount numeric(12,2) NOT NULL DEFAULT 0,
  service_order_id uuid REFERENCES service_orders(id) ON DELETE SET NULL,
  transaction_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_transactions_owner ON transactions(owner_id);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(transaction_date);
CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions(type);

DROP POLICY IF EXISTS "select_own_transactions" ON transactions;
CREATE POLICY "select_own_transactions" ON transactions FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_transactions" ON transactions;
CREATE POLICY "insert_own_transactions" ON transactions FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_transactions" ON transactions;
CREATE POLICY "update_own_transactions" ON transactions FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_transactions" ON transactions;
CREATE POLICY "delete_own_transactions" ON transactions FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- notifications
-- =========================
CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text,
  type text NOT NULL DEFAULT 'info'
    CHECK (type IN ('info','success','warning','error')),
  read boolean NOT NULL DEFAULT false,
  link text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_notifications_owner ON notifications(owner_id);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(read);

DROP POLICY IF EXISTS "select_own_notifications" ON notifications;
CREATE POLICY "select_own_notifications" ON notifications FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_notifications" ON notifications;
CREATE POLICY "insert_own_notifications" ON notifications FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_notifications" ON notifications;
CREATE POLICY "update_own_notifications" ON notifications FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_notifications" ON notifications;
CREATE POLICY "delete_own_notifications" ON notifications FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- tech_tickets
-- =========================
CREATE TABLE IF NOT EXISTS tech_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  number text NOT NULL,
  subject text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'aberto'
    CHECK (status IN ('aberto','em_andamento','aguardando_resposta','resolvido','fechado')),
  priority text NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('baixa','normal','alta','urgente')),
  category text,
  assigned_to text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE tech_tickets ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_tech_tickets_owner ON tech_tickets(owner_id);
CREATE INDEX IF NOT EXISTS idx_tech_tickets_status ON tech_tickets(status);

DROP POLICY IF EXISTS "select_own_tech_tickets" ON tech_tickets;
CREATE POLICY "select_own_tech_tickets" ON tech_tickets FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_tech_tickets" ON tech_tickets;
CREATE POLICY "insert_own_tech_tickets" ON tech_tickets FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_tech_tickets" ON tech_tickets;
CREATE POLICY "update_own_tech_tickets" ON tech_tickets FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_tech_tickets" ON tech_tickets;
CREATE POLICY "delete_own_tech_tickets" ON tech_tickets FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- updated_at trigger function
-- =========================
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_clients_updated ON clients;
CREATE TRIGGER trg_clients_updated BEFORE UPDATE ON clients
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_devices_updated ON devices;
CREATE TRIGGER trg_devices_updated BEFORE UPDATE ON devices
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_service_orders_updated ON service_orders;
CREATE TRIGGER trg_service_orders_updated BEFORE UPDATE ON service_orders
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_inventory_updated ON inventory_items;
CREATE TRIGGER trg_inventory_updated BEFORE UPDATE ON inventory_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_catalog_updated ON catalog_parts;
CREATE TRIGGER trg_catalog_updated BEFORE UPDATE ON catalog_parts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_transactions_updated ON transactions;
CREATE TRIGGER trg_transactions_updated BEFORE UPDATE ON transactions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_tech_tickets_updated ON tech_tickets;
CREATE TRIGGER trg_tech_tickets_updated BEFORE UPDATE ON tech_tickets
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
