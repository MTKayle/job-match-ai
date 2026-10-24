-- =============================================================
-- V7: Allow Null Education Score for Optional/N/A Criteria
-- =============================================================

ALTER TABLE match_results ALTER COLUMN education_score DROP NOT NULL;
ALTER TABLE match_results ADD COLUMN IF NOT EXISTS education_status VARCHAR(30) DEFAULT 'SCORED';

ALTER TABLE application_matches ALTER COLUMN education_score DROP NOT NULL;
