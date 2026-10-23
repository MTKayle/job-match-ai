-- =============================================================
-- V3: Matching Improvements & Type Refinements
-- =============================================================

-- 1. Create Enums for precise typing
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'job_status') THEN
        CREATE TYPE job_status AS ENUM ('DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'cv_status') THEN
        CREATE TYPE cv_status AS ENUM ('UPLOADED', 'ACTIVE', 'ARCHIVED', 'PARSING', 'PARSED', 'FAILED');
    END IF;
END $$;

-- Convert jobs.job_status from VARCHAR to ENUM
ALTER TABLE jobs ALTER COLUMN job_status DROP DEFAULT;
ALTER TABLE jobs ALTER COLUMN job_status TYPE job_status USING job_status::job_status;
ALTER TABLE jobs ALTER COLUMN job_status SET DEFAULT 'DRAFT'::job_status;

-- Convert cvs.status from VARCHAR to ENUM
ALTER TABLE cvs ALTER COLUMN status DROP DEFAULT;
ALTER TABLE cvs ALTER COLUMN status TYPE cv_status USING status::cv_status;
ALTER TABLE cvs ALTER COLUMN status SET DEFAULT 'UPLOADED'::cv_status;

-- 2. Skills Table (Global skills normalization)
CREATE TABLE skills (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(100) NOT NULL,
    category    VARCHAR(50),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_skills_name UNIQUE (name)
);
CREATE INDEX ix_skills_name ON skills(name);

-- 3. Add skill_id FK to existing requirement/skill tables
ALTER TABLE candidate_skills ADD COLUMN skill_id UUID REFERENCES skills(id) ON DELETE RESTRICT;
ALTER TABLE job_requirements ADD COLUMN skill_id UUID REFERENCES skills(id) ON DELETE RESTRICT;

-- 4. Match Results Table
CREATE TABLE match_results (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id        UUID        NOT NULL REFERENCES candidate_profiles(id) ON DELETE CASCADE,
    job_id              UUID        NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    overall_score       NUMERIC(5,4) NOT NULL, -- 0.0000 to 1.0000
    skill_score         NUMERIC(5,4) NOT NULL,
    experience_score    NUMERIC(5,4) NOT NULL,
    education_score     NUMERIC(5,4) NOT NULL,
    explanation         TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_match_results_candidate_job UNIQUE (candidate_id, job_id)
);
CREATE INDEX ix_match_results_job_score ON match_results (job_id, overall_score DESC);
CREATE INDEX ix_match_results_candidate ON match_results (candidate_id);
