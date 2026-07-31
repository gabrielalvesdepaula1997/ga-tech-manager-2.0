/*
# Sprint 6 — Módulo Comercial + PDV + Movimentação Inteligente

## Overview
Adds the commercial module: device sales, quick sale (PDV), suppliers,
purchases, and intelligent inventory movements. All new tables are
additive — no existing tables are dropped or altered destructively.

## New Tables

1. suppliers — Fornecedor (nome, empresa, cnpj, contato, endereço)
2. devices_for_sale — Aparelhos para venda (marca, modelo, IMEI, estado,
   condição, custos, preços, lucro/margem, garantia, status)
3. device_checklist — Checklist do aparelho (tela, face id, wi-fi, etc.)
4. device_photos — Fotos do aparelho (frente, traseira, etc.)
5. sales — Vendas (cliente, forma de pagamento, parcelamento, desconto,
   total, status, origem: aparelho|pdv)
6. sale_items — Itens da venda (produto, quantidade, valor unitário)
7. inventory_movements — Movimentação inteligente de estoque (entrada/saída,
   tipo, motivo, observação, origem)
8. purchases — Compras (fornecedor, nota, frete, total)
9. purchase_items — Itens da compra (produto, quantidade, valor unitário)

## Security
- RLS enabled on every new table.
- 4 owner-scoped CRUD policies per table (TO authenticated, auth.uid() = owner_id).
- owner_id defaults to auth.uid() on all new tables.

## Important Notes
1. All statements idempotent (IF NOT EXISTS / DO $$ blocks).
2. No existing columns dropped or type-changed.
3. inventory_movements links to inventory_items, service_orders, sales,
   and suppliers via nullable foreign keys.
4. The descarte flow sets a status on inventory_items (via additive column)
   rather than deleting the row.
5. Label code (GA-000001) stored as additive column on inventory_items.
*/

-- =========================
-- suppliers
-- =========================
CREATE TABLE IF NOT EXISTS suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  company text,
  cnpj text,
  phone text,
  whatsapp text,
  email text,
  city text,
  state text,
  website text,
  notes text,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_suppliers_owner ON suppliers(owner_id);
CREATE INDEX IF NOT EXISTS idx_suppliers_name ON suppliers(name);

DROP POLICY IF EXISTS "select_own_suppliers" ON suppliers;
CREATE POLICY "select_own_suppliers" ON suppliers FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_suppliers" ON suppliers;
CREATE POLICY "insert_own_suppliers" ON suppliers FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_suppliers" ON suppliers;
CREATE POLICY "update_own_suppliers" ON suppliers FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_suppliers" ON suppliers;
CREATE POLICY "delete_own_suppliers" ON suppliers FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

