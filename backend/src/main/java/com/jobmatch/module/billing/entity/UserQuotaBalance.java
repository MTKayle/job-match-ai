package com.jobmatch.module.billing.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "user_quota_balances",
       uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "feature_key"}))
@Getter
@Setter
public class UserQuotaBalance {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "feature_key", nullable = false, length = 50)
    private String featureKey;

    @Column(name = "period_remaining", nullable = false)
    private int periodRemaining;

    @Column(name = "addon_remaining", nullable = false)
    private int addonRemaining;

    @Column(name = "period_type", nullable = false, length = 10)
    private String periodType; // MONTHLY | DAILY

    @Column(name = "period_reset_at", nullable = false)
    private Instant periodResetAt;

    @Column(name = "plan_id_at_reset", length = 50)
    private String planIdAtReset;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public int totalAvailable() {
        if (periodRemaining == -1) return -1;
        return periodRemaining + addonRemaining;
    }

    public boolean needsReset() {
        return Instant.now().isAfter(periodResetAt);
    }
}
