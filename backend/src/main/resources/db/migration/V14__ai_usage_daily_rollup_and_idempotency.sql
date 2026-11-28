-- =============================================================================
-- V14: Daily Rollup Tables & Idempotent Kafka Batch Ingestion for AI Usage
-- =============================================================================

-- 1. Idempotency key để chống trùng lặp khi Kafka retry hoặc Cronjob đối soát
ALTER TABLE ai_usage_logs
    ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(120);

CREATE UNIQUE INDEX IF NOT EXISTS uq_ai_usage_logs_idempotency_key
    ON ai_usage_logs (idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_created_desc
    ON ai_usage_logs (created_at DESC);

-- 2. Bảng Rollup tổng hợp theo Ngày x Tính năng x Model (Dashboard chính đọc từ bảng này)
CREATE TABLE IF NOT EXISTS ai_usage_daily_summary (
    summary_date              DATE         NOT NULL,
    feature_key               VARCHAR(50)  NOT NULL,
    model_id                  VARCHAR(100) NOT NULL,
    total_requests            BIGINT       NOT NULL DEFAULT 0,
    total_input_tokens        BIGINT       NOT NULL DEFAULT 0,
    total_output_tokens       BIGINT       NOT NULL DEFAULT 0,
    total_cached_tokens       BIGINT       NOT NULL DEFAULT 0,
    total_thoughts_tokens     BIGINT       NOT NULL DEFAULT 0,
    total_audio_input_tokens  BIGINT       NOT NULL DEFAULT 0,
    total_audio_output_tokens BIGINT       NOT NULL DEFAULT 0,
    total_duration_secs       BIGINT       NOT NULL DEFAULT 0,
    total_cost_usd_micro      BIGINT       NOT NULL DEFAULT 0,
    updated_at                TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    PRIMARY KEY (summary_date, feature_key, model_id)
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_daily_summary_date
    ON ai_usage_daily_summary (summary_date DESC);

-- 3. Bảng Rollup tổng hợp theo Ngày x User (phục vụ Top Users & Cảnh báo lỗ biên)
CREATE TABLE IF NOT EXISTS ai_usage_user_daily_summary (
    summary_date         DATE        NOT NULL,
    user_id              UUID        NOT NULL,
    total_calls          BIGINT      NOT NULL DEFAULT 0,
    total_tokens         BIGINT      NOT NULL DEFAULT 0,
    total_duration_secs  BIGINT      NOT NULL DEFAULT 0,
    total_cost_usd_micro BIGINT      NOT NULL DEFAULT 0,
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (summary_date, user_id)
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_user_daily_summary_date
    ON ai_usage_user_daily_summary (summary_date DESC);

-- 4. Backfill dữ liệu lịch sử (nếu đã phát sinh trước V14)
INSERT INTO ai_usage_daily_summary (
    summary_date, feature_key, model_id,
    total_requests, total_input_tokens, total_output_tokens,
    total_cached_tokens, total_thoughts_tokens,
    total_audio_input_tokens, total_audio_output_tokens,
    total_duration_secs, total_cost_usd_micro, updated_at
)
SELECT
    (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS summary_date,
    feature_key,
    COALESCE(model_id, 'gemini-3.5-flash-lite') AS model_id,
    COUNT(*)::bigint,
    COALESCE(SUM(input_tokens), 0)::bigint,
    COALESCE(SUM(output_tokens), 0)::bigint,
    COALESCE(SUM(cached_tokens), 0)::bigint,
    COALESCE(SUM(thoughts_tokens), 0)::bigint,
    COALESCE(SUM(audio_input_tokens), 0)::bigint,
    COALESCE(SUM(audio_output_tokens), 0)::bigint,
    COALESCE(SUM(duration_secs), 0)::bigint,
    COALESCE(SUM(cost_usd_micro), 0)::bigint,
    NOW()
FROM ai_usage_logs
GROUP BY 1, 2, 3
ON CONFLICT (summary_date, feature_key, model_id) DO NOTHING;

INSERT INTO ai_usage_user_daily_summary (
    summary_date, user_id, total_calls, total_tokens,
    total_duration_secs, total_cost_usd_micro, updated_at
)
SELECT
    (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS summary_date,
    user_id,
    COUNT(*)::bigint,
    COALESCE(SUM(input_tokens + output_tokens + thoughts_tokens), 0)::bigint,
    COALESCE(SUM(duration_secs), 0)::bigint,
    COALESCE(SUM(cost_usd_micro), 0)::bigint,
    NOW()
FROM ai_usage_logs
WHERE user_id IS NOT NULL
GROUP BY 1, 2
ON CONFLICT (summary_date, user_id) DO NOTHING;
