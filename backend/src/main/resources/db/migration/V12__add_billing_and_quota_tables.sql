-- ============================================================
-- V11: Billing, Subscription & Quota System
-- PayOS Integration | 100% Data-driven quota configuration
-- ============================================================

-- ----------------------------------------------------------------
-- 1. billing_plans: Cấu hình gói - 100% data-driven, không hardcode
-- ----------------------------------------------------------------
CREATE TABLE billing_plans (
    id                  VARCHAR(50)     PRIMARY KEY,
    name                VARCHAR(100)    NOT NULL,
    description         TEXT,
    target_role         VARCHAR(20)     NOT NULL, -- CANDIDATE | RECRUITER
    plan_tier           VARCHAR(20)     NOT NULL, -- FREE | PRO | ADDON
    price_vnd           BIGINT          NOT NULL DEFAULT 0,
    billing_cycle       VARCHAR(20)     NOT NULL DEFAULT 'MONTHLY', -- MONTHLY | ONE_TIME
    is_active           BOOLEAN         NOT NULL DEFAULT TRUE,
    -- quotas_json: ALL quota limits stored here (-1 = unlimited, 0 = disabled, >0 = limit)
    quotas_json         JSONB           NOT NULL DEFAULT '{}',
    -- quota_periods_json: Chu kỳ reset cho từng feature (DAILY | MONTHLY), mặc định MONTHLY
    quota_periods_json  JSONB           NOT NULL DEFAULT '{}',
    -- features_json: danh sách feature flags bật/tắt (true/false)
    features_json       JSONB           NOT NULL DEFAULT '{}',
    display_order       INT             NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now()),
    updated_at          TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now())
);

-- ----------------------------------------------------------------
-- 2. user_subscriptions: Subscription đang active của từng user
-- ----------------------------------------------------------------
CREATE TABLE user_subscriptions (
    id                  BIGSERIAL       PRIMARY KEY,
    user_id             UUID            NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_id             VARCHAR(50)     NOT NULL REFERENCES billing_plans(id),
    status              VARCHAR(20)     NOT NULL DEFAULT 'ACTIVE', -- ACTIVE | CANCELLED | EXPIRED
    started_at          TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now()),
    expires_at          TIMESTAMPTZ,                              -- NULL = lifetime (FREE)
    price_paid_vnd      BIGINT          NOT NULL DEFAULT 0,
    payment_order_id    BIGINT,
    created_at          TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now()),
    updated_at          TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX idx_user_subscriptions_active
    ON user_subscriptions(user_id)
    WHERE status = 'ACTIVE';

-- ----------------------------------------------------------------
-- 3. user_quota_balances: Số dư quota theo từng feature key
-- ----------------------------------------------------------------
CREATE TABLE user_quota_balances (
    id                  BIGSERIAL       PRIMARY KEY,
    user_id             UUID            NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    feature_key         VARCHAR(50)     NOT NULL,
    period_remaining    INT             NOT NULL DEFAULT 0,
    addon_remaining     INT             NOT NULL DEFAULT 0,
    period_type         VARCHAR(10)     NOT NULL DEFAULT 'MONTHLY', -- MONTHLY | DAILY
    period_reset_at     TIMESTAMPTZ     NOT NULL,
    plan_id_at_reset    VARCHAR(50),
    created_at          TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now()),
    updated_at          TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now()),
    UNIQUE (user_id, feature_key)
);

-- ----------------------------------------------------------------
-- 4. quota_reservations: "Giữ chỗ" quota (Saga pattern)
-- ----------------------------------------------------------------
CREATE TABLE quota_reservations (
    id              BIGSERIAL       PRIMARY KEY,
    user_id         UUID            NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    feature_key     VARCHAR(50)     NOT NULL,
    session_ref     VARCHAR(100)    NOT NULL UNIQUE,
    idempotency_key VARCHAR(100)    UNIQUE,
    status          VARCHAR(20)     NOT NULL DEFAULT 'RESERVED', -- RESERVED | COMMITTED | REFUNDED
    reserved_count  INT             NOT NULL DEFAULT 1,
    source          VARCHAR(10)     NOT NULL DEFAULT 'PERIOD',   -- PERIOD | ADDON
    created_at      TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now()),
    committed_at    TIMESTAMPTZ,
    refunded_at     TIMESTAMPTZ
);

CREATE INDEX idx_quota_reservations_session ON quota_reservations(session_ref);
CREATE INDEX idx_quota_reservations_user ON quota_reservations(user_id, feature_key, status);

-- ----------------------------------------------------------------
-- 5. Sequence cho PayOS order_code (phải là BIGINT số nguyên)
-- ----------------------------------------------------------------
CREATE SEQUENCE seq_payos_order_code START 100000 INCREMENT 1;

