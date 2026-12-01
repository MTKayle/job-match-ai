-- =============================================================
-- V11: Ensure AI vector/recommendation tables, job experience
--      columns, and application cover_note exist idempotently.
-- Matches ai-service/alembic/versions/0004_embeddings.py 100%.
-- =============================================================

CREATE EXTENSION IF NOT EXISTS vector;

-- 1. Ensure job experience columns exist
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS experience_min INTEGER;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS experience_max INTEGER;

-- 2. Add cover_note column to applications
ALTER TABLE applications ADD COLUMN IF NOT EXISTS cover_note TEXT;

-- 3. Ensure job_embeddings table & indexes exist
CREATE TABLE IF NOT EXISTS job_embeddings (
    id          UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id      UUID            NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    section     VARCHAR(50)     NOT NULL,
    source_text TEXT            NOT NULL,
    embedding   vector(768)     NOT NULL,
    model_name  VARCHAR(100)    NOT NULL,
    created_at  TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS ix_job_embeddings_job_id
    ON job_embeddings (job_id);

CREATE INDEX IF NOT EXISTS ix_job_embeddings_job_section
    ON job_embeddings (job_id, section);

CREATE INDEX IF NOT EXISTS ix_job_embeddings_embedding
    ON job_embeddings
    USING hnsw (embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);

-- 4. Ensure recommendation_results table & indexes exist
CREATE TABLE IF NOT EXISTS recommendation_results (
    id           UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id UUID           NOT NULL REFERENCES candidate_profiles(id) ON DELETE CASCADE,
    job_id       UUID           NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    score        NUMERIC(5,4)   NOT NULL,
    match_type   VARCHAR(50)    NOT NULL DEFAULT 'FAST_MATCH',
    created_at   TIMESTAMPTZ    NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_recommendation_results_candidate_job UNIQUE (candidate_id, job_id)
);

CREATE INDEX IF NOT EXISTS ix_recommendation_results_candidate_id
    ON recommendation_results (candidate_id);

CREATE INDEX IF NOT EXISTS ix_recommendation_results_job_id
    ON recommendation_results (job_id);

CREATE INDEX IF NOT EXISTS ix_recommendation_results_candidate_score
    ON recommendation_results (candidate_id, score);

CREATE INDEX IF NOT EXISTS ix_recommendation_results_job_score
    ON recommendation_results (job_id, score);
