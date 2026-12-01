-- =============================================================
-- V8: Add Skills Breakdown & Explanation to Application Matches
-- =============================================================

ALTER TABLE application_matches ADD COLUMN IF NOT EXISTS matched_skills JSONB DEFAULT '[]'::jsonb;
ALTER TABLE application_matches ADD COLUMN IF NOT EXISTS missing_skills JSONB DEFAULT '[]'::jsonb;
ALTER TABLE application_matches ADD COLUMN IF NOT EXISTS explanation TEXT;
