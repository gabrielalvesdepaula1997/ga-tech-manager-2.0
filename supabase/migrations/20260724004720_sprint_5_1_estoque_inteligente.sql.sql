/*
# Sprint 5.1 — Estoque Inteligente

## Overview
Evolves the inventory module with part condition grading, test status tracking,
structured physical location, technical notes, compatibility info, and an
automatic history log for every inventory item.

## Modified Table: inventory_items
New columns added (all nullable unless noted):
1. part_condition (text, NOT NULL DEFAULT 'nova') — Estado da peça:
   'nova' | 'seminova' | 'usada' | 'recondicionada'
2. test_status (text, NOT NULL DEFAULT 'nao_testada') — Situação do teste:
   'nao_testada' | 'testada' | 'aguardando_teste' | 'defeituosa'
3. test_date (timestamptz, nullable) — Data do teste (when test_status = 'testada')
4. tested_by (text, nullable) — Técnico responsável pelo teste
5. test_notes (text, nullable) — Observações do teste
6. loc_deposito (text, nullable) — Depósito
7. loc_armario (text, nullable) — Armário
8. loc_gaveta (text, nullable) — Gaveta
9. loc_prateleira (text, nullable) — Prateleira
10. loc_posicao (text, nullable) — Posição
11. technical_notes (text, nullable) — Observações técnicas (retirada de aparelho,
    OLED Premium, LCD Original, Face ID testado, fornecedor, etc.)
12. compatibility (text, nullable) — Compatibilidade (modelos/marcas compatíveis)

The existing `location` column is kept for backwards compatibility.

## New Table: inventory_history
Tracks all lifecycle events for each inventory item.
- id (uuid, PK)
- owner_id (uuid, NOT NULL DEFAULT auth.uid(), FK to auth.users)
- inventory_item_id (uuid, NOT NULL, FK to inventory_items ON DELETE CASCADE)
- action (text, NOT NULL) — 'cadastro' | 'edicao' | 'entrada' | 'saida' | 'uso_os' | 'descarte'
- user_id (uuid, nullable) — ID of the user who performed the action
- user_email (text, nullable) — Email of the user
- description (text, nullable) — Human-readable description
- metadata (jsonb, nullable) — Additional structured data
- created_at (timestamptz, NOT NULL DEFAULT now())

## Security
- RLS enabled on inventory_history.
- 4 owner-scoped CRUD policies (TO authenticated, auth.uid() = owner_id).
- owner_id defaults to auth.uid() so inserts from the client work without
  explicitly passing the owner.

## Triggers
1. trg_inventory_history_on_insert — AFTER INSERT on inventory_items →
   inserts a 'cadastro' history row automatically.
2. trg_inventory_history_on_update — AFTER UPDATE on inventory_items →
   inserts an 'edicao' history row automatically.

Both trigger functions are SECURITY DEFINER so they can insert into
inventory_history regardless of RLS context, and they set owner_id from
the parent inventory_items row.

## Important Notes
1. All column additions use DO $$ ... IF NOT EXISTS ... END $$ blocks for
   idempotency — safe to re-run.
2. No existing columns are dropped, renamed, or type-changed — no data loss.
3. The existing `location` free-text column is preserved; the new structured
   location columns are additive.
4. The 'entrada', 'saida', 'uso_os', and 'descarte' history actions are
   inserted from application code as needed; 'cadastro' and 'edicao' are
   automatic via triggers.
*/

