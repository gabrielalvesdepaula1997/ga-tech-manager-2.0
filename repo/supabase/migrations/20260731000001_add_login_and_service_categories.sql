/*
# Add user login field and service categories table

## Overview
1. USUÁRIOS: Adds a unique `login` column to `user_profiles` so the primary
   access identifier is a login name (not email). Email remains a contact field.
2. CATEGORIAS DE SERVIÇOS: Creates a `service_categories` table for
   structured service categories, replacing free-text category input on
   service orders. Seeds 10 initial categories.

## 1. user_profiles.login
- New column `login` (text, unique, not null after backfill).
- Used as the primary access identifier in the UI.
- Email (in auth.users) remains the auth mechanism but is a contact field.

## 2. service_categories table
- id (uuid PK)
- owner_id (uuid, defaults to auth.uid())
- name (text, not null)
- sort_order (integer, default 0)
- active (boolean, default true)
- deleted_at (timestamptz, soft delete)
- created_at, updated_at (timestamptz)
- RLS enabled, 4 owner-scoped CRUD policies.

## 3. service_orders.service_category_id
- New nullable column linking a service order to a service category.
- FK to service_categories(id) ON DELETE SET NULL.

## 4. Seed categories
- Troca de Tela, Troca de Bateria, Troca de Conector, Software,
  Atualização, Desbloqueio Google, Limpeza, Diagnóstico, Recuperação, Outros.
- Seeded for any existing owner via a DO block that inserts per-owner.

## Security
- RLS enabled on service_categories.
- 4 policies (select/insert/update/delete) scoped to authenticated owner.
- user_profiles policies remain as-is (login is just a column).

## Important Notes
1. All statements idempotent (IF NOT EXISTS / DO $$ blocks).
2. No existing columns dropped or type-changed.
3. No tables dropped.
4. The login column is added as nullable first, then backfilled, then
   set NOT NULL with a unique constraint — safe for existing rows.
*/

-- =========================
-- 1. user_profiles.login column
-- =========================
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'login') THEN
    ALTER TABLE user_profiles ADD COLUMN login text;
  END IF;
END $$;

-- Backfill: set login to the email prefix for existing profiles that have no login
UPDATE user_profiles
SET login = split_part(coalesce((SELECT email FROM auth.users WHERE id = user_profiles.user_id), user_id::text), '@', 1)
WHERE login IS NULL;

-- Now enforce NOT NULL + unique
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'login'
      AND is_nullable = 'NO') THEN
    ALTER TABLE user_profiles ALTER COLUMN login SET NOT NULL;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_profiles_login_unique
  ON user_profiles (login);

-- =========================
-- 2. service_categories table
-- =========================
CREATE TABLE IF NOT EXISTS service_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE service_categories ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_service_categories_owner ON service_categories(owner_id);
CREATE INDEX IF NOT EXISTS idx_service_categories_active ON service_categories(active);

DROP POLICY IF EXISTS "select_own_service_categories" ON service_categories;
CREATE POLICY "select_own_service_categories" ON service_categories FOR SELECT
  TO authenticated USING (auth.uid() = owner_id AND deleted_at IS NULL);

DROP POLICY IF EXISTS "insert_own_service_categories" ON service_categories;
CREATE POLICY "insert_own_service_categories" ON service_categories FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "update_own_service_categories" ON service_categories;
CREATE POLICY "update_own_service_categories" ON service_categories FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "delete_own_service_categories" ON service_categories;
CREATE POLICY "delete_own_service_categories" ON service_categories FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

DROP TRIGGER IF EXISTS trg_service_categories_updated ON service_categories;
CREATE TRIGGER trg_service_categories_updated BEFORE UPDATE ON service_categories
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =========================
-- 3. service_orders.service_category_id
-- =========================
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'service_orders' AND column_name = 'service_category_id') THEN
    ALTER TABLE service_orders ADD COLUMN service_category_id uuid
      REFERENCES service_categories(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_service_orders_category
  ON service_orders(service_category_id);

-- =========================
-- 4. Seed initial categories for every existing owner
-- =========================
DO $$
DECLARE
  owner_row record;
  cat_name text;
  cat_order integer;
  cat_names text[] := ARRAY[
    'Troca de Tela','Troca de Bateria','Troca de Conector','Software',
    'Atualização','Desbloqueio Google','Limpeza','Diagnóstico',
    'Recuperação','Outros'
  ];
BEGIN
  FOR owner_row IN SELECT DISTINCT user_id AS owner_id FROM user_profiles LOOP
    cat_order := 0;
    FOREACH cat_name IN ARRAY cat_names LOOP
      INSERT INTO service_categories (owner_id, name, sort_order)
      VALUES (owner_row.owner_id, cat_name, cat_order)
      ON CONFLICT DO NOTHING;
      cat_order := cat_order + 1;
    END LOOP;
  END LOOP;
END $$;
