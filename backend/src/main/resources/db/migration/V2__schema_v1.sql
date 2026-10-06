-- =============================================================
-- V2: Full domain schema (mirrors Alembic 0002_schema_v1)
-- Managed by: Flyway (Java Core)
-- =============================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS vector;

-- Enums
CREATE TYPE user_role AS ENUM ('CANDIDATE', 'RECRUITER', 'ADMIN');
CREATE TYPE application_status AS ENUM ('APPLIED', 'SCREENING', 'SHORTLISTED', 'INTERVIEW', 'ACCEPTED', 'REJECTED');

-- =============================================================
-- AUTH
-- =============================================================

CREATE TABLE users (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    email           VARCHAR(320) NOT NULL,
    password_hash   VARCHAR(255) NOT NULL,
    full_name       VARCHAR(255) NOT NULL,
    role            user_role   NOT NULL DEFAULT 'CANDIDATE',
    is_active       BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_users_email UNIQUE (email)
);
CREATE INDEX ix_users_email ON users (email);

CREATE TABLE refresh_tokens (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    jti         VARCHAR(36) NOT NULL,
    token_hash  VARCHAR(64) NOT NULL,
    expires_at  TIMESTAMPTZ NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    revoked_at  TIMESTAMPTZ,
    CONSTRAINT uq_refresh_tokens_jti  UNIQUE (jti),
    CONSTRAINT uq_refresh_tokens_hash UNIQUE (token_hash)
);
CREATE INDEX ix_refresh_tokens_user_active ON refresh_tokens (user_id, revoked_at);

-- =============================================================
-- CANDIDATE
-- =============================================================

CREATE TABLE candidate_profiles (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    headline    VARCHAR(255),
    location    VARCHAR(255),
    summary     TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_candidate_profiles_user UNIQUE (user_id)
);

CREATE TABLE cvs (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id        UUID        NOT NULL REFERENCES candidate_profiles(id) ON DELETE CASCADE,
    object_key          VARCHAR(1024) NOT NULL,
    original_filename   VARCHAR(512)  NOT NULL,
    content_type        VARCHAR(100)  NOT NULL,
    metadata            JSONB         NOT NULL DEFAULT '{}',
    version             INTEGER       NOT NULL DEFAULT 1,
    status              VARCHAR(50)   NOT NULL DEFAULT 'UPLOADED',
    ai_processing_status VARCHAR(30)  NOT NULL DEFAULT 'PENDING',
    created_at          TIMESTAMPTZ   NOT NULL DEFAULT timezone('utc', now()),
    updated_at          TIMESTAMPTZ   NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_cvs_object_key UNIQUE (object_key)
);
CREATE INDEX ix_cvs_candidate_status ON cvs (candidate_id, status);