-- ----------------------------------------------------------------
-- 6. payment_orders: Lưu lịch sử đơn thanh toán
-- ----------------------------------------------------------------
CREATE TABLE payment_orders (
    id                  BIGSERIAL       PRIMARY KEY,
    user_id             UUID            NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_id             VARCHAR(50)     NOT NULL REFERENCES billing_plans(id),
    order_code          BIGINT          NOT NULL UNIQUE DEFAULT nextval('seq_payos_order_code'),
    idempotency_key     VARCHAR(64)     NOT NULL UNIQUE,
    amount_vnd          BIGINT          NOT NULL,
    status              VARCHAR(20)     NOT NULL DEFAULT 'PENDING', -- PENDING | PAID | CANCELLED | EXPIRED | REFUNDED
    gateway             VARCHAR(20)     NOT NULL DEFAULT 'PAYOS',
    checkout_url        TEXT,
    qr_code             TEXT,
    expires_at          TIMESTAMPTZ,
    paid_at             TIMESTAMPTZ,
    gateway_response    JSONB,
    created_at          TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now()),
    updated_at          TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX idx_payment_orders_user ON payment_orders(user_id, status);
CREATE INDEX idx_payment_orders_code ON payment_orders(order_code);

-- ----------------------------------------------------------------
-- 7. payment_webhook_logs: Idempotency log cho webhook
-- ----------------------------------------------------------------
CREATE TABLE payment_webhook_logs (
    id              BIGSERIAL       PRIMARY KEY,
    gateway         VARCHAR(20)     NOT NULL DEFAULT 'PAYOS',
    transaction_id  VARCHAR(100)    NOT NULL,
    order_code      BIGINT          NOT NULL,
    status          VARCHAR(20)     NOT NULL,
    raw_payload     JSONB           NOT NULL,
    processed       BOOLEAN         NOT NULL DEFAULT FALSE,
    processed_at    TIMESTAMPTZ,
    error_message   TEXT,
    received_at     TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now()),
    UNIQUE (gateway, transaction_id)
);

CREATE INDEX idx_webhook_logs_order ON payment_webhook_logs(order_code);

-- ----------------------------------------------------------------
-- 8. ai_usage_logs: Track chi phí AI thực tế
-- ----------------------------------------------------------------
CREATE TABLE ai_usage_logs (
    id              BIGSERIAL       PRIMARY KEY,
    user_id         UUID            NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    feature_key     VARCHAR(50)     NOT NULL,
    session_ref     VARCHAR(100),
    input_tokens    INT             NOT NULL DEFAULT 0,
    output_tokens   INT             NOT NULL DEFAULT 0,
    duration_secs   INT             NOT NULL DEFAULT 0,
    cost_usd_micro  BIGINT          NOT NULL DEFAULT 0,
    model_id        VARCHAR(100),
    created_at      TIMESTAMPTZ     NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX idx_ai_usage_user ON ai_usage_logs(user_id, feature_key, created_at);

-- ================================================================
-- SEED DATA: Các gói billing (giá dev sandbox 5,000 - 15,000 VNĐ)
-- ================================================================

INSERT INTO billing_plans (id, name, description, target_role, plan_tier, price_vnd, billing_cycle, quotas_json, quota_periods_json, features_json, display_order) VALUES

('CANDIDATE_FREE',
 'Miễn phí',
 'Trải nghiệm AI phỏng vấn và phân tích độ phù hợp công việc',
 'CANDIDATE', 'FREE', 0, 'MONTHLY',
 '{"INTERVIEW_S2S": 5, "DEEP_MATCH": 3}',
 '{"INTERVIEW_S2S": "MONTHLY", "DEEP_MATCH": "DAILY"}',
 '{"AI_COACHING": true}',
 1),

('CANDIDATE_PRO',
 'Pro',
 'Nâng cấp 15 buổi phỏng vấn Gemini Live & 30 lượt Deep Match Coaching mỗi tháng',
 'CANDIDATE', 'PRO', 15000, 'MONTHLY',
 '{"INTERVIEW_S2S": 15, "DEEP_MATCH": 30}',
 '{"INTERVIEW_S2S": "MONTHLY", "DEEP_MATCH": "MONTHLY"}',
 '{"AI_COACHING": true}',
 2),

('CANDIDATE_INTERVIEW_PACK_5',
 'Gói lẻ 5 buổi phỏng vấn',
 'Mua thêm 5 lượt phỏng vấn AI (không hết hạn theo tháng)',
 'CANDIDATE', 'ADDON', 5000, 'ONE_TIME',
 '{"INTERVIEW_S2S": 5}',
 '{}',
 '{}',
 3),

('RECRUITER_STARTER',
 'Starter',
 'Đăng tối đa 5 tin tuyển dụng active, xem danh sách ứng viên cơ bản',
 'RECRUITER', 'FREE', 0, 'MONTHLY',
 '{"ACTIVE_JOBS": 5, "AI_SCREENING": 0, "AI_RANKING": 0}',
 '{"ACTIVE_JOBS": "MONTHLY"}',
 '{"AI_RANKING": false, "AI_SCREENING": false}',
 4),

('RECRUITER_BUSINESS_PRO',
 'Business Pro',
 'Không giới hạn tin đăng, bật AI Ranking & Screening hàng loạt ứng viên',
 'RECRUITER', 'PRO', 10000, 'MONTHLY',
 '{"ACTIVE_JOBS": -1, "AI_SCREENING": -1, "AI_RANKING": -1}',
 '{"ACTIVE_JOBS": "MONTHLY"}',
 '{"AI_RANKING": true, "AI_SCREENING": true}',
 5);
