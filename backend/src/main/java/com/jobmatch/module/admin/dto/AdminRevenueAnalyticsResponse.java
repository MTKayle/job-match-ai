package com.jobmatch.module.admin.dto;

import lombok.Builder;
import lombok.Data;

import java.util.List;
import java.util.UUID;

@Data
@Builder
public class AdminRevenueAnalyticsResponse {

    private int days;
    private long usdToVndRate;
    private long totalRevenueVnd;
    private long totalPaidOrders;
    private long totalPendingOrders;
    private long totalCancelledOrExpiredOrders;
    private long totalAiCostVnd;
    private double totalAiCostUsd;
    private long netMarginVnd;
    private double grossMarginPct;
    private double conversionRatePct;
    private long payingUsersCount;
    private long arpuVnd;
    private long activePaidSubscriptions;
    private long mrrEstimateVnd;

    private List<DailyFinancialPoint> dailySeries;
    private List<PlanRevenuePoint> planBreakdown;
    private List<TopSpenderItem> topSpenders;

    @Data
    @Builder
    public static class DailyFinancialPoint {
        private String date;
        private long revenueVnd;
        private long aiCostVnd;
        private long paidOrders;
        private long aiCalls;
    }

    @Data
    @Builder
    public static class PlanRevenuePoint {
        private String planId;
        private String planName;
        private String targetRole;
        private String planTier;
        private String billingCycle;
        private long paidOrders;
        private long revenueVnd;
        private double revenueSharePct;
        private long activeSubscribers;
    }

    @Data
    @Builder
    public static class TopSpenderItem {
        private UUID userId;
        private String fullName;
        private String email;
        private String avatarUrl;
        private String role;
        private long totalPaidVnd;
        private long paidOrders;
        private String currentPlanId;
        private long aiCostVnd;
        private long netContributionVnd;
    }
}
