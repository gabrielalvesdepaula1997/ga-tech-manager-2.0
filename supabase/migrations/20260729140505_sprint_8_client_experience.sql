/*
# Sprint 8 — Experiência do Cliente + Etiquetas + Dashboard Executivo

## Novas Tabelas

1. os_approvals — aprovação digital de orçamento (cliente aprova/rejeita)
2. warranty_returns — retornos de garantia
3. os_favorites — OS favoritadas pelo usuário
4. os_views — visualizações do portal público (auditoria)
5. os_access_logs — log de acesso ao portal público

## Segurança
- RLS em todas as novas tabelas, owner-scoped.
- os_views e os_access_logs aceitam anon (portal público).
*/

-- ============================================================
-- 1. OS_APPROVALS — Aprovação digital de orçamento
-- ============================================================
CREATE TABLE IF NOT EXISTS os_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  service_order_id uuid NOT NULL REFERENCES service_orders(id) ON DELETE CASCADE,
  decision text NOT NULL CHECK (decision IN ('aprovado','rejeitado')),
  approved_by_name text,
  signature_data text,
  ip_address text,
  approved_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);
ALTER TABLE os_approvals ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_osapp_os ON os_approvals(service_order_id);

-- Owner can manage, anon can INSERT (public portal approval)
DROP POLICY IF EXISTS "select_own_osapp" ON os_approvals;
CREATE POLICY "select_own_osapp" ON os_approvals FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_osapp" ON os_approvals;
CREATE POLICY "insert_own_osapp" ON os_approvals FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_anon_osapp" ON os_approvals;
CREATE POLICY "insert_anon_osapp" ON os_approvals FOR INSERT
  TO anon WITH CHECK (true);
DROP POLICY IF EXISTS "update_own_osapp" ON os_approvals;
CREATE POLICY "update_own_osapp" ON os_approvals FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

-- ============================================================
-- 2. WARRANTY_RETURNS — Retornos de garantia
-- ============================================================
CREATE TABLE IF NOT EXISTS warranty_returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  service_order_id uuid NOT NULL REFERENCES service_orders(id) ON DELETE CASCADE,
  return_reason text NOT NULL,
  return_date timestamptz DEFAULT now(),
  resolved_at timestamptz,
  resolution_notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE warranty_returns ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_wr_owner ON warranty_returns(owner_id);
CREATE INDEX IF NOT EXISTS idx_wr_os ON warranty_returns(service_order_id);

DROP POLICY IF EXISTS "select_own_wr" ON warranty_returns;
CREATE POLICY "select_own_wr" ON warranty_returns FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_wr" ON warranty_returns;
CREATE POLICY "insert_own_wr" ON warranty_returns FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_wr" ON warranty_returns;
CREATE POLICY "update_own_wr" ON warranty_returns FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_wr" ON warranty_returns;
CREATE POLICY "delete_own_wr" ON warranty_returns FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- ============================================================
-- 3. OS_FAVORITES — OS favoritas do usuário
-- ============================================================
CREATE TABLE IF NOT EXISTS os_favorites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  service_order_id uuid NOT NULL REFERENCES service_orders(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now(),
  UNIQUE(owner_id, service_order_id)
);
ALTER TABLE os_favorites ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_fav_owner ON os_favorites(owner_id);

DROP POLICY IF EXISTS "select_own_fav" ON os_favorites;
CREATE POLICY "select_own_fav" ON os_favorites FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_fav" ON os_favorites;
CREATE POLICY "insert_own_fav" ON os_favorites FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_fav" ON os_favorites;
CREATE POLICY "delete_own_fav" ON os_favorites FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- ============================================================
-- 4. OS_VIEWS — Visualizações do portal público (auditoria)
-- ============================================================
CREATE TABLE IF NOT EXISTS os_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_order_id uuid NOT NULL REFERENCES service_orders(id) ON DELETE CASCADE,
  ip_address text,
  user_agent text,
  viewed_at timestamptz DEFAULT now()
);
ALTER TABLE os_views ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_osv_os ON os_views(service_order_id);

-- Owner can see views on their OS, anon can insert
DROP POLICY IF EXISTS "select_own_osv" ON os_views;
CREATE POLICY "select_own_osv" ON os_views FOR SELECT
  TO authenticated USING (
    EXISTS (SELECT 1 FROM service_orders WHERE service_orders.id = os_views.service_order_id AND service_orders.owner_id = auth.uid())
  );
DROP POLICY IF EXISTS "insert_anon_osv" ON os_views;
CREATE POLICY "insert_anon_osv" ON os_views FOR INSERT
  TO anon, authenticated WITH CHECK (true);

-- ============================================================
-- 5. OS_ACCESS_LOGS — Log de acesso ao portal público
-- ============================================================
CREATE TABLE IF NOT EXISTS os_access_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_order_id uuid REFERENCES service_orders(id) ON DELETE CASCADE,
  lookup_method text CHECK (lookup_method IN ('os_number','cpf_phone')),
  lookup_value text,
  ip_address text,
  user_agent text,
  success boolean DEFAULT true,
  accessed_at timestamptz DEFAULT now()
);
ALTER TABLE os_access_logs ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_oal_os ON os_access_logs(service_order_id);

DROP POLICY IF EXISTS "select_own_oal" ON os_access_logs;
CREATE POLICY "select_own_oal" ON os_access_logs FOR SELECT
  TO authenticated USING (
    EXISTS (SELECT 1 FROM service_orders WHERE service_orders.id = os_access_logs.service_order_id AND service_orders.owner_id = auth.uid())
  );
DROP POLICY IF EXISTS "insert_anon_oal" ON os_access_logs;
CREATE POLICY "insert_anon_oal" ON os_access_logs FOR INSERT
  TO anon, authenticated WITH CHECK (true);