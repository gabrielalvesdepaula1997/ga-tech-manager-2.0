/*
# G.A Tech Manager - Schema Extension: Reference & Catalog Tables

## Overview
First of three extensions to the G.A Tech Manager schema. Introduces device
brand/model catalogs, supplier records, part categories, inventory locations
(drawers), payment methods, and a knowledge-base article store. These are
foundation tables that later migrations reference via foreign keys.

## New Tables (8)
1. `device_brands` — Catalog of device brands (e.g. Samsung, Apple) with
   optional logo and country of origin.
2. `device_models` — Catalog of device models, linked to a brand. Stores
   type, release year, and a JSONB specs field.
3. `device_accessories` — Accessories compatible with brands/models
   (chargers, cases, cables, etc.).
4. `suppliers` — Vendor/supplier records with contact details.
5. `part_categories` — Hierarchical categories for catalog parts
   (self-referencing parent_id).
6. `inventory_locations` — Physical storage locations (gavetas/drawers),
   self-referencing for nested locations.
7. `payment_methods` — Payment method definitions (cash, card, PIX, etc.).
8. `knowledge_articles` — Knowledge-base articles for Central Técnica with
   rich text content, tags, and view counter.

## Existing Table Modifications (additive, nullable FKs)
- `devices.brand_id` → nullable FK to `device_brands(id)`.
- `devices.model_id` → nullable FK to `device_models(id)`.
- `catalog_parts.category_id` → nullable FK to `part_categories(id)`.
- `inventory_items.location_id` → nullable FK to `inventory_locations(id)`.
- `inventory_items.supplier_id` → nullable FK to `suppliers(id)`.
- `transactions.payment_method_id` → nullable FK to `payment_methods(id)`.
  All additions are nullable so existing inserts are unaffected.

## Security
- RLS enabled on every new table.
- Each table has owner_id NOT NULL DEFAULT auth.uid() with four CRUD policies
  (select/insert/update/delete) scoped to authenticated owners.
- updated_at triggers added to tables with an updated_at column.

## Notes
1. All new columns added to existing tables are nullable — zero breaking change.
2. Indexes created on owner_id and key foreign-key / filter columns.
3. Self-referencing FKs (part_categories.parent_id, inventory_locations.parent_id)
   use ON DELETE SET NULL to avoid circular cascade issues.
*/

-- =========================
-- device_brands
-- =========================
CREATE TABLE IF NOT EXISTS device_brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  logo_url text,
  country text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE device_brands ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_device_brands_owner ON device_brands(owner_id);
CREATE INDEX IF NOT EXISTS idx_device_brands_name ON device_brands(name);