DROP TRIGGER IF EXISTS trg_suppliers_updated ON suppliers;
CREATE TRIGGER trg_suppliers_updated BEFORE UPDATE ON suppliers
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =========================
-- devices_for_sale
-- =========================
CREATE TABLE IF NOT EXISTS devices_for_sale (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  brand text,
  model text,
  color text,
  imei text,
  serial_number text,
  storage text,
  ram text,
  processor text,
  device_state text NOT NULL DEFAULT 'novo'
    CHECK (device_state IN ('novo', 'seminovo', 'usado', 'recondicionado')),
  condition_grade text NOT NULL DEFAULT 'excelente'
    CHECK (condition_grade IN ('excelente', 'muito_bom', 'bom', 'regular')),
  supplier_id uuid REFERENCES suppliers(id) ON DELETE SET NULL,
  purchase_cost numeric(12,2) NOT NULL DEFAULT 0,
  additional_costs numeric(12,2) NOT NULL DEFAULT 0,
  suggested_price numeric(12,2) NOT NULL DEFAULT 0,
  sale_price numeric(12,2) NOT NULL DEFAULT 0,
  profit numeric(12,2) NOT NULL DEFAULT 0,
  margin numeric(5,2) NOT NULL DEFAULT 0,
  warranty_months integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'disponivel'
    CHECK (status IN ('disponivel', 'reservado', 'vendido')),
  observations text,
  label_code text,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE devices_for_sale ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_dfs_owner ON devices_for_sale(owner_id);
CREATE INDEX IF NOT EXISTS idx_dfs_status ON devices_for_sale(status);
CREATE INDEX IF NOT EXISTS idx_dfs_brand ON devices_for_sale(brand);

DROP POLICY IF EXISTS "select_own_devices_for_sale" ON devices_for_sale;
CREATE POLICY "select_own_devices_for_sale" ON devices_for_sale FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_devices_for_sale" ON devices_for_sale;
CREATE POLICY "insert_own_devices_for_sale" ON devices_for_sale FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_devices_for_sale" ON devices_for_sale;
CREATE POLICY "update_own_devices_for_sale" ON devices_for_sale FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_devices_for_sale" ON devices_for_sale;
CREATE POLICY "delete_own_devices_for_sale" ON devices_for_sale FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

DROP TRIGGER IF EXISTS trg_dfs_updated ON devices_for_sale;
CREATE TRIGGER trg_dfs_updated BEFORE UPDATE ON devices_for_sale
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =========================
-- device_checklist
-- =========================
CREATE TABLE IF NOT EXISTS device_checklist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  device_for_sale_id uuid NOT NULL REFERENCES devices_for_sale(id) ON DELETE CASCADE,
  label text NOT NULL,
  status text NOT NULL DEFAULT 'sim'
    CHECK (status IN ('sim', 'nao')),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE device_checklist ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_dc_device ON device_checklist(device_for_sale_id);

DROP POLICY IF EXISTS "select_own_device_checklist" ON device_checklist;
CREATE POLICY "select_own_device_checklist" ON device_checklist FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_device_checklist" ON device_checklist;
CREATE POLICY "insert_own_device_checklist" ON device_checklist FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_device_checklist" ON device_checklist;
CREATE POLICY "update_own_device_checklist" ON device_checklist FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_device_checklist" ON device_checklist;
CREATE POLICY "delete_own_device_checklist" ON device_checklist FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

DROP TRIGGER IF EXISTS trg_dc_updated ON device_checklist;
CREATE TRIGGER trg_dc_updated BEFORE UPDATE ON device_checklist
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =========================
-- device_photos
-- =========================
CREATE TABLE IF NOT EXISTS device_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  device_for_sale_id uuid NOT NULL REFERENCES devices_for_sale(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  file_url text,
  category text NOT NULL DEFAULT 'outros'
    CHECK (category IN ('frente', 'traseira', 'laterais', 'tela_ligada', 'imei', 'outros')),
  file_size bigint,
  mime_type text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE device_photos ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_dp_device ON device_photos(device_for_sale_id);

DROP POLICY IF EXISTS "select_own_device_photos" ON device_photos;
CREATE POLICY "select_own_device_photos" ON device_photos FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_device_photos" ON device_photos;
CREATE POLICY "insert_own_device_photos" ON device_photos FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_device_photos" ON device_photos;
CREATE POLICY "update_own_device_photos" ON device_photos FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_device_photos" ON device_photos;
CREATE POLICY "delete_own_device_photos" ON device_photos FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- sales
-- =========================
CREATE TABLE IF NOT EXISTS sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  number text NOT NULL,
  client_id uuid REFERENCES clients(id) ON DELETE SET NULL,
  device_for_sale_id uuid REFERENCES devices_for_sale(id) ON DELETE SET NULL,
  sale_type text NOT NULL DEFAULT 'aparelho'
    CHECK (sale_type IN ('aparelho', 'pdv')),
  payment_method text
    CHECK (payment_method IS NULL OR payment_method IN ('dinheiro', 'pix', 'debito', 'credito', 'transferencia', 'boleto')),
  installments integer NOT NULL DEFAULT 1,
  discount numeric(12,2) NOT NULL DEFAULT 0,
  total numeric(12,2) NOT NULL DEFAULT 0,
  amount_received numeric(12,2) NOT NULL DEFAULT 0,
  change numeric(12,2) NOT NULL DEFAULT 0,
  observations text,
  status text NOT NULL DEFAULT 'concluida'
    CHECK (status IN ('concluida', 'cancelada')),
  sold_at timestamptz NOT NULL DEFAULT now(),
  sold_by text,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE sales ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_sales_owner ON sales(owner_id);
CREATE INDEX IF NOT EXISTS idx_sales_type ON sales(sale_type);
CREATE INDEX IF NOT EXISTS idx_sales_status ON sales(status);
CREATE INDEX IF NOT EXISTS idx_sales_sold_at ON sales(sold_at);

DROP POLICY IF EXISTS "select_own_sales" ON sales;
CREATE POLICY "select_own_sales" ON sales FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_sales" ON sales;
CREATE POLICY "insert_own_sales" ON sales FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_sales" ON sales;
CREATE POLICY "update_own_sales" ON sales FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_sales" ON sales;
CREATE POLICY "delete_own_sales" ON sales FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

DROP TRIGGER IF EXISTS trg_sales_updated ON sales;
CREATE TRIGGER trg_sales_updated BEFORE UPDATE ON sales
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =========================
-- sale_items
-- =========================
CREATE TABLE IF NOT EXISTS sale_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  sale_id uuid NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  inventory_item_id uuid REFERENCES inventory_items(id) ON DELETE SET NULL,
  device_for_sale_id uuid REFERENCES devices_for_sale(id) ON DELETE SET NULL,
  description text NOT NULL,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price numeric(12,2) NOT NULL DEFAULT 0,
  total_price numeric(12,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE sale_items ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_si_sale ON sale_items(sale_id);

DROP POLICY IF EXISTS "select_own_sale_items" ON sale_items;
CREATE POLICY "select_own_sale_items" ON sale_items FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_sale_items" ON sale_items;
CREATE POLICY "insert_own_sale_items" ON sale_items FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_sale_items" ON sale_items;
CREATE POLICY "update_own_sale_items" ON sale_items FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_sale_items" ON sale_items;
CREATE POLICY "delete_own_sale_items" ON sale_items FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- inventory_movements
-- =========================
CREATE TABLE IF NOT EXISTS inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  inventory_item_id uuid NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  movement_type text NOT NULL
    CHECK (movement_type IN ('entrada', 'saida')),
  entry_reason text
    CHECK (entry_reason IS NULL OR entry_reason IN ('compra', 'inventario', 'garantia', 'devolucao', 'transferencia', 'ajuste')),
  exit_reason text
    CHECK (exit_reason IS NULL OR exit_reason IN ('venda', 'venda_rapida', 'ordem_servico', 'garantia', 'uso_interno', 'descarte', 'peca_defeituosa', 'brinde', 'perda', 'roubo_furto', 'transferencia', 'ajuste')),
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_cost numeric(12,2) NOT NULL DEFAULT 0,
  observation text,
  service_order_id uuid REFERENCES service_orders(id) ON DELETE SET NULL,
  sale_id uuid REFERENCES sales(id) ON DELETE SET NULL,
  supplier_id uuid REFERENCES suppliers(id) ON DELETE SET NULL,
  user_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE inventory_movements ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_im_owner ON inventory_movements(owner_id);
CREATE INDEX IF NOT EXISTS idx_im_item ON inventory_movements(inventory_item_id);
CREATE INDEX IF NOT EXISTS idx_im_type ON inventory_movements(movement_type);
CREATE INDEX IF NOT EXISTS idx_im_created ON inventory_movements(created_at);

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
-- purchases
-- =========================
CREATE TABLE IF NOT EXISTS purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  supplier_id uuid REFERENCES suppliers(id) ON DELETE SET NULL,
  invoice_number text,
  freight numeric(12,2) NOT NULL DEFAULT 0,
  total numeric(12,2) NOT NULL DEFAULT 0,
  observations text,
  status text NOT NULL DEFAULT 'concluida'
    CHECK (status IN ('concluida', 'cancelada')),
  purchased_at timestamptz NOT NULL DEFAULT now(),
  purchased_by text,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE purchases ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_purchases_owner ON purchases(owner_id);
CREATE INDEX IF NOT EXISTS idx_purchases_supplier ON purchases(supplier_id);

DROP POLICY IF EXISTS "select_own_purchases" ON purchases;
CREATE POLICY "select_own_purchases" ON purchases FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_purchases" ON purchases;
CREATE POLICY "insert_own_purchases" ON purchases FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_purchases" ON purchases;
CREATE POLICY "update_own_purchases" ON purchases FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_purchases" ON purchases;
CREATE POLICY "delete_own_purchases" ON purchases FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

DROP TRIGGER IF EXISTS trg_purchases_updated ON purchases;
CREATE TRIGGER trg_purchases_updated BEFORE UPDATE ON purchases
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =========================
-- purchase_items
-- =========================
CREATE TABLE IF NOT EXISTS purchase_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  purchase_id uuid NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  inventory_item_id uuid REFERENCES inventory_items(id) ON DELETE SET NULL,
  description text NOT NULL,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_cost numeric(12,2) NOT NULL DEFAULT 0,
  total_price numeric(12,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE purchase_items ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_pi_purchase ON purchase_items(purchase_id);

DROP POLICY IF EXISTS "select_own_purchase_items" ON purchase_items;
CREATE POLICY "select_own_purchase_items" ON purchase_items FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "insert_own_purchase_items" ON purchase_items;
CREATE POLICY "insert_own_purchase_items" ON purchase_items FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "update_own_purchase_items" ON purchase_items;
CREATE POLICY "update_own_purchase_items" ON purchase_items FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "delete_own_purchase_items" ON purchase_items;
CREATE POLICY "delete_own_purchase_items" ON purchase_items FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- inventory_items: additive columns for label_code and discard_status
-- =========================
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'inventory_items' AND column_name = 'label_code') THEN
    ALTER TABLE inventory_items ADD COLUMN label_code text;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'inventory_items' AND column_name = 'discard_status') THEN
    ALTER TABLE inventory_items ADD COLUMN discard_status text;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'inventory_items' AND column_name = 'discard_reason') THEN
    ALTER TABLE inventory_items ADD COLUMN discard_reason text;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'inventory_items' AND column_name = 'discard_observation') THEN
    ALTER TABLE inventory_items ADD COLUMN discard_observation text;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'inventory_items' AND column_name = 'discard_responsible') THEN
    ALTER TABLE inventory_items ADD COLUMN discard_responsible text;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'inventory_items' AND column_name = 'discard_date') THEN
    ALTER TABLE inventory_items ADD COLUMN discard_date timestamptz;
  END IF;
END $$;

-- =========================
-- transactions: additive columns for sale_id and purchase_id links
-- =========================
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'transactions' AND column_name = 'sale_id') THEN
    ALTER TABLE transactions ADD COLUMN sale_id uuid REFERENCES sales(id) ON DELETE SET NULL;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'transactions' AND column_name = 'purchase_id') THEN
    ALTER TABLE transactions ADD COLUMN purchase_id uuid REFERENCES purchases(id) ON DELETE SET NULL;
  END IF;
END $$;