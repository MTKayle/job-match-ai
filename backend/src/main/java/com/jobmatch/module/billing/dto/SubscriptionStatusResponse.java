package com.jobmatch.module.billing.dto;

import com.jobmatch.module.billing.entity.BillingPlan;
import com.jobmatch.module.billing.entity.UserQuotaBalance;
import com.jobmatch.module.billing.entity.UserSubscription;
import lombok.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SubscriptionStatusResponse {

    private String planId;
    private String planName;
    private String planTier;
    private String status;
    private Instant expiresAt;
    private List<QuotaBalanceDto> quotas;

    @Getter
    @Setter
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class QuotaBalanceDto {
        private String featureKey;
        private int periodRemaining;
        private int addonRemaining;
        private Instant periodResetAt;
        private String periodType;
    }

    public static SubscriptionStatusResponse from(
            UserSubscription subscription,
            BillingPlan plan,
            List<UserQuotaBalance> balances) {

        List<QuotaBalanceDto> quotaDtos = balances.stream()
                .map(b -> QuotaBalanceDto.builder()
                        .featureKey(b.getFeatureKey())
                        .periodRemaining(b.getPeriodRemaining())
                        .addonRemaining(b.getAddonRemaining())
                        .periodResetAt(b.getPeriodResetAt())
                        .periodType(b.getPeriodType())
                        .build())
                .toList();

        return SubscriptionStatusResponse.builder()
                .planId(plan.getId())
                .planName(plan.getName())
                .planTier(plan.getPlanTier())
                .status(subscription != null ? subscription.getStatus() : "FREE")
                .expiresAt(subscription != null ? subscription.getExpiresAt() : null)
                .quotas(quotaDtos)
                .build();
    }
}
