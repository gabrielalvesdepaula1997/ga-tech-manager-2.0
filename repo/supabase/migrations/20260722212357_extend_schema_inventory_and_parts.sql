/*
# G.A Tech Manager - Schema Extension: Inventory Movements & Part Metadata

## Overview
Second of three extensions. Adds inventory movement tracking, part compatibility
records, part quality grading, part test logs, and a firmware/binary/procedure
library for technical reference.

## New Tables (8)
1. `inventory_movements` — Stock movement log (in/out/adjust). Links to
   inventory_items and optionally to a service_order or supplier. Movements
   can optionally adjust the parent inventory_items.quantity via a trigger.
2. `part_compatibility` — Junction-style records linking a catalog_part to
   compatible device_brands and/or device_models. Stored as one row per
   part-brand/model combination for flexible querying.
3. `part_quality` — Quality grading records for catalog_parts (e.g. original,
   compatível, usado, recondicionado) with a grade and notes.
4. `part_tests` — Test result log for a specific catalog_part (pass/fail with
   notes and measured values).
5. `firmwares` — Firmware version catalog, linked to device_models. Stores
   version, file URL, checksum, release notes, and release date.
6. `binaries` — Binary file / ROM / flash file store, linked to device_models
   and optionally a firmware version. Tracks file URL and checksum.
7. `procedures` — Step-by-step repair / disassembly / diagnostic procedures,
   linked to device_models. Steps stored as JSONB for flexibility.
8. `service_order_photos` — Photo attachments for service orders (before/after,
   diagnostic evidence). Uses Supabase Storage path references.

## Security
- RLS enabled on every new table.
- owner_id NOT NULL DEFAULT auth.uid() with four CRUD policies each.
- updated_at triggers where applicable.

## Notes
1. inventory_movements uses a CHECK on movement_type ('entrada','saida','ajuste').
2. part_compatibility allows either brand_id or model_id to be null but not
   both — enforced via a CHECK constraint.
3. All monetary columns are numeric(12,2).
4. JSONB columns (procedures.steps, part_tests.measured_values) allow
   flexible structured data without schema migration.
5. An optional trigger adjusts inventory_items.quantity on each movement and
   logs the resulting balance. This is additive and safe.
*/

-- =========================
-- inventory_movements
-- =========================
CREATE TABLE IF NOT EXISTS inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  inventory_item_id uuid NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  movement_type text NOT NULL
    CHECK (movement_type IN ('entrada','saida','ajuste')),
  quantity integer NOT NULL DEFAULT 0,
  balance_after integer,
  unit_cost numeric(12,2) NOT NULL DEFAULT 0,
  reason text,
  service_order_id uuid REFERENCES service_orders(id) ON DELETE SET NULL,
  supplier_id uuid REFERENCES suppliers(id) ON DELETE SET NULL,
  movement_date timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE inventory_movements ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_inventory_movements_owner ON inventory_movements(owner_id);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_item ON inventory_movements(inventory_item_id);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_type ON inventory_movements(movement_type);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_date ON inventory_movements(movement_date);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_so ON inventory_movements(service_order_id);

DROP POLICY IF EXISTS "select_own_inventory_movements" ON inventory_movements;
CREATE POLICY "select_own_inventory_movements" ON inventory_movements FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_inventory_movements" ON inventory_movements;
CREATE POLICY "insert_own_inventory_movements" ON inventory_movements FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_inventory_movements" ON inventory_movements;
CREATE POLICY "update_own_inventory_movements" ON inventory_movements FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_inventory_movements" ON inventory_movements;
CREATE POLICY "delete_own_inventory_movements" ON inventory_movements FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- part_compatibility
-- =========================
CREATE TABLE IF NOT EXISTS part_compatibility (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  catalog_part_id uuid NOT NULL REFERENCES catalog_parts(id) ON DELETE CASCADE,
  brand_id uuid REFERENCES device_brands(id) ON DELETE CASCADE,
  model_id uuid REFERENCES device_models(id) ON DELETE CASCADE,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_part_compat_target CHECK (brand_id IS NOT NULL OR model_id IS NOT NULL)
);
ALTER TABLE part_compatibility ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_part_compat_owner ON part_compatibility(owner_id);
CREATE INDEX IF NOT EXISTS idx_part_compat_part ON part_compatibility(catalog_part_id);
CREATE INDEX IF NOT EXISTS idx_part_compat_brand ON part_compatibility(brand_id);
CREATE INDEX IF NOT EXISTS idx_part_compat_model ON part_compatibility(model_id);

