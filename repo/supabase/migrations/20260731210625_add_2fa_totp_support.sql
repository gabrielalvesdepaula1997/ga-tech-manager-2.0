/*
# Add 2FA TOTP Support

## Overview
Adds two-factor authentication (TOTP) infrastructure to the system.
Users can configure 2FA on first login; subsequent logins require a TOTP code.

## New Tables

### user_2fa
- `id` (uuid, primary key)
- `user_id` (uuid, FK to auth.users, unique) — the authenticated user
- `secret` (text, not null) — the TOTP shared secret (base32-encoded)
- `enabled` (boolean, default false) — whether 2FA is active
- `recovery_codes` (jsonb, default '[]') — array of hashed recovery codes
- `configured_at` (timestamptz) — when 2FA was validated/enabled
- `created_at` (timestamptz, default now())
- `updated_at` (timestamptz, default now())

## Security
- RLS enabled on user_2fa.
- Users can only read/modify their own 2FA row (auth.uid() = user_id).
- 4 separate CRUD policies for authenticated users.

## Notes
1. The TOTP secret is generated client-side and stored here.
2. Recovery codes are stored as SHA-256 hashes, not plaintext.
3. The `enabled` flag starts false — 2FA only activates after the user
   successfully verifies their first TOTP code during onboarding.
4. The `get_email_by_login` function already exists and is used by the
   login flow to resolve a login to an email for Supabase Auth.
*/
CREATE TABLE IF NOT EXISTS user_2fa (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  secret text NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  recovery_codes jsonb NOT NULL DEFAULT '[]'::jsonb,
  configured_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE user_2fa ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_2fa" ON user_2fa;
CREATE POLICY "select_own_2fa" ON user_2fa FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_2fa" ON user_2fa;
CREATE POLICY "insert_own_2fa" ON user_2fa FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_2fa" ON user_2fa;
CREATE POLICY "update_own_2fa" ON user_2fa FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_2fa" ON user_2fa;
CREATE POLICY "delete_own_2fa" ON user_2fa FOR DELETE
  TO authenticated USING (auth.uid() = user_id);
