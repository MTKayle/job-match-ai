package com.jobmatch.module.admin.dto;

import lombok.Builder;
import lombok.Data;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class AdminBillingTransactionDtos {

    private AdminBillingTransactionDtos() {}

    @Data
    @Builder
    public static class TransactionSummary {
        private long totalCount;
        private long paidCount;
        private long pendingCount;
        private long cancelledCount;
        private long expiredCount;
        private long totalPaidAmountVnd;
    }

    @Data
    @Builder
    public static class TransactionItem {
        private Long id;
        private Long orderCode;
        private UUID userId;
        private String userFullName;
        private String userEmail;
        private String userRole;
        private String planId;
        private String planName;
        private long amountVnd;
        private String status;
        private String gateway;
        private String checkoutUrl;
        private Instant createdAt;
        private Instant paidAt;
        private Instant expiresAt;
        private long webhookCount;
        private String lastWebhookError;
    }

    @Data
    @Builder
    public static class TransactionPageResponse {
        private List<TransactionItem> content;
        private int page;
        private int size;
        private long totalElements;
        private int totalPages;
        private TransactionSummary summary;
    }

    @Data
    @Builder
    public static class WebhookLogItem {
        private Long id;
        private String gateway;
        private String transactionId;
        private Long orderCode;
        private String status;
        private Map<String, Object> rawPayload;
        private boolean processed;
        private Instant processedAt;
        private String errorMessage;
        private Instant receivedAt;
    }

    @Data
    @Builder
    public static class TransactionDetailResponse {
        private TransactionItem order;
        private String idempotencyKey;
        private String qrCode;
        private Map<String, Object> gatewayResponse;
        private Instant updatedAt;
        private List<WebhookLogItem> webhookLogs;
    }

    @Data
    @Builder
    public static class WebhookLogPageResponse {
        private List<WebhookLogItem> content;
        private int page;
        private int size;
        private long totalElements;
        private int totalPages;
    }
}
