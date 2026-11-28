-- =============================================================================
-- V16: Password Reset OTP & Resend Rate-Limit Management
-- =============================================================================

CREATE TABLE IF NOT EXISTS password_reset_otps (
    id                UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID         REFERENCES users(id) ON DELETE CASCADE,
    email             VARCHAR(320) NOT NULL,
    otp_hash          VARCHAR(128) NOT NULL,
    reset_token_hash  VARCHAR(128),
    attempt_count     INTEGER      NOT NULL DEFAULT 0,
    max_attempts      INTEGER      NOT NULL DEFAULT 5,
    expires_at        TIMESTAMPTZ  NOT NULL,
    reset_expires_at  TIMESTAMPTZ,
    verified_at       TIMESTAMPTZ,
    consumed_at       TIMESTAMPTZ,
    invalidated_at    TIMESTAMPTZ,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS ix_password_reset_otps_email_created
    ON password_reset_otps (email, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_password_reset_otps_active
    ON password_reset_otps (email, expires_at DESC)
    WHERE consumed_at IS NULL AND invalidated_at IS NULL;
