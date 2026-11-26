-- =============================================================================
-- V13: AI Model Pricing Catalog & Modality-Aware AI Usage Logs
-- =============================================================================

-- 1. Cho phép ai_usage_logs ghi nhận cả anonymous chat & system batch tasks (user_id = NULL)
ALTER TABLE ai_usage_logs
    ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE ai_usage_logs
    ADD COLUMN IF NOT EXISTS cached_tokens       INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS thoughts_tokens     INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS audio_input_tokens  INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS audio_output_tokens INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS tool_use_tokens     INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS token_source        VARCHAR(20) NOT NULL DEFAULT 'EXACT',
    ADD COLUMN IF NOT EXISTS metadata_json       JSONB;

CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_feature_created
    ON ai_usage_logs (feature_key, created_at DESC);

-- 2. Bảng cấu hình đơn giá AI theo từng model SKU (micro-USD trên 1 triệu token; $1 = 1,000,000 micro-USD)
CREATE TABLE IF NOT EXISTS ai_model_pricing (
    model_id                   VARCHAR(100) PRIMARY KEY,
    display_name               VARCHAR(120) NOT NULL,
    provider                   VARCHAR(50)  NOT NULL DEFAULT 'GOOGLE_GEMINI',
    modality_type              VARCHAR(30)  NOT NULL DEFAULT 'MULTIMODAL',
    input_micro_per_1m         BIGINT       NOT NULL DEFAULT 0,
    output_micro_per_1m        BIGINT       NOT NULL DEFAULT 0,
    audio_input_micro_per_1m   BIGINT       NOT NULL DEFAULT 0,
    audio_output_micro_per_1m  BIGINT       NOT NULL DEFAULT 0,
    cached_input_micro_per_1m  BIGINT       NOT NULL DEFAULT 0,
    is_active                  BOOLEAN      NOT NULL DEFAULT TRUE,
    notes                      VARCHAR(500),
    updated_at                 TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Seed đúng các model thực tế JobMatchAI đang sử dụng (có thể chỉnh sửa trên Admin UI)
INSERT INTO ai_model_pricing (
    model_id, display_name, provider, modality_type,
    input_micro_per_1m, output_micro_per_1m,
    audio_input_micro_per_1m, audio_output_micro_per_1m,
    cached_input_micro_per_1m, notes
) VALUES
    ('gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite', 'GOOGLE_GEMINI', 'MULTIMODAL',
     300000, 2500000, 1000000, 0, 30000,
     'Default LLM cho CV/JD extract, Deep Match, Screening, Assistant & Interview Eval ($0.30 in / $2.50 out per 1M)'),
    ('gemini-3.8-live', 'Gemini 3.8 Live (S2S Voice)', 'GOOGLE_GEMINI', 'LIVE_AUDIO',
     750000, 4500000, 3000000, 12000000, 0,
     'Native audio-to-audio realtime Live API ($0.75/$4.50 text, $3.00/$12.00 audio per 1M tokens)'),
    ('gemini-3.5-transcribe-live', 'Gemini 3.5 Transcribe Live (STT)', 'GOOGLE_GEMINI', 'STT_AUDIO',
     2000000, 12000000, 2000000, 0, 0,
     'Streaming speech-to-text song song ($2.00 audio in / $12.00 text out per 1M tokens)'),
    ('gemini-3.8-flash', 'Gemini 3.8 Flash (Fallback)', 'GOOGLE_GEMINI', 'MULTIMODAL',
     500000, 3000000, 1000000, 0, 50000,
     'Fallback model cho text & structured JSON'),
    ('gemini-3.6-flash', 'Gemini 3.6 Flash (Fallback)', 'GOOGLE_GEMINI', 'MULTIMODAL',
     500000, 3000000, 1000000, 0, 50000,
     'Fallback model cho text & structured JSON'),
    ('gemini-3.1-flash-lite', 'Gemini 3.1 Flash-Lite (Fallback)', 'GOOGLE_GEMINI', 'TEXT',
     250000, 1500000, 0, 0, 25000,
     'Lightweight fallback model'),
    ('gemini-embedding-001', 'Gemini Embedding 001', 'GOOGLE_GEMINI', 'EMBEDDING',
     150000, 0, 0, 0, 0,
     'Vector embedding 768 dims cho CV & JD ($0.15 / 1M input tokens)')
ON CONFLICT (model_id) DO NOTHING;
