package com.jobmatch.core.event;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.ToString;
import lombok.experimental.SuperBuilder;

import java.time.Instant;
import java.util.UUID;

/**
 * Event published when a user completes payment for a subscription plan or add-on pack.
 * Consumed by notification-service on topic jobmatch.notification-events to send a receipt email.
 */
@Data
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode(callSuper = true)
@ToString(callSuper = true)
public class PaymentSucceededEvent extends BaseEvent {

    public static final String EVENT_TYPE = "PAYMENT_SUCCEEDED";

    @JsonProperty("user_id")
    @JsonAlias({"userId", "user_id"})
    private UUID userId;

    @JsonProperty("payment_order_id")
    @JsonAlias({"paymentOrderId", "payment_order_id"})
    private Long paymentOrderId;

    @JsonProperty("order_code")
    @JsonAlias({"orderCode", "order_code"})
    private Long orderCode;

    @JsonProperty("plan_id")
    @JsonAlias({"planId", "plan_id"})
    private String planId;

    @JsonProperty("plan_name")
    @JsonAlias({"planName", "plan_name"})
    private String planName;

    @JsonProperty("plan_tier")
    @JsonAlias({"planTier", "plan_tier"})
    private String planTier;

    @JsonProperty("billing_cycle")
    @JsonAlias({"billingCycle", "billing_cycle"})
    private String billingCycle;

    @JsonProperty("target_role")
    @JsonAlias({"targetRole", "target_role"})
    private String targetRole;

    @JsonProperty("amount_vnd")
    @JsonAlias({"amountVnd", "amount_vnd"})
    private long amountVnd;

    @JsonProperty("gateway")
    @JsonAlias({"gateway"})
    private String gateway;

    @JsonProperty("paid_at")
    @JsonAlias({"paidAt", "paid_at"})
    private Instant paidAt;

    @JsonProperty("subscription_expires_at")
    @JsonAlias({"subscriptionExpiresAt", "subscription_expires_at"})
    private Instant subscriptionExpiresAt;

    @Builder.Default
    @JsonProperty("event_type")
    @JsonAlias({"eventType", "event_type"})
    private String eventType = EVENT_TYPE;
}