DROP POLICY IF EXISTS "select_own_device_brands" ON device_brands;
CREATE POLICY "select_own_device_brands" ON device_brands FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_device_brands" ON device_brands;
CREATE POLICY "insert_own_device_brands" ON device_brands FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_device_brands" ON device_brands;
CREATE POLICY "update_own_device_brands" ON device_brands FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_device_brands" ON device_brands;
CREATE POLICY "delete_own_device_brands" ON device_brands FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- device_models
-- =========================
CREATE TABLE IF NOT EXISTS device_models (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_id uuid REFERENCES device_brands(id) ON DELETE SET NULL,
  name text NOT NULL,
  type text,
  release_year integer,
  specs jsonb,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE device_models ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_device_models_owner ON device_models(owner_id);
CREATE INDEX IF NOT EXISTS idx_device_models_brand ON device_models(brand_id);
CREATE INDEX IF NOT EXISTS idx_device_models_name ON device_models(name);

DROP POLICY IF EXISTS "select_own_device_models" ON device_models;
CREATE POLICY "select_own_device_models" ON device_models FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_device_models" ON device_models;
CREATE POLICY "insert_own_device_models" ON device_models FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_device_models" ON device_models;
CREATE POLICY "update_own_device_models" ON device_models FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_device_models" ON device_models;
CREATE POLICY "delete_own_device_models" ON device_models FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- device_accessories
-- =========================
CREATE TABLE IF NOT EXISTS device_accessories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_id uuid REFERENCES device_brands(id) ON DELETE SET NULL,
  model_id uuid REFERENCES device_models(id) ON DELETE SET NULL,
  name text NOT NULL,
  type text,
  price numeric(12,2) NOT NULL DEFAULT 0,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE device_accessories ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_device_accessories_owner ON device_accessories(owner_id);
CREATE INDEX IF NOT EXISTS idx_device_accessories_brand ON device_accessories(brand_id);
CREATE INDEX IF NOT EXISTS idx_device_accessories_model ON device_accessories(model_id);

DROP POLICY IF EXISTS "select_own_device_accessories" ON device_accessories;
CREATE POLICY "select_own_device_accessories" ON device_accessories FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_device_accessories" ON device_accessories;
CREATE POLICY "insert_own_device_accessories" ON device_accessories FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_device_accessories" ON device_accessories;
CREATE POLICY "update_own_device_accessories" ON device_accessories FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_device_accessories" ON device_accessories;
CREATE POLICY "delete_own_device_accessories" ON device_accessories FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- suppliers
-- =========================
CREATE TABLE IF NOT EXISTS suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  contact_name text,
  email text,
  phone text,
  document text,
  address text,
  notes text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_suppliers_owner ON suppliers(owner_id);
CREATE INDEX IF NOT EXISTS idx_suppliers_name ON suppliers(name);

DROP POLICY IF EXISTS "select_own_suppliers" ON suppliers;
CREATE POLICY "select_own_suppliers" ON suppliers FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_suppliers" ON suppliers;
CREATE POLICY "insert_own_suppliers" ON suppliers FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_suppliers" ON suppliers;
CREATE POLICY "update_own_suppliers" ON suppliers FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_suppliers" ON suppliers;
CREATE POLICY "delete_own_suppliers" ON suppliers FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- part_categories
-- =========================
CREATE TABLE IF NOT EXISTS part_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES part_categories(id) ON DELETE SET NULL,
  name text NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE part_categories ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_part_categories_owner ON part_categories(owner_id);
CREATE INDEX IF NOT EXISTS idx_part_categories_parent ON part_categories(parent_id);

DROP POLICY IF EXISTS "select_own_part_categories" ON part_categories;
CREATE POLICY "select_own_part_categories" ON part_categories FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_part_categories" ON part_categories;
CREATE POLICY "insert_own_part_categories" ON part_categories FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_part_categories" ON part_categories;
CREATE POLICY "update_own_part_categories" ON part_categories FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_part_categories" ON part_categories;
CREATE POLICY "delete_own_part_categories" ON part_categories FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- inventory_locations
-- =========================
CREATE TABLE IF NOT EXISTS inventory_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES inventory_locations(id) ON DELETE SET NULL,
  name text NOT NULL,
  code text,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE inventory_locations ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_inventory_locations_owner ON inventory_locations(owner_id);
CREATE INDEX IF NOT EXISTS idx_inventory_locations_parent ON inventory_locations(parent_id);
CREATE INDEX IF NOT EXISTS idx_inventory_locations_code ON inventory_locations(code);

DROP POLICY IF EXISTS "select_own_inventory_locations" ON inventory_locations;
CREATE POLICY "select_own_inventory_locations" ON inventory_locations FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_inventory_locations" ON inventory_locations;
CREATE POLICY "insert_own_inventory_locations" ON inventory_locations FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_inventory_locations" ON inventory_locations;
CREATE POLICY "update_own_inventory_locations" ON inventory_locations FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_inventory_locations" ON inventory_locations;
CREATE POLICY "delete_own_inventory_locations" ON inventory_locations FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- payment_methods
-- =========================
CREATE TABLE IF NOT EXISTS payment_methods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  type text NOT NULL DEFAULT 'dinheiro'
    CHECK (type IN ('dinheiro','cartao_credito','cartao_debito','pix','transferencia','boleto','outro')),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE payment_methods ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_payment_methods_owner ON payment_methods(owner_id);
CREATE INDEX IF NOT EXISTS idx_payment_methods_type ON payment_methods(type);

DROP POLICY IF EXISTS "select_own_payment_methods" ON payment_methods;
CREATE POLICY "select_own_payment_methods" ON payment_methods FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_payment_methods" ON payment_methods;
CREATE POLICY "insert_own_payment_methods" ON payment_methods FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_payment_methods" ON payment_methods;
CREATE POLICY "update_own_payment_methods" ON payment_methods FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_payment_methods" ON payment_methods;
CREATE POLICY "delete_own_payment_methods" ON payment_methods FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- knowledge_articles
-- =========================
CREATE TABLE IF NOT EXISTS knowledge_articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  slug text,
  content text,
  category text,
  tags text[] DEFAULT '{}',
  status text NOT NULL DEFAULT 'rascunho'
    CHECK (status IN ('rascunho','publicado','arquivado')),
  views integer NOT NULL DEFAULT 0,
  author text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE knowledge_articles ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_knowledge_articles_owner ON knowledge_articles(owner_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_articles_status ON knowledge_articles(status);
CREATE INDEX IF NOT EXISTS idx_knowledge_articles_category ON knowledge_articles(category);
CREATE INDEX IF NOT EXISTS idx_knowledge_articles_slug ON knowledge_articles(slug);

DROP POLICY IF EXISTS "select_own_knowledge_articles" ON knowledge_articles;
CREATE POLICY "select_own_knowledge_articles" ON knowledge_articles FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_knowledge_articles" ON knowledge_articles;
CREATE POLICY "insert_own_knowledge_articles" ON knowledge_articles FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_knowledge_articles" ON knowledge_articles;
CREATE POLICY "update_own_knowledge_articles" ON knowledge_articles FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_knowledge_articles" ON knowledge_articles;
CREATE POLICY "delete_own_knowledge_articles" ON knowledge_articles FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- updated_at triggers for new tables
-- =========================
DROP TRIGGER IF EXISTS trg_device_brands_updated ON device_brands;
CREATE TRIGGER trg_device_brands_updated BEFORE UPDATE ON device_brands
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_device_models_updated ON device_models;
CREATE TRIGGER trg_device_models_updated BEFORE UPDATE ON device_models
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_device_accessories_updated ON device_accessories;
CREATE TRIGGER trg_device_accessories_updated BEFORE UPDATE ON device_accessories
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_suppliers_updated ON suppliers;
CREATE TRIGGER trg_suppliers_updated BEFORE UPDATE ON suppliers
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_part_categories_updated ON part_categories;
CREATE TRIGGER trg_part_categories_updated BEFORE UPDATE ON part_categories
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_inventory_locations_updated ON inventory_locations;
CREATE TRIGGER trg_inventory_locations_updated BEFORE UPDATE ON inventory_locations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_payment_methods_updated ON payment_methods;
CREATE TRIGGER trg_payment_methods_updated BEFORE UPDATE ON payment_methods
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_knowledge_articles_updated ON knowledge_articles;
CREATE TRIGGER trg_knowledge_articles_updated BEFORE UPDATE ON knowledge_articles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =========================
-- Additive nullable FKs to existing tables
-- =========================
ALTER TABLE devices ADD COLUMN IF NOT EXISTS brand_id uuid REFERENCES device_brands(id) ON DELETE SET NULL;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS model_id uuid REFERENCES device_models(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_devices_brand ON devices(brand_id);
CREATE INDEX IF NOT EXISTS idx_devices_model ON devices(model_id);

ALTER TABLE catalog_parts ADD COLUMN IF NOT EXISTS category_id uuid REFERENCES part_categories(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_catalog_parts_category ON catalog_parts(category_id);

ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS location_id uuid REFERENCES inventory_locations(id) ON DELETE SET NULL;
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS supplier_id uuid REFERENCES suppliers(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_inventory_location ON inventory_items(location_id);
CREATE INDEX IF NOT EXISTS idx_inventory_supplier ON inventory_items(supplier_id);

ALTER TABLE transactions ADD COLUMN IF NOT EXISTS payment_method_id uuid REFERENCES payment_methods(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_transactions_payment_method ON transactions(payment_method_id);
