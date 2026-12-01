package com.jobmatch.module.billing.dto;

import com.jobmatch.module.billing.entity.BillingPlan;
import lombok.*;

import java.util.Map;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BillingPlanResponse {

    private String id;
    private String name;
    private String description;
    private String targetRole;
    private String planTier;
    private long priceVnd;
    private String billingCycle;
    private Map<String, Integer> quotas;
    private Map<String, String> quotaPeriods;
    private Map<String, Boolean> features;
    private int displayOrder;

    public static BillingPlanResponse from(BillingPlan plan) {
        return BillingPlanResponse.builder()
                .id(plan.getId())
                .name(plan.getName())
                .description(plan.getDescription())
                .targetRole(plan.getTargetRole())
                .planTier(plan.getPlanTier())
                .priceVnd(plan.getPriceVnd())
                .billingCycle(plan.getBillingCycle())
                .quotas(plan.getQuotasJson())
                .quotaPeriods(plan.getQuotaPeriodsJson())
                .features(plan.getFeaturesJson())
                .displayOrder(plan.getDisplayOrder())
                .build();
    }
}
