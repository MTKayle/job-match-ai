-- =============================================================================
-- V15: Notification Service, Outbox Reliability & Recommendation Digest History
-- =============================================================================

-- 1. Enhance recommendation_results with freshness + matched skill preview
ALTER TABLE recommendation_results
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    ADD COLUMN IF NOT EXISTS batch_date DATE,
    ADD COLUMN IF NOT EXISTS matched_skills_preview JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS ix_recommendation_results_cand_score_desc
    ON recommendation_results (candidate_id, score DESC, updated_at DESC);

-- 2. Track which recommended jobs were already emailed in morning digests (anti-spam cooldown)
CREATE TABLE IF NOT EXISTS job_alert_sent_history (
    candidate_id UUID        NOT NULL REFERENCES candidate_profiles(id) ON DELETE CASCADE,
    job_id       UUID        NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    last_sent_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    PRIMARY KEY (candidate_id, job_id)
);

CREATE INDEX IF NOT EXISTS ix_job_alert_sent_history_last_sent
    ON job_alert_sent_history (last_sent_at DESC);

-- 3. Per-user email notification preferences & bounce suppression
CREATE TABLE IF NOT EXISTS user_notification_preferences (
    user_id                   UUID          PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    email_application_updates BOOLEAN       NOT NULL DEFAULT true,
    email_job_alerts          BOOLEAN       NOT NULL DEFAULT true,
    job_alert_frequency       VARCHAR(20)   NOT NULL DEFAULT 'DAILY',
    min_match_score           NUMERIC(4, 2) NOT NULL DEFAULT 0.60,
    email_bounced             BOOLEAN       NOT NULL DEFAULT false,
    unsubscribed_at           TIMESTAMPTZ,
    preferred_locale          VARCHAR(10)   NOT NULL DEFAULT 'vi',
    created_at                TIMESTAMPTZ   NOT NULL DEFAULT timezone('utc', now()),
    updated_at                TIMESTAMPTZ   NOT NULL DEFAULT timezone('utc', now())
);

-- 4. Email delivery audit log + idempotency guard
CREATE TABLE IF NOT EXISTS notification_logs (
    id                  UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    idempotency_key     VARCHAR(200) NOT NULL,
    user_id             UUID,
    recipient_email     VARCHAR(320) NOT NULL,
    notification_type   VARCHAR(60)  NOT NULL,
    reference_id        UUID,
    channel             VARCHAR(20)  NOT NULL DEFAULT 'EMAIL',
    status              VARCHAR(30)  NOT NULL DEFAULT 'PENDING',
    attempt_count       INTEGER      NOT NULL DEFAULT 0,
    provider_message_id VARCHAR(255),
    error_message       TEXT,
    payload_json        JSONB,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT timezone('utc', now()),
    sent_at             TIMESTAMPTZ,
    CONSTRAINT uq_notification_logs_idempotency UNIQUE (idempotency_key)
);

CREATE INDEX IF NOT EXISTS ix_notification_logs_user_created
    ON notification_logs (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_notification_logs_status_created
    ON notification_logs (status, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_notification_logs_provider_msg_id
    ON notification_logs (provider_message_id)
    WHERE provider_message_id IS NOT NULL;

-- 5. Transactional Outbox for guaranteed Kafka delivery on core domain mutations
CREATE TABLE IF NOT EXISTS outbox_events (
    id             UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    aggregate_type VARCHAR(50)  NOT NULL,
    aggregate_id   UUID         NOT NULL,
    event_type     VARCHAR(60)  NOT NULL,
    topic          VARCHAR(120) NOT NULL,
    partition_key  VARCHAR(120),
    payload_json   TEXT         NOT NULL,
    status         VARCHAR(20)  NOT NULL DEFAULT 'PENDING',
    retry_count    INTEGER      NOT NULL DEFAULT 0,
    last_error     TEXT,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT timezone('utc', now()),
    published_at   TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS ix_outbox_events_pending_created
    ON outbox_events (created_at ASC)
    WHERE status = 'PENDING';
