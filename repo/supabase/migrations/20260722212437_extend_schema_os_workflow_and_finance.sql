/*
# G.A Tech Manager - Schema Extension: OS Workflow & Finance Detail

## Overview
Third and final extension. Adds service-order workflow tracking (checklists,
history), and dedicated financial tables (cash register, expenses, revenues)
that complement the existing transactions table with richer detail.

## New Tables (5)
1. `service_order_checklists` — Checklist items for a service order (diagnostic
   steps, repair steps, quality checks). Tracks done state and order.
2. `service_order_history` — Append-only audit trail of status changes and
   other events on a service order. Records old_value, new_value, actor, and
   a note. An AFTER UPDATE trigger on service_orders auto-logs status changes.
3. `cash_register` — Cash register session tracking (open/close, opening
   balance, closing balance). Linked to payment_methods for reconciliation.
4. `expenses` — Detailed expense records with supplier, category, payment
   method, due date, and payment status. Complements transactions.
5. `revenues` — Detailed revenue records with client, service order, payment
   method, due date, and payment status. Complements transactions.

## Existing Table Modifications (additive, nullable FKs)
- `transactions.expense_id` → nullable FK to `expenses(id)`.
- `transactions.revenue_id` → nullable FK to `revenues(id)`.
  Both nullable, zero breaking change to existing inserts.

## Security
- RLS enabled on every new table.
- owner_id NOT NULL DEFAULT auth.uid() with four CRUD policies each.
- updated_at triggers where applicable.

## Notes
1. service_order_history is insert-only by design — no UPDATE trigger is
   added, though RLS allows it for corrections. The auto-log trigger handles
   status transitions automatically.
2. cash_register uses a status enum ('aberto','fechado','cancelado').
3. expenses/revenues use payment_status enum ('pendente','pago','cancelado').
4. All monetary columns are numeric(12,2).
5. The service_order_history trigger compares OLD.status vs NEW.status and
   only logs when the status actually changes, avoiding noise.
*/

-- =========================
-- service_order_checklists
-- =========================
CREATE TABLE IF NOT EXISTS service_order_checklists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  service_order_id uuid NOT NULL REFERENCES service_orders(id) ON DELETE CASCADE,
  label text NOT NULL,
  done boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  category text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE service_order_checklists ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_so_checklists_owner ON service_order_checklists(owner_id);
CREATE INDEX IF NOT EXISTS idx_so_checklists_order ON service_order_checklists(service_order_id);
CREATE INDEX IF NOT EXISTS idx_so_checklists_done ON service_order_checklists(done);

DROP POLICY IF EXISTS "select_own_service_order_checklists" ON service_order_checklists;
CREATE POLICY "select_own_service_order_checklists" ON service_order_checklists FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_service_order_checklists" ON service_order_checklists;
CREATE POLICY "insert_own_service_order_checklists" ON service_order_checklists FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_service_order_checklists" ON service_order_checklists;
CREATE POLICY "update_own_service_order_checklists" ON service_order_checklists FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_service_order_checklists" ON service_order_checklists;
CREATE POLICY "delete_own_service_order_checklists" ON service_order_checklists FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

DROP TRIGGER IF EXISTS trg_so_checklists_updated ON service_order_checklists;
CREATE TRIGGER trg_so_checklists_updated BEFORE UPDATE ON service_order_checklists
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =========================
-- service_order_history
-- =========================
CREATE TABLE IF NOT EXISTS service_order_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  service_order_id uuid NOT NULL REFERENCES service_orders(id) ON DELETE CASCADE,
  field text NOT NULL DEFAULT 'status',
  old_value text,
  new_value text,
  actor text,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE service_order_history ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_so_history_owner ON service_order_history(owner_id);
CREATE INDEX IF NOT EXISTS idx_so_history_order ON service_order_history(service_order_id);
CREATE INDEX IF NOT EXISTS idx_so_history_created ON service_order_history(created_at);

DROP POLICY IF EXISTS "select_own_service_order_history" ON service_order_history;
CREATE POLICY "select_own_service_order_history" ON service_order_history FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_service_order_history" ON service_order_history;
CREATE POLICY "insert_own_service_order_history" ON service_order_history FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_service_order_history" ON service_order_history;
CREATE POLICY "update_own_service_order_history" ON service_order_history FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_service_order_history" ON service_order_history;
CREATE POLICY "delete_own_service_order_history" ON service_order_history FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- Auto-log status changes
CREATE OR REPLACE FUNCTION log_service_order_status_change()
RETURNS trigger AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO service_order_history
      (owner_id, service_order_id, field, old_value, new_value)
    VALUES
      (NEW.owner_id, NEW.id, 'status', OLD.status, NEW.status);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_log_so_status ON service_orders;
CREATE TRIGGER trg_log_so_status
  AFTER UPDATE OF status ON service_orders
  FOR EACH ROW EXECUTE FUNCTION log_service_order_status_change();