-- =========================
-- Add columns to inventory_items
-- =========================
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'inventory_items' AND column_name = 'part_condition') THEN
    ALTER TABLE inventory_items ADD COLUMN part_condition text
      NOT NULL DEFAULT 'nova'
      CHECK (part_condition IN ('nova','seminova','usada','recondicionada'));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'inventory_items' AND column_name = 'test_status') THEN
    ALTER TABLE inventory_items ADD COLUMN test_status text
      NOT NULL DEFAULT 'nao_testada'
      CHECK (test_status IN ('nao_testada','testada','aguardando_teste','defeituosa'));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'inventory_items' AND column_name = 'test_date') THEN
    ALTER TABLE inventory_items ADD COLUMN test_date timestamptz;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'inventory_items' AND column_name = 'tested_by') THEN
    ALTER TABLE inventory_items ADD COLUMN tested_by text;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'inventory_items' AND column_name = 'test_notes') THEN
    ALTER TABLE inventory_items ADD COLUMN test_notes text;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'inventory_items' AND column_name = 'loc_deposito') THEN
    ALTER TABLE inventory_items ADD COLUMN loc_deposito text;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'inventory_items' AND column_name = 'loc_armario') THEN
    ALTER TABLE inventory_items ADD COLUMN loc_armario text;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'inventory_items' AND column_name = 'loc_gaveta') THEN
    ALTER TABLE inventory_items ADD COLUMN loc_gaveta text;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'inventory_items' AND column_name = 'loc_prateleira') THEN
    ALTER TABLE inventory_items ADD COLUMN loc_prateleira text;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'inventory_items' AND column_name = 'loc_posicao') THEN
    ALTER TABLE inventory_items ADD COLUMN loc_posicao text;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'inventory_items' AND column_name = 'technical_notes') THEN
    ALTER TABLE inventory_items ADD COLUMN technical_notes text;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'inventory_items' AND column_name = 'compatibility') THEN
    ALTER TABLE inventory_items ADD COLUMN compatibility text;
  END IF;
END $$;

-- Indexes for new filterable columns
CREATE INDEX IF NOT EXISTS idx_inventory_items_condition ON inventory_items(part_condition);
CREATE INDEX IF NOT EXISTS idx_inventory_items_test_status ON inventory_items(test_status);

-- =========================
-- Create inventory_history table
-- =========================
CREATE TABLE IF NOT EXISTS inventory_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  inventory_item_id uuid NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  action text NOT NULL
    CHECK (action IN ('cadastro','edicao','entrada','saida','uso_os','descarte')),
  user_id uuid,
  user_email text,
  description text,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE inventory_history ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_inventory_history_owner ON inventory_history(owner_id);
CREATE INDEX IF NOT EXISTS idx_inventory_history_item ON inventory_history(inventory_item_id);
CREATE INDEX IF NOT EXISTS idx_inventory_history_action ON inventory_history(action);
CREATE INDEX IF NOT EXISTS idx_inventory_history_created ON inventory_history(created_at);

DROP POLICY IF EXISTS "select_own_inventory_history" ON inventory_history;
CREATE POLICY "select_own_inventory_history" ON inventory_history FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "insert_own_inventory_history" ON inventory_history;
CREATE POLICY "insert_own_inventory_history" ON inventory_history FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "update_own_inventory_history" ON inventory_history;
CREATE POLICY "update_own_inventory_history" ON inventory_history FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "delete_own_inventory_history" ON inventory_history;
CREATE POLICY "delete_own_inventory_history" ON inventory_history FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- Trigger functions for auto-logging
-- =========================
CREATE OR REPLACE FUNCTION log_inventory_cadastro()
RETURNS trigger AS $$
BEGIN
  INSERT INTO inventory_history (owner_id, inventory_item_id, action, user_id, description)
  VALUES (NEW.owner_id, NEW.id, 'cadastro', auth.uid(), 'Peça cadastrada no estoque');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION log_inventory_edicao()
RETURNS trigger AS $$
BEGIN
  INSERT INTO inventory_history (owner_id, inventory_item_id, action, user_id, description)
  VALUES (NEW.owner_id, NEW.id, 'edicao', auth.uid(), 'Informações da peça atualizadas');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_inventory_history_on_insert ON inventory_items;
CREATE TRIGGER trg_inventory_history_on_insert
  AFTER INSERT ON inventory_items
  FOR EACH ROW EXECUTE FUNCTION log_inventory_cadastro();

DROP TRIGGER IF EXISTS trg_inventory_history_on_update ON inventory_items;
CREATE TRIGGER trg_inventory_history_on_update
  AFTER UPDATE ON inventory_items
  FOR EACH ROW EXECUTE FUNCTION log_inventory_edicao();