CREATE TABLE experiences (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id    UUID        NOT NULL REFERENCES candidate_profiles(id) ON DELETE CASCADE,
    company_name    VARCHAR(255) NOT NULL,
    title           VARCHAR(255) NOT NULL,
    started_on      DATE        NOT NULL,
    ended_on        DATE,
    description     TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
CREATE INDEX ix_experiences_candidate ON experiences (candidate_id);

CREATE TABLE educations (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id    UUID        NOT NULL REFERENCES candidate_profiles(id) ON DELETE CASCADE,
    institution     VARCHAR(255) NOT NULL,
    degree          VARCHAR(255) NOT NULL,
    field_of_study  VARCHAR(255),
    started_on      DATE,
    ended_on        DATE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
CREATE INDEX ix_educations_candidate ON educations (candidate_id);

CREATE TABLE candidate_skills (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id    UUID        NOT NULL REFERENCES candidate_profiles(id) ON DELETE CASCADE,
    name            VARCHAR(100) NOT NULL,
    proficiency     VARCHAR(50),
    years_experience INTEGER,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_candidate_skill_name UNIQUE (candidate_id, name)
);
CREATE INDEX ix_candidate_skills_candidate ON candidate_skills (candidate_id);

CREATE TABLE certificates (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id    UUID        NOT NULL REFERENCES candidate_profiles(id) ON DELETE CASCADE,
    name            VARCHAR(255) NOT NULL,
    issuer          VARCHAR(255),
    issued_on       DATE,
    expiry_date     DATE,
    credential_id   VARCHAR(255),
    credential_url  VARCHAR(1024),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
CREATE INDEX ix_certificates_candidate ON certificates (candidate_id);

CREATE TABLE languages (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id    UUID        NOT NULL REFERENCES candidate_profiles(id) ON DELETE CASCADE,
    name            VARCHAR(100) NOT NULL,
    proficiency     VARCHAR(50)  NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_candidate_language_name UNIQUE (candidate_id, name)
);
CREATE INDEX ix_languages_candidate ON languages (candidate_id);

-- =============================================================
-- RECRUITMENT
-- =============================================================

CREATE TABLE companies (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(255) NOT NULL,
    website     VARCHAR(1024),
    description TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_companies_name UNIQUE (name)
);

CREATE TABLE recruiter_profiles (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    company_id  UUID        NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    title       VARCHAR(255),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_recruiter_profiles_user UNIQUE (user_id)
);
CREATE INDEX ix_recruiter_profiles_company ON recruiter_profiles (company_id);

CREATE TABLE jobs (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id      UUID        NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    created_by      UUID        NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    title           VARCHAR(255) NOT NULL,
    description     TEXT        NOT NULL,
    location        VARCHAR(255),
    job_status      VARCHAR(30)  NOT NULL DEFAULT 'DRAFT',
    job_type        VARCHAR(30),
    job_level       VARCHAR(30),
    salary_min      INTEGER,
    salary_max      INTEGER,
    salary_currency VARCHAR(10),
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    closes_on       DATE,
    ai_processing_status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT timezone('utc', now()),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT timezone('utc', now())
);
CREATE INDEX ix_jobs_company_status ON jobs (company_id, job_status);
CREATE INDEX ix_jobs_created_by ON jobs (created_by);

CREATE TABLE job_requirements (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id          UUID        NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    category        VARCHAR(50)  NOT NULL,
    name            VARCHAR(255) NOT NULL,
    minimum_years   INTEGER,
    minimum_proficiency VARCHAR(50),
    is_required     BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT timezone('utc', now()),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_job_requirement UNIQUE (job_id, category, name)
);
CREATE INDEX ix_job_requirements_job ON job_requirements (job_id);

-- =============================================================
-- APPLICATION
-- =============================================================

CREATE TABLE applications (
    id              UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id    UUID            NOT NULL REFERENCES candidate_profiles(id) ON DELETE CASCADE,
    job_id          UUID            NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    cv_id           UUID            REFERENCES cvs(id) ON DELETE RESTRICT,
    status          application_status NOT NULL DEFAULT 'APPLIED',
    created_at      TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now()),
    updated_at      TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_application_candidate_job UNIQUE (candidate_id, job_id)
);
CREATE INDEX ix_applications_job_status ON applications (job_id, status);
CREATE INDEX ix_applications_candidate ON applications (candidate_id);

CREATE TABLE application_status_history (
    id              UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id  UUID            NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
    from_status     application_status,
    to_status       application_status NOT NULL,
    changed_by      UUID            REFERENCES users(id) ON DELETE SET NULL,
    note            TEXT,
    created_at      TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now()),
    updated_at      TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now())
);
CREATE INDEX ix_application_status_history_application_created
    ON application_status_history (application_id, created_at);

-- =============================================================
-- MATCHING
-- =============================================================

CREATE TABLE matching_weights (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    key         VARCHAR(50) NOT NULL,
    weight      NUMERIC(4,3) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_matching_weights_key UNIQUE (key),
    CONSTRAINT ck_matching_weight_range CHECK (weight >= 0 AND weight <= 1)
);

INSERT INTO matching_weights (id, key, weight) VALUES
    (gen_random_uuid(), 'skills',       0.450),
    (gen_random_uuid(), 'experience',   0.250),
    (gen_random_uuid(), 'education',    0.150),
    (gen_random_uuid(), 'languages',    0.100),
    (gen_random_uuid(), 'certificates', 0.050);

-- =============================================================
-- NOTE: AI/Embedding tables (candidate_embeddings, job_embeddings,
-- match_results) are managed by Alembic (Python AI service) in
-- migration 0004_embeddings.py and onward.
-- =============================================================
