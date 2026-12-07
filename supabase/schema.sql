-- ============================================================================
-- BugFlow QA — Supabase PostgreSQL Schema & Storage Setup (Free-Tier Ready)
-- Run this script in Supabase SQL Editor (https://supabase.com/dashboard)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Projects table
CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  share_token TEXT UNIQUE NOT NULL,
  access_pin TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE projects ADD COLUMN IF NOT EXISTS access_pin TEXT;

CREATE INDEX IF NOT EXISTS idx_projects_share_token ON projects(share_token);

-- 2. Bugs table
CREATE TABLE IF NOT EXISTS bugs (
  id SERIAL PRIMARY KEY,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  bug_code TEXT NOT NULL, -- e.g., 'BUG-001'
  platform TEXT NOT NULL CHECK (platform IN ('Website', 'Mobile Web', 'Admin Panel/CMS', 'Apps')),
  actual_result TEXT NOT NULL,
  expected_result TEXT NOT NULL,
  documentation JSONB DEFAULT '[]'::jsonb, -- Array of {id, url, type: 'image'|'video', name, size, storagePath}
  reference_url TEXT,
  dev_status TEXT NOT NULL DEFAULT 'Need to Fix' CHECK (dev_status IN ('Need to Fix', 'Progress Fixing', 'Done Fixing', 'On Hold')),
  priority TEXT NOT NULL DEFAULT 'P2 - Medium' CHECK (priority IN ('P1 - High', 'P2 - Medium', 'P3 - Low')),
  qa_status TEXT NOT NULL DEFAULT 'Submitted' CHECK (qa_status IN ('Submitted', 'On Testing', 'Failed', 'Retesting', 'Done')),
  note TEXT,
  dev_note TEXT,
  qa_note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE bugs ADD COLUMN IF NOT EXISTS dev_note TEXT;
ALTER TABLE bugs ADD COLUMN IF NOT EXISTS qa_note TEXT;

CREATE INDEX IF NOT EXISTS idx_bugs_project_id ON bugs(project_id);
CREATE INDEX IF NOT EXISTS idx_bugs_statuses ON bugs(project_id, dev_status, qa_status);

-- 3. Auto-update updated_at trigger
CREATE OR REPLACE FUNCTION set_bugs_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_bugs_updated_at ON bugs;
CREATE TRIGGER trg_bugs_updated_at
  BEFORE UPDATE ON bugs
  FOR EACH ROW
  EXECUTE FUNCTION set_bugs_updated_at();

-- 4. Enable Supabase Realtime on bugs table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'bugs'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE bugs;
  END IF;
END $$;

-- 5. Row Level Security (Shareable Project Link MVP)
-- Allows instant access via share_token without heavy auth setup.
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE bugs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public MVP access to projects" ON projects;
CREATE POLICY "Public MVP access to projects"
  ON projects FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Public MVP access to bugs" ON bugs;
CREATE POLICY "Public MVP access to bugs"
  ON bugs FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

-- 6. Storage Bucket for Inline Bug Screenshots & Videos
INSERT INTO storage.buckets (id, name, public)
VALUES ('bug-media', 'bug-media', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public read bug-media" ON storage.objects;
CREATE POLICY "Public read bug-media"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'bug-media');

DROP POLICY IF EXISTS "Public upload bug-media" ON storage.objects;
CREATE POLICY "Public upload bug-media"
  ON storage.objects FOR INSERT
  TO anon, authenticated
  WITH CHECK (bucket_id = 'bug-media');

DROP POLICY IF EXISTS "Public delete bug-media" ON storage.objects;
CREATE POLICY "Public delete bug-media"
  ON storage.objects FOR DELETE
  TO anon, authenticated
  USING (bucket_id = 'bug-media');
