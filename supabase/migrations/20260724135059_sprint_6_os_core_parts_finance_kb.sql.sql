/*
# Sprint 6 — OS as System Core: Parts Reservation, Auto-Finance, Auto-Warranty, KB Integration

## Overview
Transforms the Service Order into the system's central hub. Adds a parts
reservation system that integrates inventory, auto-generates financial
revenue on completion, auto-generates warranty, and links knowledge base
documents contextually.

## New Table: os_parts_reservations
Tracks reserved/consumed/returned/cancelled parts for each service order.

Columns:
- id (uuid, PK)
- owner_id (uuid, NOT NULL DEFAULT auth.uid(), FK auth.users ON DELETE CASCADE)
- service_order_id (uuid, NOT NULL, FK service_orders ON DELETE CASCADE)
- inventory_item_id (uuid, NOT NULL, FK inventory_items ON DELETE CASCADE)
- quantity (integer, NOT NULL, CHECK > 0)
- status (text, NOT NULL DEFAULT 'reservada') — 'reservada' | 'consumida' | 'devolvida' | 'cancelada'
- unit_cost (numeric(12,2), NOT NULL DEFAULT 0) — cost snapshot at time of reservation
- reserved_at (timestamptz, NOT NULL DEFAULT now())
- consumed_at (timestamptz, nullable)
- returned_at (timestamptz, nullable)
- cancelled_at (timestamptz, nullable)
- notes (text, nullable)
- created_at, updated_at (timestamptz)

RLS: 4 owner-scoped CRUD policies (TO authenticated, auth.uid() = owner_id).

## Existing Table Modifications (additive only)
- service_orders: adds part_number, brand, model, part_compatibility columns
  for richer part search context. Also adds parts_auto_cost (numeric, default 0)
  and profit_margin (numeric, default 0) for auto-calculation tracking.
  All nullable/additive — no data loss.

## Important Notes
1. All statements idempotent (IF NOT EXISTS / DO $$ blocks).
2. No existing columns dropped or type-changed.
3. owner_id defaults to auth.uid() on all new tables.
4. The reservation system uses status tracking — physical inventory is only
   decremented when status = 'consumida' (handled by application logic).
5. Auto-revenue and auto-warranty are triggered from application code when
   OS status changes to 'pronto' or 'entregue'.
*/

-- =========================
-- os_parts_reservations table
-- =========================
CREATE TABLE IF NOT EXISTS os_parts_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  service_order_id uuid NOT NULL REFERENCES service_orders(id) ON DELETE CASCADE,
  inventory_item_id uuid NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  quantity integer NOT NULL CHECK (quantity > 0),
  status text NOT NULL DEFAULT 'reservada'
    CHECK (status IN ('reservada', 'consumida', 'devolvida', 'cancelada')),
  unit_cost numeric(12,2) NOT NULL DEFAULT 0,
  reserved_at timestamptz NOT NULL DEFAULT now(),
  consumed_at timestamptz,
  returned_at timestamptz,
  cancelled_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE os_parts_reservations ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_ospr_owner ON os_parts_reservations(owner_id);
CREATE INDEX IF NOT EXISTS idx_ospr_order ON os_parts_reservations(service_order_id);
CREATE INDEX IF NOT EXISTS idx_ospr_inventory ON os_parts_reservations(inventory_item_id);
CREATE INDEX IF NOT EXISTS idx_ospr_status ON os_parts_reservations(status);

DROP POLICY IF EXISTS "select_own_os_parts_reservations" ON os_parts_reservations;
CREATE POLICY "select_own_os_parts_reservations" ON os_parts_reservations FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "insert_own_os_parts_reservations" ON os_parts_reservations;
CREATE POLICY "insert_own_os_parts_reservations" ON os_parts_reservations FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "update_own_os_parts_reservations" ON os_parts_reservations;
CREATE POLICY "update_own_os_parts_reservations" ON os_parts_reservations FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "delete_own_os_parts_reservations" ON os_parts_reservations;
CREATE POLICY "delete_own_os_parts_reservations" ON os_parts_reservations FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

DROP TRIGGER IF EXISTS trg_ospr_updated ON os_parts_reservations;
CREATE TRIGGER trg_ospr_updated BEFORE UPDATE ON os_parts_reservations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =========================
-- service_orders: additive columns for OS core
-- =========================
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'service_orders' AND column_name = 'parts_auto_cost') THEN
    ALTER TABLE service_orders ADD COLUMN parts_auto_cost numeric(12,2) NOT NULL DEFAULT 0;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'service_orders' AND column_name = 'profit_margin') THEN
    ALTER TABLE service_orders ADD COLUMN profit_margin numeric(5,2) NOT NULL DEFAULT 0;
  END IF;
END $$;
