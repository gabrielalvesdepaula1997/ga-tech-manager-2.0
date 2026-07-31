/*
# Sprint 5.3.1 — Configurações Gerais do Sistema

## Overview
Creates a comprehensive system settings module that centralizes all
company configuration, documents, warranties, printing, finance,
WhatsApp templates, system preferences, and future integration
architecture. This is the professional settings hub for G.A Tech Manager.

## New Tables (2)

### 1. company_settings
A single-row-per-owner configuration table that holds all system settings
across 10 categories. Uses a JSONB columns approach for grouped settings
(bank, warranty, os_texts, print, finance, whatsapp, preferences) plus
flat columns for company identity, and JSONB for future integrations and
backup tracking.

Columns:
- id (uuid, PK)
- owner_id (uuid, NOT NULL DEFAULT auth.uid(), FK auth.users, UNIQUE)
- Company identity (flat columns):
  company_name, fantasy_name, slogan, logo_url, signature_url, stamp_url
  cnpj, state_registration, phone, whatsapp_number, email, website
  instagram, facebook, tiktok, linkedin
  address, address_number, district, city, state, zip_code
  latitude, longitude
  business_hours (jsonb — days/hours of operation)
  service_days (text[] — days of week open)
  system_colors (jsonb — custom theme colors)
- Grouped settings (JSONB):
  bank_data: { bank, agency, account, pix_key, beneficiary }
  warranty: {
    service_months, device_months, accessory_months,
    category_overrides (jsonb)
  }
  os_texts: {
    warranty_text, default_observations, responsibility_term,
    lgpd_policy, received_message, budget_message,
    ready_message, delivery_message
  }
  print: {
    show_logo, show_qrcode, show_cnpj, show_address, show_phone,
    custom_header, custom_footer, paper_size
  }
  finance: {
    monthly_goal, yearly_goal, default_commission,
    pix_fee, debit_fee, credit_fee, installment_interest,
    enable_pix, enable_cash, enable_card, enable_transfer, enable_boleto
  }
  whatsapp: {
    primary_number,
    templates (jsonb: received, diagnosis, approval, awaiting_part,
    service_started, service_completed, ready, delivery, warranty)
  }
  preferences: {
    theme, language, timezone, currency_format, date_format,
    os_start_number, sale_start_number, label_start_number,
    default_warranty_days, default_budget_days, default_delivery_days,
    max_contact_attempts
  }
- future_integrations (jsonb): {
    n8n, openai, whatsapp_business, nfse, nfce, mercado_livre,
    shopee, google_drive, onedrive, dropbox — each with enabled bool
    and config jsonb
  }
- backup_history (jsonb): array of { timestamp, type, status, size }
- updated_by (uuid, nullable), updated_by_email (text, nullable)
- created_at, updated_at (timestamptz)

RLS: 4 owner-scoped CRUD policies (TO authenticated, auth.uid() = owner_id).
The UNIQUE constraint on owner_id ensures one settings row per company.

### 2. settings_audit_log
Append-only audit trail for settings changes. Records who changed what,
when, the previous value, and the new value.

Columns:
- id (uuid, PK)
- owner_id (uuid, NOT NULL DEFAULT auth.uid(), FK auth.users)
- user_id (uuid, nullable), user_email (text, nullable)
- tab (text) — which settings tab was changed
- field (text) — which field was changed
- old_value (text, nullable)
- new_value (text, nullable)
- created_at (timestamptz)

RLS: owner-scoped SELECT and INSERT only (append-only design).

## Important Notes
1. All statements idempotent (IF NOT EXISTS / DO $$ blocks).
2. No existing tables modified or columns dropped.
3. owner_id defaults to auth.uid() on both new tables.
4. company_settings uses UNIQUE on owner_id — one row per company.
5. settings_audit_log is INSERT-only by design (no UPDATE/DELETE policies).
6. JSONB columns allow flexible future expansion without migrations.
7. The app creates a default row on first access if none exists (upsert).
*/

-- =========================
-- company_settings
-- =========================
CREATE TABLE IF NOT EXISTS company_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Company identity
  company_name text NOT NULL DEFAULT '',
  fantasy_name text NOT NULL DEFAULT '',
  slogan text NOT NULL DEFAULT '',
  logo_url text,
  signature_url text,
  stamp_url text,
  cnpj text NOT NULL DEFAULT '',
  state_registration text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  whatsapp_number text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  website text NOT NULL DEFAULT '',
  instagram text NOT NULL DEFAULT '',
  facebook text NOT NULL DEFAULT '',
  tiktok text NOT NULL DEFAULT '',
  linkedin text NOT NULL DEFAULT '',

  -- Address
  address text NOT NULL DEFAULT '',
  address_number text NOT NULL DEFAULT '',
  district text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  state text NOT NULL DEFAULT '',
  zip_code text NOT NULL DEFAULT '',
  latitude double precision,
  longitude double precision,

  -- Business hours & days
  business_hours jsonb NOT NULL DEFAULT '{}'::jsonb,
  service_days text[] NOT NULL DEFAULT '{}',
  system_colors jsonb NOT NULL DEFAULT '{}'::jsonb,

  -- Grouped settings (JSONB)
  bank_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  warranty jsonb NOT NULL DEFAULT '{}'::jsonb,
  os_texts jsonb NOT NULL DEFAULT '{}'::jsonb,
  print jsonb NOT NULL DEFAULT '{}'::jsonb,
  finance jsonb NOT NULL DEFAULT '{}'::jsonb,
  whatsapp jsonb NOT NULL DEFAULT '{}'::jsonb,
  preferences jsonb NOT NULL DEFAULT '{}'::jsonb,

  -- Future integrations
  future_integrations jsonb NOT NULL DEFAULT '{}'::jsonb,

  -- Backup tracking
  backup_history jsonb NOT NULL DEFAULT '[]'::jsonb,

  -- Audit metadata
  updated_by uuid,
  updated_by_email text,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE company_settings ENABLE ROW LEVEL SECURITY;

-- Ensure one settings row per owner
CREATE UNIQUE INDEX IF NOT EXISTS idx_company_settings_owner ON company_settings(owner_id);

DROP POLICY IF EXISTS "select_own_company_settings" ON company_settings;
CREATE POLICY "select_own_company_settings" ON company_settings FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "insert_own_company_settings" ON company_settings;
CREATE POLICY "insert_own_company_settings" ON company_settings FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "update_own_company_settings" ON company_settings;
CREATE POLICY "update_own_company_settings" ON company_settings FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "delete_own_company_settings" ON company_settings;
CREATE POLICY "delete_own_company_settings" ON company_settings FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

DROP TRIGGER IF EXISTS trg_company_settings_updated ON company_settings;
CREATE TRIGGER trg_company_settings_updated BEFORE UPDATE ON company_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =========================
-- settings_audit_log
-- =========================
CREATE TABLE IF NOT EXISTS settings_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  user_id uuid,
  user_email text,
  tab text NOT NULL,
  field text NOT NULL,
  old_value text,
  new_value text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE settings_audit_log ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_settings_audit_owner ON settings_audit_log(owner_id);
CREATE INDEX IF NOT EXISTS idx_settings_audit_created ON settings_audit_log(created_at);
CREATE INDEX IF NOT EXISTS idx_settings_audit_tab ON settings_audit_log(tab);

DROP POLICY IF EXISTS "select_own_settings_audit" ON settings_audit_log;
CREATE POLICY "select_own_settings_audit" ON settings_audit_log FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "insert_own_settings_audit" ON settings_audit_log;
CREATE POLICY "insert_own_settings_audit" ON settings_audit_log FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);
