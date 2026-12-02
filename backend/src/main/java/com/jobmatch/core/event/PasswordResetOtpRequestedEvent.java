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

import java.util.UUID;

/**
 * Event published when a user requests or resends a Forgot-Password OTP.
 * Consumed asynchronously by notification-service on topic jobmatch.notification-events.
 */
@Data
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode(callSuper = true)
@ToString(callSuper = true, exclude = "otp")
public class PasswordResetOtpRequestedEvent extends BaseEvent {

    public static final String EVENT_TYPE = "PASSWORD_RESET_OTP_REQUESTED";

    @JsonProperty("user_id")
    @JsonAlias({"userId", "user_id"})
    private UUID userId;

    @JsonProperty("otp_request_id")
    @JsonAlias({"otpRequestId", "otp_request_id"})
    private UUID otpRequestId;

    @JsonProperty("email")
    @JsonAlias({"email"})
    private String email;

    @JsonProperty("recipient_name")
    @JsonAlias({"recipientName", "recipient_name"})
    private String recipientName;

    @JsonProperty("otp")
    @JsonAlias({"otp"})
    private String otp;

    @JsonProperty("expiry_minutes")
    @JsonAlias({"expiryMinutes", "expiry_minutes"})
    private int expiryMinutes;

    @JsonProperty("locale")
    @JsonAlias({"locale"})
    private String locale;

    @Builder.Default
    @JsonProperty("event_type")
    @JsonAlias({"eventType", "event_type"})
    private String eventType = EVENT_TYPE;
}