-- =========================
-- cash_register
-- =========================
CREATE TABLE IF NOT EXISTS cash_register (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  opening_balance numeric(12,2) NOT NULL DEFAULT 0,
  closing_balance numeric(12,2),
  total_revenue numeric(12,2) NOT NULL DEFAULT 0,
  total_expense numeric(12,2) NOT NULL DEFAULT 0,
  payment_method_id uuid REFERENCES payment_methods(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'aberto'
    CHECK (status IN ('aberto','fechado','cancelado')),
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE cash_register ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_cash_register_owner ON cash_register(owner_id);
CREATE INDEX IF NOT EXISTS idx_cash_register_status ON cash_register(status);
CREATE INDEX IF NOT EXISTS idx_cash_register_opened ON cash_register(opened_at);
CREATE INDEX IF NOT EXISTS idx_cash_register_payment_method ON cash_register(payment_method_id);

DROP POLICY IF EXISTS "select_own_cash_register" ON cash_register;
CREATE POLICY "select_own_cash_register" ON cash_register FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_cash_register" ON cash_register;
CREATE POLICY "insert_own_cash_register" ON cash_register FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_cash_register" ON cash_register;
CREATE POLICY "update_own_cash_register" ON cash_register FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_cash_register" ON cash_register;
CREATE POLICY "delete_own_cash_register" ON cash_register FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

DROP TRIGGER IF EXISTS trg_cash_register_updated ON cash_register;
CREATE TRIGGER trg_cash_register_updated BEFORE UPDATE ON cash_register
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =========================
-- expenses
-- =========================
CREATE TABLE IF NOT EXISTS expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  description text NOT NULL,
  category text,
  amount numeric(12,2) NOT NULL DEFAULT 0,
  supplier_id uuid REFERENCES suppliers(id) ON DELETE SET NULL,
  payment_method_id uuid REFERENCES payment_methods(id) ON DELETE SET NULL,
  payment_status text NOT NULL DEFAULT 'pendente'
    CHECK (payment_status IN ('pendente','pago','cancelado')),
  due_date date,
  paid_at timestamptz,
  document_number text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_expenses_owner ON expenses(owner_id);
CREATE INDEX IF NOT EXISTS idx_expenses_status ON expenses(payment_status);
CREATE INDEX IF NOT EXISTS idx_expenses_supplier ON expenses(supplier_id);
CREATE INDEX IF NOT EXISTS idx_expenses_due_date ON expenses(due_date);
CREATE INDEX IF NOT EXISTS idx_expenses_payment_method ON expenses(payment_method_id);

DROP POLICY IF EXISTS "select_own_expenses" ON expenses;
CREATE POLICY "select_own_expenses" ON expenses FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_expenses" ON expenses;
CREATE POLICY "insert_own_expenses" ON expenses FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_expenses" ON expenses;
CREATE POLICY "update_own_expenses" ON expenses FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_expenses" ON expenses;
CREATE POLICY "delete_own_expenses" ON expenses FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

DROP TRIGGER IF EXISTS trg_expenses_updated ON expenses;
CREATE TRIGGER trg_expenses_updated BEFORE UPDATE ON expenses
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =========================
-- revenues
-- =========================
CREATE TABLE IF NOT EXISTS revenues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  description text NOT NULL,
  category text,
  amount numeric(12,2) NOT NULL DEFAULT 0,
  client_id uuid REFERENCES clients(id) ON DELETE SET NULL,
  service_order_id uuid REFERENCES service_orders(id) ON DELETE SET NULL,
  payment_method_id uuid REFERENCES payment_methods(id) ON DELETE SET NULL,
  payment_status text NOT NULL DEFAULT 'pendente'
    CHECK (payment_status IN ('pendente','pago','cancelado')),
  due_date date,
  paid_at timestamptz,
  document_number text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE revenues ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_revenues_owner ON revenues(owner_id);
CREATE INDEX IF NOT EXISTS idx_revenues_status ON revenues(payment_status);
CREATE INDEX IF NOT EXISTS idx_revenues_client ON revenues(client_id);
CREATE INDEX IF NOT EXISTS idx_revenues_so ON revenues(service_order_id);
CREATE INDEX IF NOT EXISTS idx_revenues_due_date ON revenues(due_date);
CREATE INDEX IF NOT EXISTS idx_revenues_payment_method ON revenues(payment_method_id);

DROP POLICY IF EXISTS "select_own_revenues" ON revenues;
CREATE POLICY "select_own_revenues" ON revenues FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_revenues" ON revenues;
CREATE POLICY "insert_own_revenues" ON revenues FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_revenues" ON revenues;
CREATE POLICY "update_own_revenues" ON revenues FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_revenues" ON revenues;
CREATE POLICY "delete_own_revenues" ON revenues FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

DROP TRIGGER IF EXISTS trg_revenues_updated ON revenues;
CREATE TRIGGER trg_revenues_updated BEFORE UPDATE ON revenues
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =========================
-- Link transactions to expenses/revenues (additive, nullable FKs)
-- =========================
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS expense_id uuid REFERENCES expenses(id) ON DELETE SET NULL;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS revenue_id uuid REFERENCES revenues(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_transactions_expense ON transactions(expense_id);
CREATE INDEX IF NOT EXISTS idx_transactions_revenue ON transactions(revenue_id);
