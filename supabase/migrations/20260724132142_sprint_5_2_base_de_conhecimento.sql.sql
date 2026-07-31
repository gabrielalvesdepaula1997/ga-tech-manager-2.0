/*
# Sprint 5.2 — Base de Conhecimento (Knowledge Base)

## Overview
Replaces the "Catálogo Técnico" module with a full knowledge base repository.
The old `catalog_parts` table remains in the database (referenced by
part_compatibility, part_quality, part_tests via FK) but is no longer used
from the frontend.

## New Tables (2)

### 1. knowledge_base
Repository of technical knowledge items — procedures, firmwares, binaries,
schematics, boardviews, documents, videos, audios, links, known defects,
tools, and technical notes.

Columns:
- id (uuid, PK)
- owner_id (uuid, NOT NULL DEFAULT auth.uid(), FK auth.users ON DELETE CASCADE)
- title (text, NOT NULL)
- category (text, NOT NULL) — one of 12 categories
- brand (text, nullable)
- model (text, nullable)
- tags (text[], nullable, DEFAULT '{}')
- description (text, nullable)
- notes (text, nullable)
- item_type (text, NOT NULL DEFAULT 'arquivo') — 'arquivo' | 'link'
- file_path (text, nullable) — Supabase Storage path
- file_url (text, nullable) — accessible URL
- file_name (text, nullable) — original file name
- file_size (bigint, nullable)
- file_type (text, nullable) — MIME type
- external_url (text, nullable) — URL for link-type items
- is_favorite (boolean, NOT NULL DEFAULT false)
- deleted_at (timestamptz, nullable) — soft delete
- deleted_by (uuid, nullable, FK auth.users ON DELETE SET NULL)
- created_at (timestamptz, NOT NULL DEFAULT now())
- updated_at (timestamptz, NOT NULL DEFAULT now())

### 2. knowledge_favorites
Per-user favorites (many-to-many between users and knowledge_base items).

Columns:
- id (uuid, PK)
- owner_id (uuid, NOT NULL DEFAULT auth.uid(), FK auth.users ON DELETE CASCADE)
- knowledge_base_id (uuid, NOT NULL, FK knowledge_base ON DELETE CASCADE)
- created_at (timestamptz, NOT NULL DEFAULT now())
- UNIQUE(owner_id, knowledge_base_id)

## Security
- RLS enabled on both tables.
- 4 owner-scoped CRUD policies each (TO authenticated, auth.uid() = owner_id).
- owner_id defaults to auth.uid() so inserts work without explicit owner.

## Storage
- Creates a `knowledge-base` storage bucket (public read, authenticated write).

## Important Notes
1. All statements are idempotent (IF NOT EXISTS / DROP IF EXISTS).
2. No existing tables are dropped or altered — catalog_parts remains intact.
3. The `tags` column uses PostgreSQL text[] array type for efficient tag queries.
4. The knowledge_favorites table provides proper per-user favorites tracking.
*/

-- =========================
-- knowledge_base table
-- =========================
CREATE TABLE IF NOT EXISTS knowledge_base (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  category text NOT NULL CHECK (
    category IN (
      'procedimentos',
      'firmwares',
      'binarios',
      'esquemas_eletricos',
      'boardviews',
      'documentos',
      'videos',
      'audios',
      'links',
      'defeitos_conhecidos',
      'ferramentas',
      'notas_tecnicas'
    )
  ),
  brand text,
  model text,
  tags text[] DEFAULT '{}',
  description text,
  notes text,
  item_type text NOT NULL DEFAULT 'arquivo'
    CHECK (item_type IN ('arquivo', 'link')),
  file_path text,
  file_url text,
  file_name text,
  file_size bigint,
  file_type text,
  external_url text,
  is_favorite boolean NOT NULL DEFAULT false,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE knowledge_base ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_kb_owner ON knowledge_base(owner_id);
CREATE INDEX IF NOT EXISTS idx_kb_category ON knowledge_base(category);
CREATE INDEX IF NOT EXISTS idx_kb_brand ON knowledge_base(brand);
CREATE INDEX IF NOT EXISTS idx_kb_model ON knowledge_base(model);
CREATE INDEX IF NOT EXISTS idx_kb_item_type ON knowledge_base(item_type);
CREATE INDEX IF NOT EXISTS idx_kb_favorite ON knowledge_base(is_favorite);
CREATE INDEX IF NOT EXISTS idx_kb_deleted ON knowledge_base(deleted_at);
CREATE INDEX IF NOT EXISTS idx_kb_tags ON knowledge_base USING GIN(tags);

DROP POLICY IF EXISTS "select_own_knowledge_base" ON knowledge_base;
CREATE POLICY "select_own_knowledge_base" ON knowledge_base FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "insert_own_knowledge_base" ON knowledge_base;
CREATE POLICY "insert_own_knowledge_base" ON knowledge_base FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "update_own_knowledge_base" ON knowledge_base;
CREATE POLICY "update_own_knowledge_base" ON knowledge_base FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "delete_own_knowledge_base" ON knowledge_base;
CREATE POLICY "delete_own_knowledge_base" ON knowledge_base FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

DROP TRIGGER IF EXISTS trg_kb_updated ON knowledge_base;
CREATE TRIGGER trg_kb_updated BEFORE UPDATE ON knowledge_base
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =========================
-- knowledge_favorites table
-- =========================
CREATE TABLE IF NOT EXISTS knowledge_favorites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  knowledge_base_id uuid NOT NULL REFERENCES knowledge_base(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(owner_id, knowledge_base_id)
);

ALTER TABLE knowledge_favorites ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_kb_fav_owner ON knowledge_favorites(owner_id);
CREATE INDEX IF NOT EXISTS idx_kb_fav_item ON knowledge_favorites(knowledge_base_id);

DROP POLICY IF EXISTS "select_own_kb_favorites" ON knowledge_favorites;
CREATE POLICY "select_own_kb_favorites" ON knowledge_favorites FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "insert_own_kb_favorites" ON knowledge_favorites;
CREATE POLICY "insert_own_kb_favorites" ON knowledge_favorites FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "update_own_kb_favorites" ON knowledge_favorites;
CREATE POLICY "update_own_kb_favorites" ON knowledge_favorites FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "delete_own_kb_favorites" ON knowledge_favorites;
CREATE POLICY "delete_own_kb_favorites" ON knowledge_favorites FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- =========================
-- Storage bucket: knowledge-base
-- =========================
INSERT INTO storage.buckets (id, name, public)
VALUES ('knowledge-base', 'knowledge-base', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "kb_storage_select" ON storage.objects;
CREATE POLICY "kb_storage_select" ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'knowledge-base');

DROP POLICY IF EXISTS "kb_storage_insert" ON storage.objects;
CREATE POLICY "kb_storage_insert" ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'knowledge-base');

DROP POLICY IF EXISTS "kb_storage_update" ON storage.objects;
CREATE POLICY "kb_storage_update" ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'knowledge-base')
  WITH CHECK (bucket_id = 'knowledge-base');

DROP POLICY IF EXISTS "kb_storage_delete" ON storage.objects;
CREATE POLICY "kb_storage_delete" ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'knowledge-base');
