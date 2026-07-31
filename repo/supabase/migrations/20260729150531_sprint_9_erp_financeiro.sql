/*
# Sprint 9 — ERP Financeiro

## Novas Tabelas

### 1. cash_movements (Movimentações de Caixa)
- id, owner_id, cash_register_id (FK)
- movement_type: 'entrada' | 'saida' | 'sangria' | 'suprimento'
- amount, description, payment_method
- created_at

### 2. commissions (Comissões de Técnicos)
- id, owner_id
- user_email (text — técnico)
- commission_type: 'fixa' | 'percentual' | 'variavel'
- commission_value (numeric — valor fixo ou percentual)
- service_order_id (FK, nullable — comissão específica de OS)
- sale_id (FK, nullable — comissão de venda)
- amount (numeric — valor calculado da comissão)
- status: 'pendente' | 'paga' | 'cancelada'
- paid_at (timestamptz, nullable)
- created_at, updated_at

### 3. goals (Metas)
- id, owner_id
- goal_type: 'diaria' | 'semanal' | 'mensal' | 'anual'
- target_amount (numeric)
- target_count (int, nullable — número de OS/vendas)
- period_start (date), period_end (date)
- description (text, nullable)
- created_at, updated_at

### 4. expense_attachments (Anexos de Comprovantes)
- id, owner_id, expense_id (FK)
- file_name, file_url, storage_path
- file_size (int, nullable), mime_type (text, nullable)
- created_at

## Segurança
- RLS em todas as novas tabelas, owner-scoped.
- owner_id com DEFAULT auth.uid().
- 4 políticas CRUD por tabela.
*/

-- ============================================================
-- 1. CASH_MOVEMENTS
-- ============================================================
CREATE TABLE IF NOT EXISTS cash_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  cash_register_id uuid NOT NULL REFERENCES cash_register(id) ON DELETE CASCADE,
  movement_type text NOT NULL CHECK (movement_type IN ('entrada','saida','sangria','suprimento')),
  amount numeric(12,2) NOT NULL DEFAULT 0,
  description text,
  payment_method text,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE cash_movements ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_cm_owner ON cash_movements(owner_id);
CREATE INDEX IF NOT EXISTS idx_cm_cash ON cash_movements(cash_register_id);

DROP POLICY IF EXISTS "select_own_cm" ON cash_movements;
CREATE POLICY "select_own_cm" ON cash_movements FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_cm" ON cash_movements;
CREATE POLICY "insert_own_cm" ON cash_movements FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_cm" ON cash_movements;
CREATE POLICY "update_own_cm" ON cash_movements FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_cm" ON cash_movements;
CREATE POLICY "delete_own_cm" ON cash_movements FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- ============================================================
-- 2. COMMISSIONS
-- ============================================================
CREATE TABLE IF NOT EXISTS commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  user_email text NOT NULL,
  commission_type text NOT NULL CHECK (commission_type IN ('fixa','percentual','variavel')),
  commission_value numeric(12,2) NOT NULL DEFAULT 0,
  service_order_id uuid REFERENCES service_orders(id) ON DELETE SET NULL,
  sale_id uuid REFERENCES sales(id) ON DELETE SET NULL,
  amount numeric(12,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','paga','cancelada')),
  paid_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE commissions ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_comm_owner ON commissions(owner_id);
CREATE INDEX IF NOT EXISTS idx_comm_user ON commissions(user_email);
CREATE INDEX IF NOT EXISTS idx_comm_status ON commissions(status);

DROP POLICY IF EXISTS "select_own_comm" ON commissions;
CREATE POLICY "select_own_comm" ON commissions FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_comm" ON commissions;
CREATE POLICY "insert_own_comm" ON commissions FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_comm" ON commissions;
CREATE POLICY "update_own_comm" ON commissions FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_comm" ON commissions;
CREATE POLICY "delete_own_comm" ON commissions FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

DROP TRIGGER IF EXISTS trg_comm_updated ON commissions;
CREATE TRIGGER trg_comm_updated BEFORE UPDATE ON commissions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================
-- 3. GOALS
-- ============================================================
CREATE TABLE IF NOT EXISTS goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_type text NOT NULL CHECK (goal_type IN ('diaria','semanal','mensal','anual')),
  target_amount numeric(12,2) NOT NULL DEFAULT 0,
  target_count integer,
  period_start date NOT NULL,
  period_end date NOT NULL,
  description text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE goals ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_goals_owner ON goals(owner_id);
CREATE INDEX IF NOT EXISTS idx_goals_type ON goals(goal_type);

DROP POLICY IF EXISTS "select_own_goals" ON goals;
CREATE POLICY "select_own_goals" ON goals FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_goals" ON goals;
CREATE POLICY "insert_own_goals" ON goals FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_goals" ON goals;
CREATE POLICY "update_own_goals" ON goals FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_goals" ON goals;
CREATE POLICY "delete_own_goals" ON goals FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

DROP TRIGGER IF EXISTS trg_goals_updated ON goals;
CREATE TRIGGER trg_goals_updated BEFORE UPDATE ON goals
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================
-- 4. EXPENSE_ATTACHMENTS
-- ============================================================
CREATE TABLE IF NOT EXISTS expense_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  expense_id uuid NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  file_url text,
  storage_path text,
  file_size integer,
  mime_type text,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE expense_attachments ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_ea_owner ON expense_attachments(owner_id);
CREATE INDEX IF NOT EXISTS idx_ea_expense ON expense_attachments(expense_id);

DROP POLICY IF EXISTS "select_own_ea" ON expense_attachments;
CREATE POLICY "select_own_ea" ON expense_attachments FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_ea" ON expense_attachments;
CREATE POLICY "insert_own_ea" ON expense_attachments FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_ea" ON expense_attachments;
CREATE POLICY "delete_own_ea" ON expense_attachments FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- ============================================================
-- Extend cash_register with difference column
-- ============================================================
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'cash_register' AND column_name = 'difference'
  ) THEN
    ALTER TABLE cash_register ADD COLUMN difference numeric(12,2) DEFAULT 0;
  END IF;
END $$;

-- ============================================================
-- Extend transactions with payment_method column (if missing)
-- ============================================================
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'transactions' AND column_name = 'payment_method'
  ) THEN
    ALTER TABLE transactions ADD COLUMN payment_method text;
  END IF;
END $$;