package com.jobmatch.module.billing.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.Map;

@Entity
@Table(name = "billing_plans")
@Getter
@Setter
public class BillingPlan {

    @Id
    @Column(name = "id", length = 50)
    private String id;

    @Column(name = "name", nullable = false, length = 100)
    private String name;

    @Column(name = "description")
    private String description;

    @Column(name = "target_role", nullable = false, length = 20)
    private String targetRole; // CANDIDATE | RECRUITER

    @Column(name = "plan_tier", nullable = false, length = 20)
    private String planTier; // FREE | PRO | ADDON

    @Column(name = "price_vnd", nullable = false)
    private long priceVnd;

    @Column(name = "billing_cycle", nullable = false, length = 20)
    private String billingCycle; // MONTHLY | ONE_TIME

    @Column(name = "is_active", nullable = false)
    private boolean isActive = true;

    /**
     * Data-driven quota limits (-1 = unlimited, 0 = disabled, >0 = limit).
     */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "quotas_json", nullable = false, columnDefinition = "jsonb")
    private Map<String, Integer> quotasJson;

    /**
     * Data-driven period types per feature (DAILY | MONTHLY). Defaults to MONTHLY.
     */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "quota_periods_json", nullable = false, columnDefinition = "jsonb")
    private Map<String, String> quotaPeriodsJson;

    /**
     * Feature flags (true/false).
     */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "features_json", nullable = false, columnDefinition = "jsonb")
    private Map<String, Boolean> featuresJson;

    @Column(name = "display_order", nullable = false)
    private int displayOrder;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public int getQuotaLimit(String featureKey) {
        if (quotasJson == null) return 0;
        return quotasJson.getOrDefault(featureKey, 0);
    }

    public String getQuotaPeriod(String featureKey) {
        if (quotaPeriodsJson == null) return "MONTHLY";
        return quotaPeriodsJson.getOrDefault(featureKey, "MONTHLY");
    }

    public boolean hasFeature(String featureKey) {
        if (featuresJson == null) return false;
        return Boolean.TRUE.equals(featuresJson.get(featureKey));
    }
}
