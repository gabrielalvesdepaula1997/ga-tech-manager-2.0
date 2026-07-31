/*
# 2FA Temporary Pause + Force Password Change

## Overview
1. Adds columns to user_2fa for temporarily pausing 2FA (admin-granted).
2. Creates a dedicated audit table for 2FA pause/resume events.
3. Adds a `must_change_password` flag to user_profiles so the admin
   (gabrielap) is forced to change their password on first login.

## Changes to user_2fa
- `paused` (boolean, default false) — whether 2FA validation is suspended
- `paused_until` (timestamptz, nullable) — when the pause expires
- `paused_by` (uuid, nullable, FK auth.users) — admin who granted the pause
- `paused_reason` (text, nullable) — mandatory reason for the pause
- `paused_at` (timestamptz, nullable) — when the pause was granted

## New Table: twofa_pause_audit
Logs every pause/resume event with admin info, target user, reason, duration,
IP, device, and automatic reactivation timestamp.
- `id` (uuid PK)
- `target_user_id` (uuid FK auth.users) — user whose 2FA was paused
- `admin_user_id` (uuid FK auth.users) — admin who granted the pause
- `admin_email` (text)
- `target_login` (text)
- `reason` (text, not null)
- `duration_minutes` (integer, not null)
- `paused_at` (timestamptz, default now())
- `resumes_at` (timestamptz, not null) — calculated reactivation time
- `ip_address` (text, nullable)
- `user_agent` (text, nullable)
- `resumed_at` (timestamptz, nullable) — set if manually resumed early
- `auto_resumed` (boolean, default false) — set if expired automatically

## Changes to user_profiles
- `must_change_password` (boolean, default false) — forces password change
  on next login. Set to true for the admin user gabrielap.

## Security
- RLS on twofa_pause_audit: authenticated users can read; only authenticated
  can insert (the edge function uses service role to insert audit rows).
- The user_2fa pause columns are updated via the edge function (service role),
  so RLS on user_2fa remains owner-scoped for the user's own row.

## Notes
1. The secret, QR code, and recovery codes are NEVER deleted — only the
   `paused` flag is toggled.
2. Automatic reactivation is checked at login time: if `paused_until` has
   passed, the system treats 2FA as active again and clears the pause.
3. The admin user gabrielap has must_change_password set to true.
*/

-- Add pause columns to user_2fa
ALTER TABLE user_2fa
  ADD COLUMN IF NOT EXISTS paused boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS paused_until timestamptz,
  ADD COLUMN IF NOT EXISTS paused_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS paused_reason text,
  ADD COLUMN IF NOT EXISTS paused_at timestamptz;

-- Add must_change_password to user_profiles
ALTER TABLE user_profiles
  ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false;

-- Set must_change_password = true for the admin user gabrielap
UPDATE user_profiles
SET must_change_password = true, updated_at = now()
WHERE login = 'gabrielap';

-- Create twofa_pause_audit table
CREATE TABLE IF NOT EXISTS twofa_pause_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  admin_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  admin_email text,
  target_login text NOT NULL,
  reason text NOT NULL,
  duration_minutes integer NOT NULL,
  paused_at timestamptz NOT NULL DEFAULT now(),
  resumes_at timestamptz NOT NULL,
  ip_address text,
  user_agent text,
  resumed_at timestamptz,
  auto_resumed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE twofa_pause_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_twofa_pause_audit" ON twofa_pause_audit;
CREATE POLICY "select_twofa_pause_audit" ON twofa_pause_audit
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_twofa_pause_audit" ON twofa_pause_audit;
CREATE POLICY "insert_twofa_pause_audit" ON twofa_pause_audit
  FOR INSERT TO authenticated WITH CHECK (true);

-- Index for querying pause status by user
CREATE INDEX IF NOT EXISTS idx_twofa_pause_audit_target
  ON twofa_pause_audit(target_user_id);
