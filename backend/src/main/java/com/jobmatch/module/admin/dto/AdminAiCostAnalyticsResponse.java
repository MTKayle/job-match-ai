package com.jobmatch.module.admin.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Builder;
import lombok.Data;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Data
@Builder
public class AdminAiCostAnalyticsResponse {

    private int days;
    private long usdToVndRate;
    private long totalRequests;
    private long totalInputTokens;
    private long totalOutputTokens;
    private long totalCachedTokens;
    private long totalThoughtsTokens;
    private long totalAudioInputTokens;
    private long totalAudioOutputTokens;
    private long totalTokens;
    private long totalDurationSecs;
    private long totalCostUsdMicro;
    private double totalCostUsd;
    private long totalCostVnd;
    private long avgCostVndPerCall;
    private long negativeMarginUsersCount;

    private List<DailyAiCostPoint> dailyTrend;
    private List<FeatureCostPoint> featureBreakdown;
    private List<ModelCostPoint> modelBreakdown;
    private List<TopAiConsumerItem> topConsumers;
    private List<AiUsageLogItem> recentLogs;
    private List<ModelPricingItem> pricingCatalog;

    @Data
    @Builder
    public static class DailyAiCostPoint {
        private String date;
        private long calls;
        private long inputTokens;
        private long outputTokens;
        private long thoughtsTokens;
        private long audioTokens;
        private long durationSecs;
        private long costUsdMicro;
        private double costUsd;
        private long costVnd;
    }

    @Data
    @Builder
    public static class FeatureCostPoint {
        private String featureKey;
        private long calls;
        private long inputTokens;
        private long outputTokens;
        private long thoughtsTokens;
        private long audioTokens;
        private long durationSecs;
        private double costUsd;
        private long costVnd;
        private double sharePct;
    }

    @Data
    @Builder
    public static class ModelCostPoint {
        private String modelId;
        private long calls;
        private long totalTokens;
        private long cachedTokens;
        private long thoughtsTokens;
        private long audioTokens;
        private long durationSecs;
        private double costUsd;
        private long costVnd;
        private double sharePct;
    }

    @Data
    @Builder
    public static class TopAiConsumerItem {
        private UUID userId;
        private String fullName;
        private String email;
        private String avatarUrl;
        private String role;
        private String currentPlanId;
        private long calls;
        private long totalTokens;
        private long durationSecs;
        private long aiCostVnd;
        private long paidVnd;
        private long netMarginVnd;
        private boolean negativeMargin;
    }

    @Data
    @Builder
    public static class AiUsageLogItem {
        private Long id;
        private UUID userId;
        private String userFullName;
        private String userEmail;
        private String featureKey;
        private String sessionRef;
        private String modelId;
        private String tokenSource;
        private int inputTokens;
        private int outputTokens;
        private int cachedTokens;
        private int thoughtsTokens;
        private int audioInputTokens;
        private int audioOutputTokens;
        private int durationSecs;
        private int callCount;
        private long costUsdMicro;
        private double costUsd;
        private long costVnd;
        private Instant createdAt;
    }

    @Data
    @Builder
    public static class ModelPricingItem {
        private String modelId;
        private String displayName;
        private String provider;
        private String modalityType;
        private long inputMicroPer1m;
        private long outputMicroPer1m;
        private long audioInputMicroPer1m;
        private long audioOutputMicroPer1m;
        private long cachedInputMicroPer1m;
        @JsonProperty("isActive")
        private boolean isActive;
        private String notes;
        private Instant updatedAt;
    }
}
