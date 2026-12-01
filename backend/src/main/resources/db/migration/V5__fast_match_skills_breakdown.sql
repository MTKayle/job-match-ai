-- =============================================================
-- V5: Fast Match Skills Breakdown
-- =============================================================

ALTER TABLE match_results ADD COLUMN IF NOT EXISTS matched_skills JSONB DEFAULT '[]'::jsonb;
ALTER TABLE match_results ADD COLUMN IF NOT EXISTS missing_skills JSONB DEFAULT '[]'::jsonb;
