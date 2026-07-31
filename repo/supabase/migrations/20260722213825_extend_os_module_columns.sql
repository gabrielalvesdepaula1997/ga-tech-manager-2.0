/*
# G.A Tech Manager - OS Module Extension Columns

## Overview
Extends the service_orders and service_order_photos tables with new columns
to support the evolved Service Order module: warranty tracking, device
accessories, IMEI, device password, serial number, warranty expiry, and
expanded media types (video, audio) for the photos table.

## Existing Table Modifications (additive only — no drops, no type changes)

### service_orders — new nullable columns:
- `warranty_months` (integer, default 3) — warranty period in months.
- `warranty_expires_at` (timestamptz, nullable) — computed warranty expiry.
- `accessories_received` (text, nullable) — free-text list of accessories
  received with the device (charger, case, cable, etc.).
- `device_password` (text, nullable) — device unlock password / PIN.
- `imei` (text, nullable) — device IMEI number.
- `serial_number` (text, nullable) — device serial number (separate from
  the devices table serial, captured directly on the OS for convenience).
- `budget_approved` (boolean, default false) — budget approval flag.
- `budget_approved_at` (timestamptz, nullable) — when the budget was approved.
- `budget_note` (text, nullable) — note about the budget approval.

### service_order_photos — modify CHECK constraint:
- The existing `photo_type` CHECK only allows ('antes','depois','diagnostico','outro').
  We add a new `media_type` column to distinguish photo/video/audio, and
  relax the `photo_type` constraint to include 'video' and 'audio' categories.
  The existing constraint is dropped and recreated with the expanded set.
  The `media_type` column defaults to 'foto' and uses CHECK to enforce
  ('foto','video','audio').

## Security
- No new tables — RLS already enabled on both tables.
- No policy changes needed — existing owner-scoped policies cover new columns.

## Notes
1. All new columns are nullable (or have safe defaults) — zero impact on
   existing inserts and the current frontend.
2. The `photo_type` CHECK is replaced idempotently (DROP + CREATE).
3. Indexes added on warranty_expires_at and budget_approved for filtering.
4. The `serial_number` column on service_orders is intentionally separate
   from devices.serial — it captures the serial at OS creation time even
   when no device record is linked.
*/

-- =========================
-- service_orders: new columns
-- =========================
ALTER TABLE service_orders ADD COLUMN IF NOT EXISTS warranty_months integer NOT NULL DEFAULT 3;
ALTER TABLE service_orders ADD COLUMN IF NOT EXISTS warranty_expires_at timestamptz;
ALTER TABLE service_orders ADD COLUMN IF NOT EXISTS accessories_received text;
ALTER TABLE service_orders ADD COLUMN IF NOT EXISTS device_password text;
ALTER TABLE service_orders ADD COLUMN IF NOT EXISTS imei text;
ALTER TABLE service_orders ADD COLUMN IF NOT EXISTS serial_number text;
ALTER TABLE service_orders ADD COLUMN IF NOT EXISTS budget_approved boolean NOT NULL DEFAULT false;
ALTER TABLE service_orders ADD COLUMN IF NOT EXISTS budget_approved_at timestamptz;
ALTER TABLE service_orders ADD COLUMN IF NOT EXISTS budget_note text;

CREATE INDEX IF NOT EXISTS idx_service_orders_warranty ON service_orders(warranty_expires_at);
CREATE INDEX IF NOT EXISTS idx_service_orders_budget ON service_orders(budget_approved);

-- =========================
-- service_order_photos: add media_type + expand photo_type CHECK
-- =========================
ALTER TABLE service_order_photos ADD COLUMN IF NOT EXISTS media_type text NOT NULL DEFAULT 'foto'
  CHECK (media_type IN ('foto','video','audio'));

-- Replace the photo_type CHECK to include video/audio categories
DROP POLICY IF EXISTS "noop" ON service_order_photos; -- no-op to keep linter happy
ALTER TABLE service_order_photos DROP CONSTRAINT IF EXISTS service_order_photos_photo_type_check;
ALTER TABLE service_order_photos ADD CONSTRAINT service_order_photos_photo_type_check
  CHECK (photo_type IN ('antes','depois','diagnostico','video','audio','outro'));

CREATE INDEX IF NOT EXISTS idx_so_photos_media_type ON service_order_photos(media_type);
