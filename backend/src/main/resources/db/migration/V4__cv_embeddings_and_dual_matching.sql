-- =============================================================
-- V4: CV Embeddings, Profile Separation, Deduplication & Dual Matching
-- =============================================================

-- 0. Ensure vector extension exists
CREATE EXTENSION IF NOT EXISTS vector;

-- 1. Deduplication columns for CVs
ALTER TABLE cvs 
    ADD COLUMN IF NOT EXISTS file_hash VARCHAR(64),
    ADD COLUMN IF NOT EXISTS text_hash VARCHAR(64);

CREATE INDEX IF NOT EXISTS ix_cvs_candidate_file_hash ON cvs (candidate_id, file_hash);
CREATE INDEX IF NOT EXISTS ix_cvs_candidate_text_hash ON cvs (candidate_id, text_hash);

-- 2. Versioning & Locking fields
ALTER TABLE jobs 
    ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;

ALTER TABLE applications 
    ADD COLUMN IF NOT EXISTS is_locked BOOLEAN NOT NULL DEFAULT FALSE;

-- 3. Candidate Profile Embeddings (for Job Browsing & Recommendations)
CREATE TABLE IF NOT EXISTS candidate_profile_embeddings (
    id              UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id    UUID            NOT NULL REFERENCES candidate_profiles(id) ON DELETE CASCADE,
    section         VARCHAR(50)     NOT NULL,
    source_text     TEXT            NOT NULL,
    embedding       vector(768)     NOT NULL,
    model_name      VARCHAR(100)    NOT NULL DEFAULT 'models/text-embedding-004',
    created_at      TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS ix_candidate_profile_embeddings_cand_section 
    ON candidate_profile_embeddings (candidate_id, section);

CREATE INDEX IF NOT EXISTS ix_candidate_profile_embeddings_embedding 
    ON candidate_profile_embeddings 
    USING hnsw (embedding vector_cosine_ops) 
    WITH (m = 16, ef_construction = 64);

-- 4. CV Embeddings (for specific Application submissions & CV-level Fast/Deep Match)
CREATE TABLE IF NOT EXISTS cv_embeddings (
    id              UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    cv_id           UUID            NOT NULL REFERENCES cvs(id) ON DELETE CASCADE,
    candidate_id    UUID            NOT NULL REFERENCES candidate_profiles(id) ON DELETE CASCADE,
    section         VARCHAR(50)     NOT NULL,
    source_text     TEXT            NOT NULL,
    embedding       vector(768)     NOT NULL,
    model_name      VARCHAR(100)    NOT NULL DEFAULT 'models/text-embedding-004',
    created_at      TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS ix_cv_embeddings_cv_section 
    ON cv_embeddings (cv_id, section);

CREATE INDEX IF NOT EXISTS ix_cv_embeddings_candidate 
    ON cv_embeddings (candidate_id);

CREATE INDEX IF NOT EXISTS ix_cv_embeddings_embedding 
    ON cv_embeddings 
    USING hnsw (embedding vector_cosine_ops) 
    WITH (m = 16, ef_construction = 64);

-- 5. Application Matches (Snapshot scores at application time)
CREATE TABLE IF NOT EXISTS application_matches (
    id                  UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id      UUID            NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
    cv_id               UUID            NOT NULL REFERENCES cvs(id) ON DELETE RESTRICT,
    overall_score       NUMERIC(5,4)    NOT NULL,
    skill_score         NUMERIC(5,4)    NOT NULL,
    experience_score    NUMERIC(5,4)    NOT NULL,
    education_score     NUMERIC(5,4)    NOT NULL,
    created_at          TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now()),
    updated_at          TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_application_matches_application UNIQUE (application_id)
);

CREATE INDEX IF NOT EXISTS ix_application_matches_cv 
    ON application_matches (cv_id);

-- 6. Candidate Job Insights (B2C: Private to Candidate - Career Coach & Interview Advisory)
CREATE TABLE IF NOT EXISTS candidate_job_insights (
    id                          UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id                UUID            NOT NULL REFERENCES candidate_profiles(id) ON DELETE CASCADE,
    cv_id                       UUID            NOT NULL REFERENCES cvs(id) ON DELETE CASCADE,
    job_id                      UUID            NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    jd_version                  INTEGER         NOT NULL DEFAULT 1,
    match_score                 NUMERIC(5,4)    NOT NULL,
    strengths                   JSONB           NOT NULL DEFAULT '[]'::jsonb,
    skill_gaps                  JSONB           NOT NULL DEFAULT '[]'::jsonb,
    cv_customization_tips       JSONB           NOT NULL DEFAULT '[]'::jsonb,
    interview_talking_points    JSONB           NOT NULL DEFAULT '[]'::jsonb,
    created_at                  TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now()),
    updated_at                  TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_candidate_job_insights UNIQUE (candidate_id, cv_id, job_id, jd_version)
);

CREATE INDEX IF NOT EXISTS ix_candidate_job_insights_candidate_job 
    ON candidate_job_insights (candidate_id, job_id);

CREATE INDEX IF NOT EXISTS ix_candidate_job_insights_cv 
    ON candidate_job_insights (cv_id);

-- 7. Recruiter Application Screenings (B2B: Private to Recruiter - Vetting, Risk Flags & Interview Questions)
CREATE TABLE IF NOT EXISTS recruiter_application_screenings (
    id                              UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    recruiter_id                    UUID            NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    application_id                  UUID            NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
    job_id                          UUID            NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    cv_id                           UUID            REFERENCES cvs(id) ON DELETE SET NULL,
    jd_version                      INTEGER         NOT NULL DEFAULT 1,
    hiring_recommendation           VARCHAR(50)     NOT NULL,
    risk_analysis                   JSONB           NOT NULL DEFAULT '{}'::jsonb,
    technical_fit_summary           TEXT            NOT NULL,
    suggested_interview_questions   JSONB           NOT NULL DEFAULT '[]'::jsonb,
    is_stale                        BOOLEAN         NOT NULL DEFAULT FALSE,
    created_at                      TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now()),
    updated_at                      TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_recruiter_app_screenings UNIQUE (application_id, jd_version)
);

CREATE INDEX IF NOT EXISTS ix_recruiter_screenings_recruiter 
    ON recruiter_application_screenings (recruiter_id);

CREATE INDEX IF NOT EXISTS ix_recruiter_screenings_job 
    ON recruiter_application_screenings (job_id);

CREATE INDEX IF NOT EXISTS ix_recruiter_screenings_cv 
    ON recruiter_application_screenings (cv_id);

