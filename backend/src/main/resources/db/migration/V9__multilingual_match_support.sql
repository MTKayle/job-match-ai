-- =============================================================
-- V9: Add Multilingual Match Support & Localized Constraints
-- =============================================================

-- 1. Candidate Job Insights: Add locale and translations columns and ensure composite unique constraint
ALTER TABLE candidate_job_insights 
    ADD COLUMN IF NOT EXISTS locale VARCHAR(10) NOT NULL DEFAULT 'vi';

ALTER TABLE candidate_job_insights 
    ADD COLUMN IF NOT EXISTS translations JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE candidate_job_insights 
    DROP CONSTRAINT IF EXISTS uq_candidate_job_insights;

ALTER TABLE candidate_job_insights 
    ADD CONSTRAINT uq_candidate_job_insights UNIQUE (candidate_id, cv_id, job_id, jd_version);

CREATE INDEX IF NOT EXISTS ix_candidate_job_insights_locale 
    ON candidate_job_insights (locale);

-- 2. Recruiter Application Screenings: Add locale and translations columns and ensure composite unique constraint
ALTER TABLE recruiter_application_screenings 
    ADD COLUMN IF NOT EXISTS locale VARCHAR(10) NOT NULL DEFAULT 'vi';

ALTER TABLE recruiter_application_screenings 
    ADD COLUMN IF NOT EXISTS translations JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE recruiter_application_screenings 
    DROP CONSTRAINT IF EXISTS uq_recruiter_app_screenings;

ALTER TABLE recruiter_application_screenings 
    ADD CONSTRAINT uq_recruiter_app_screenings UNIQUE (application_id, jd_version);

CREATE INDEX IF NOT EXISTS ix_recruiter_screenings_locale 
    ON recruiter_application_screenings (locale);
