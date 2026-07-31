/*
# Sprint 5.4 — OS Integration: Device Location & Enhanced Timeline

## Overview
Adds device physical location tracking to service orders, enhances the
status-change trigger to record the actor email, and adds a trigger that
auto-logs device location changes into the service_order_history table.

## Existing Table Modifications (additive only)

### service_orders
- device_location (text, nullable, default NULL) — physical location of the
  device within the shop (Recepção, Bancada 1, Laboratório, etc.)

### service_order_history
- actor column already exists; the status trigger is updated to populate it
  with the acting user's email from auth.users.

## Trigger Changes
1. log_service_order_status_change() — replaced to also record actor email.
2. log_service_order_location_change() — new AFTER UPDATE trigger that logs
   device_location changes into service_order_history.

## Important Notes
1. All statements idempotent (IF NOT EXISTS / DO $$ blocks / DROP IF EXISTS).
2. No existing columns dropped or type-changed.
3. The location trigger compares OLD.device_location vs NEW.device_location.
4. Both triggers only fire on actual field changes, avoiding noise.
*/

-- =========================
-- service_orders: device_location column
-- =========================
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'service_orders' AND column_name = 'device_location') THEN
    ALTER TABLE service_orders ADD COLUMN device_location text;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_service_orders_device_location
  ON service_orders(device_location);

-- =========================
-- Enhanced status change trigger (records actor email)
-- =========================
CREATE OR REPLACE FUNCTION log_service_order_status_change()
RETURNS trigger AS $$
DECLARE
  v_actor text;
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    SELECT email INTO v_actor FROM auth.users WHERE id = NEW.owner_id;
    INSERT INTO service_order_history
      (owner_id, service_order_id, field, old_value, new_value, actor)
    VALUES
      (NEW.owner_id, NEW.id, 'status', OLD.status, NEW.status, v_actor);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =========================
-- New: device location change trigger
-- =========================
CREATE OR REPLACE FUNCTION log_service_order_location_change()
RETURNS trigger AS $$
DECLARE
  v_actor text;
BEGIN
  IF OLD.device_location IS DISTINCT FROM NEW.device_location THEN
    SELECT email INTO v_actor FROM auth.users WHERE id = NEW.owner_id;
    INSERT INTO service_order_history
      (owner_id, service_order_id, field, old_value, new_value, actor)
    VALUES
      (NEW.owner_id, NEW.id, 'localizacao',
       OLD.device_location, NEW.device_location, v_actor);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_log_so_location ON service_orders;
CREATE TRIGGER trg_log_so_location
  AFTER UPDATE OF device_location ON service_orders
  FOR EACH ROW EXECUTE FUNCTION log_service_order_location_change();
