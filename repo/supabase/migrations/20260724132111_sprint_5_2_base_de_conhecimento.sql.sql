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
- title (text, NOT NULL) — título do item
- category (text, NOT NULL) — categoria (procedimentos, firmwares, etc.)
- brand (text, nullable) — marca
- model (text, nullable) — modelo
- tags (text[], nullable, DEFAULT '{}') — tags/etiquetas
- description (text, nullable) — descrição rica
- notes (text, nullable) — observações
- item_type (text, NOT NULL DEFAULT 'arquivo') — 'arquivo' | 'link'
- file_path (text, nullable) — Supabase Storage path for uploaded files
- file_url (text, nullable) — public/signed URL for the file
- file_name (text, nullable) — original file name
- file_size (bigint, nullable) — file size in bytes
- file_type (text, nullable) — MIME type
- external_url (text, nullable) — URL for link-type items
- is_favorite (boolean, NOT NULL DEFAULT false) — quick-favorite flag
- deleted_at (timestamptz, nullable) — soft delete
- deleted_by (uuid, nullable, FK auth.users ON DELETE SET NULL)
- created_at (timestamptz, NOT NULL DEFAULT now())
- updated_at (timestamptz, NOT NULL DEFAULT now())

CHECK constraint on category ensures only the 12 allowed values.
CHECK constraint on item_type ensures 'arquivo' or 'link'.

### 2. knowledge_favorites
Per-user favorites (many-to-many between users and knowledge_base items).

Columns:
- id (uuid, PK)
- owner_id (uuid, NOT NULL DEFAULT auth.uid(), FK auth.users ON DELETE CASCADE)
- knowledge_base_id (uuid, NOT NULL, FK knowledge_base ON DELETE CASCADE)
- created_at (timestamptz, NOT NULL DEFAULT now())
- UNIQUE(owner_id, knowledge_base_id) — one favorite per user per item

## Security
- RLS enabled on both tables.
- 4 owner-scoped CRUD policies each (TO authenticated, auth.uid() = owner_id).
- owner_id defaults to auth.uid() so inserts work without explicit owner.

## Storage Bucket
- Creates a `knowledge-base` storage bucket (public read, authenticated write).
- Storage policies for SELECT/INSERT/UPDATE/DELETE on the bucket.

## Important Notes
1. All statements are idempotent (IF NOT EXISTS / DROP IF EXISTS).
2. No existing tables are dropped or altered — catalog_parts remains intact.
3. The `tags` column uses PostgreSQL text[] array type for efficient tag queries.
4. The `is_favorite` column is a quick flag; the knowledge_favorites table
   provides proper per-user favorites tracking.
5. Storage bucket is created as public so file URLs are directly accessible.
*/
