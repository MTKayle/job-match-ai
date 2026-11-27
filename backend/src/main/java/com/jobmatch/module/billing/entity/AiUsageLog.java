package com.jobmatch.module.billing.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "ai_usage_logs")
@Getter
@Setter
public class AiUsageLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id")
    private UUID userId;

    @Column(name = "feature_key", nullable = false, length = 50)
    private String featureKey;

    @Column(name = "session_ref", length = 100)
    private String sessionRef;

    @Column(name = "input_tokens", nullable = false)
    private int inputTokens;

    @Column(name = "output_tokens", nullable = false)
    private int outputTokens;

    @Column(name = "cached_tokens", nullable = false)
    private int cachedTokens = 0;

    @Column(name = "thoughts_tokens", nullable = false)
    private int thoughtsTokens = 0;

    @Column(name = "audio_input_tokens", nullable = false)
    private int audioInputTokens = 0;

    @Column(name = "audio_output_tokens", nullable = false)
    private int audioOutputTokens = 0;

    @Column(name = "tool_use_tokens", nullable = false)
    private int toolUseTokens = 0;

    @Column(name = "duration_secs", nullable = false)
    private int durationSecs;

    @Column(name = "cost_usd_micro", nullable = false)
    private long costUsdMicro;

    @Column(name = "model_id", length = 100)
    private String modelId;

    @Column(name = "token_source", nullable = false, length = 20)
    private String tokenSource = "EXACT";

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "metadata_json", columnDefinition = "jsonb")
    private Map<String, Object> metadataJson;

    @Column(name = "idempotency_key", length = 120)
    private String idempotencyKey;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();
}