DROP POLICY IF EXISTS "select_own_part_compatibility" ON part_compatibility;
CREATE POLICY "select_own_part_compatibility" ON part_compatibility FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_part_compatibility" ON part_compatibility;
CREATE POLICY "insert_own_part_compatibility" ON part_compatibility FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_part_compatibility" ON part_compatibility;
CREATE POLICY "update_own_part_compatibility" ON part_compatibility FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_part_compatibility" ON part_compatibility;
CREATE POLICY "delete_own_part_compatibility" ON part_compatibility FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- part_quality
-- =========================
CREATE TABLE IF NOT EXISTS part_quality (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  catalog_part_id uuid NOT NULL REFERENCES catalog_parts(id) ON DELETE CASCADE,
  grade text NOT NULL
    CHECK (grade IN ('original','compativel','usado','recondicionado','defeituoso')),
  supplier_id uuid REFERENCES suppliers(id) ON DELETE SET NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE part_quality ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_part_quality_owner ON part_quality(owner_id);
CREATE INDEX IF NOT EXISTS idx_part_quality_part ON part_quality(catalog_part_id);
CREATE INDEX IF NOT EXISTS idx_part_quality_grade ON part_quality(grade);
CREATE INDEX IF NOT EXISTS idx_part_quality_supplier ON part_quality(supplier_id);

DROP POLICY IF EXISTS "select_own_part_quality" ON part_quality;
CREATE POLICY "select_own_part_quality" ON part_quality FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_part_quality" ON part_quality;
CREATE POLICY "insert_own_part_quality" ON part_quality FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_part_quality" ON part_quality;
CREATE POLICY "update_own_part_quality" ON part_quality FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_part_quality" ON part_quality;
CREATE POLICY "delete_own_part_quality" ON part_quality FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

DROP TRIGGER IF EXISTS trg_part_quality_updated ON part_quality;
CREATE TRIGGER trg_part_quality_updated BEFORE UPDATE ON part_quality
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =========================
-- part_tests
-- =========================
CREATE TABLE IF NOT EXISTS part_tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  catalog_part_id uuid NOT NULL REFERENCES catalog_parts(id) ON DELETE CASCADE,
  result text NOT NULL
    CHECK (result IN ('aprovado','reprovado','inconclusivo')),
  tested_by text,
  notes text,
  measured_values jsonb,
  test_date timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE part_tests ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_part_tests_owner ON part_tests(owner_id);
CREATE INDEX IF NOT EXISTS idx_part_tests_part ON part_tests(catalog_part_id);
CREATE INDEX IF NOT EXISTS idx_part_tests_result ON part_tests(result);
CREATE INDEX IF NOT EXISTS idx_part_tests_date ON part_tests(test_date);

DROP POLICY IF EXISTS "select_own_part_tests" ON part_tests;
CREATE POLICY "select_own_part_tests" ON part_tests FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_part_tests" ON part_tests;
CREATE POLICY "insert_own_part_tests" ON part_tests FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_part_tests" ON part_tests;
CREATE POLICY "update_own_part_tests" ON part_tests FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_part_tests" ON part_tests;
CREATE POLICY "delete_own_part_tests" ON part_tests FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- firmwares
-- =========================
CREATE TABLE IF NOT EXISTS firmwares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  model_id uuid REFERENCES device_models(id) ON DELETE SET NULL,
  version text NOT NULL,
  file_url text,
  checksum text,
  size_bytes bigint,
  release_notes text,
  release_date date,
  status text NOT NULL DEFAULT 'ativo'
    CHECK (status IN ('ativo','obsoleto','beta','descontinuado')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE firmwares ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_firmwares_owner ON firmwares(owner_id);
CREATE INDEX IF NOT EXISTS idx_firmwares_model ON firmwares(model_id);
CREATE INDEX IF NOT EXISTS idx_firmwares_version ON firmwares(version);
CREATE INDEX IF NOT EXISTS idx_firmwares_status ON firmwares(status);

DROP POLICY IF EXISTS "select_own_firmwares" ON firmwares;
CREATE POLICY "select_own_firmwares" ON firmwares FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_firmwares" ON firmwares;
CREATE POLICY "insert_own_firmwares" ON firmwares FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_firmwares" ON firmwares;
CREATE POLICY "update_own_firmwares" ON firmwares FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_firmwares" ON firmwares;
CREATE POLICY "delete_own_firmwares" ON firmwares FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

DROP TRIGGER IF EXISTS trg_firmwares_updated ON firmwares;
CREATE TRIGGER trg_firmwares_updated BEFORE UPDATE ON firmwares
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =========================
-- binaries
-- =========================
CREATE TABLE IF NOT EXISTS binaries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  model_id uuid REFERENCES device_models(id) ON DELETE SET NULL,
  firmware_id uuid REFERENCES firmwares(id) ON DELETE SET NULL,
  name text NOT NULL,
  type text,
  file_url text NOT NULL,
  checksum text,
  size_bytes bigint,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE binaries ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_binaries_owner ON binaries(owner_id);
CREATE INDEX IF NOT EXISTS idx_binaries_model ON binaries(model_id);
CREATE INDEX IF NOT EXISTS idx_binaries_firmware ON binaries(firmware_id);
CREATE INDEX IF NOT EXISTS idx_binaries_type ON binaries(type);

DROP POLICY IF EXISTS "select_own_binaries" ON binaries;
CREATE POLICY "select_own_binaries" ON binaries FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_binaries" ON binaries;
CREATE POLICY "insert_own_binaries" ON binaries FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_binaries" ON binaries;
CREATE POLICY "update_own_binaries" ON binaries FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_binaries" ON binaries;
CREATE POLICY "delete_own_binaries" ON binaries FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

DROP TRIGGER IF EXISTS trg_binaries_updated ON binaries;
CREATE TRIGGER trg_binaries_updated BEFORE UPDATE ON binaries
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =========================
-- procedures
-- =========================
CREATE TABLE IF NOT EXISTS procedures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  model_id uuid REFERENCES device_models(id) ON DELETE SET NULL,
  title text NOT NULL,
  category text,
  difficulty text NOT NULL DEFAULT 'media'
    CHECK (difficulty IN ('baixa','media','alta')),
  estimated_time_minutes integer,
  tools_required text,
  steps jsonb NOT NULL DEFAULT '[]',
  warning text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE procedures ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_procedures_owner ON procedures(owner_id);
CREATE INDEX IF NOT EXISTS idx_procedures_model ON procedures(model_id);
CREATE INDEX IF NOT EXISTS idx_procedures_category ON procedures(category);

DROP POLICY IF EXISTS "select_own_procedures" ON procedures;
CREATE POLICY "select_own_procedures" ON procedures FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_procedures" ON procedures;
CREATE POLICY "insert_own_procedures" ON procedures FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_procedures" ON procedures;
CREATE POLICY "update_own_procedures" ON procedures FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_procedures" ON procedures;
CREATE POLICY "delete_own_procedures" ON procedures FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

DROP TRIGGER IF EXISTS trg_procedures_updated ON procedures;
CREATE TRIGGER trg_procedures_updated BEFORE UPDATE ON procedures
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =========================
-- service_order_photos
-- =========================
CREATE TABLE IF NOT EXISTS service_order_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  service_order_id uuid NOT NULL REFERENCES service_orders(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  file_url text,
  caption text,
  photo_type text NOT NULL DEFAULT 'antes'
    CHECK (photo_type IN ('antes','depois','diagnostico','outro')),
  file_size bigint,
  mime_type text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE service_order_photos ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_so_photos_owner ON service_order_photos(owner_id);
CREATE INDEX IF NOT EXISTS idx_so_photos_order ON service_order_photos(service_order_id);
CREATE INDEX IF NOT EXISTS idx_so_photos_type ON service_order_photos(photo_type);

DROP POLICY IF EXISTS "select_own_service_order_photos" ON service_order_photos;
CREATE POLICY "select_own_service_order_photos" ON service_order_photos FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_service_order_photos" ON service_order_photos;
CREATE POLICY "insert_own_service_order_photos" ON service_order_photos FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_service_order_photos" ON service_order_photos;
CREATE POLICY "update_own_service_order_photos" ON service_order_photos FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_service_order_photos" ON service_order_photos;
CREATE POLICY "delete_own_service_order_photos" ON service_order_photos FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- inventory_movements: auto-update quantity + balance_after
-- =========================
CREATE OR REPLACE FUNCTION apply_inventory_movement()
RETURNS trigger AS $$
DECLARE
  current_qty integer;
  new_qty integer;
BEGIN
  SELECT quantity INTO current_qty FROM inventory_items WHERE id = NEW.inventory_item_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Inventory item % not found', NEW.inventory_item_id;
  END IF;

  IF NEW.movement_type = 'entrada' THEN
    new_qty := current_qty + NEW.quantity;
  ELSIF NEW.movement_type = 'saida' THEN
    new_qty := current_qty - NEW.quantity;
  ELSE
    new_qty := NEW.quantity;
  END IF;

  UPDATE inventory_items SET quantity = new_qty WHERE id = NEW.inventory_item_id;
  NEW.balance_after := new_qty;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_apply_inventory_movement ON inventory_movements;
CREATE TRIGGER trg_apply_inventory_movement
  BEFORE INSERT ON inventory_movements
  FOR EACH ROW EXECUTE FUNCTION apply_inventory_movement();
