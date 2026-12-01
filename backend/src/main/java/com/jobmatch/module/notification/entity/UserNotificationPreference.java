package com.jobmatch.module.notification.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "user_notification_preferences")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserNotificationPreference {

    @Id
    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "email_application_updates", nullable = false)
    @Builder.Default
    private Boolean emailApplicationUpdates = true;

    @Column(name = "email_job_alerts", nullable = false)
    @Builder.Default
    private Boolean emailJobAlerts = true;

    @Column(name = "job_alert_frequency", nullable = false, length = 20)
    @Builder.Default
    private String jobAlertFrequency = "DAILY";

    @Column(name = "min_match_score", nullable = false, precision = 4, scale = 2)
    @Builder.Default
    private BigDecimal minMatchScore = new BigDecimal("0.60");

    @Column(name = "email_bounced", nullable = false)
    @Builder.Default
    private Boolean emailBounced = false;

    @Column(name = "unsubscribed_at")
    private Instant unsubscribedAt;

    @Column(name = "preferred_locale", nullable = false, length = 10)
    @Builder.Default
    private String preferredLocale = "vi";

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (this.createdAt == null) {
            this.createdAt = now;
        }
        this.updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = Instant.now();
    }
}
