/*
# Sprint 7 — Finalização do Fluxo de Ordem de Serviço

## Novas Tabelas
1. os_signatures — assinaturas do cliente e técnico (base64 PNG)
2. backup_history — histórico de backups manuais/automáticos
3. checklist_templates — modelos de checklist por fabricante

## Tabelas Modificadas
- service_order_checklists: adiciona item_status (funcionando/nao_funcionando/nao_testado) e observation

## Segurança
- RLS em todas as novas tabelas, owner-scoped.
- Templates padrão são criados client-side no primeiro acesso.
*/

-- ============================================================
-- 1. OS_SIGNATURES
-- ============================================================
CREATE TABLE IF NOT EXISTS os_signatures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  service_order_id uuid NOT NULL REFERENCES service_orders(id) ON DELETE CASCADE,
  signature_type text NOT NULL CHECK (signature_type IN ('cliente','tecnico')),
  signature_data text NOT NULL,
  signed_by text,
  signed_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);
ALTER TABLE os_signatures ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_osig_owner ON os_signatures(owner_id);
CREATE INDEX IF NOT EXISTS idx_osig_os ON os_signatures(service_order_id);

DROP POLICY IF EXISTS "select_own_osig" ON os_signatures;
CREATE POLICY "select_own_osig" ON os_signatures FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_osig" ON os_signatures;
CREATE POLICY "insert_own_osig" ON os_signatures FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_osig" ON os_signatures;
CREATE POLICY "update_own_osig" ON os_signatures FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_osig" ON os_signatures;
CREATE POLICY "delete_own_osig" ON os_signatures FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- ============================================================
-- 2. BACKUP_HISTORY
-- ============================================================
CREATE TABLE IF NOT EXISTS backup_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  backup_type text NOT NULL DEFAULT 'manual' CHECK (backup_type IN ('manual','automatico')),
  format text NOT NULL DEFAULT 'json' CHECK (format IN ('json')),
  file_name text,
  file_size bigint,
  record_count int,
  status text NOT NULL DEFAULT 'sucesso' CHECK (status IN ('sucesso','falha')),
  notes text,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE backup_history ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_bk_owner ON backup_history(owner_id);

DROP POLICY IF EXISTS "select_own_bk" ON backup_history;
CREATE POLICY "select_own_bk" ON backup_history FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_bk" ON backup_history;
CREATE POLICY "insert_own_bk" ON backup_history FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_bk" ON backup_history;
CREATE POLICY "delete_own_bk" ON backup_history FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- ============================================================
-- 3. CHECKLIST_TEMPLATES
-- ============================================================
CREATE TABLE IF NOT EXISTS checklist_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  manufacturer text,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_default boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE checklist_templates ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_ct_owner ON checklist_templates(owner_id);

DROP POLICY IF EXISTS "select_own_ct" ON checklist_templates;
CREATE POLICY "select_own_ct" ON checklist_templates FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_ct" ON checklist_templates;
CREATE POLICY "insert_own_ct" ON checklist_templates FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_ct" ON checklist_templates;
CREATE POLICY "update_own_ct" ON checklist_templates FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_ct" ON checklist_templates;
CREATE POLICY "delete_own_ct" ON checklist_templates FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- ============================================================
-- 4. EXTEND service_order_checklists
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'service_order_checklists' AND column_name = 'item_status'
  ) THEN
    ALTER TABLE service_order_checklists
      ADD COLUMN item_status text DEFAULT 'nao_testado' CHECK (item_status IN ('funcionando','nao_funcionando','nao_testado'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'service_order_checklists' AND column_name = 'observation'
  ) THEN
    ALTER TABLE service_order_checklists
      ADD COLUMN observation text;
  END IF;
END $$;