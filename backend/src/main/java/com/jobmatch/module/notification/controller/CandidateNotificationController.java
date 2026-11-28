package com.jobmatch.module.notification.controller;

import com.jobmatch.core.security.UserPrincipal;
import com.jobmatch.module.notification.entity.UserNotificationPreference;
import com.jobmatch.module.notification.repository.UserNotificationPreferenceRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Pattern;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Tag(name = "Notification Preferences", description = "Manage candidate email notification settings")
@RestController
@RequestMapping("/api/v1/candidates/me/notification-preferences")
@RequiredArgsConstructor
@SecurityRequirement(name = "BearerAuth")
@PreAuthorize("hasRole('CANDIDATE')")
public class CandidateNotificationController {

    private final UserNotificationPreferenceRepository preferenceRepository;

    @Operation(summary = "Get current candidate email notification preferences")
    @GetMapping
    public ResponseEntity<NotificationPreferenceResponse> getPreferences(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        UUID userId = principal.getId();
        UserNotificationPreference pref = preferenceRepository.findById(userId)
                .orElseGet(() -> UserNotificationPreference.builder().userId(userId).build());
        return ResponseEntity.ok(toResponse(pref));
    }

    @Operation(summary = "Update candidate email notification preferences")
    @PutMapping
    public ResponseEntity<NotificationPreferenceResponse> updatePreferences(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody UpdateNotificationPreferenceRequest request
    ) {
        UUID userId = principal.getId();
        UserNotificationPreference pref = preferenceRepository.findById(userId)
                .orElseGet(() -> UserNotificationPreference.builder().userId(userId).build());

        if (request.getEmailApplicationUpdates() != null) {
            pref.setEmailApplicationUpdates(request.getEmailApplicationUpdates());
        }
        if (request.getEmailJobAlerts() != null) {
            pref.setEmailJobAlerts(request.getEmailJobAlerts());
            if (Boolean.TRUE.equals(request.getEmailJobAlerts())) {
                pref.setUnsubscribedAt(null);
            } else if (pref.getUnsubscribedAt() == null) {
                pref.setUnsubscribedAt(Instant.now());
            }
        }
        if (request.getJobAlertFrequency() != null) {
            pref.setJobAlertFrequency(request.getJobAlertFrequency());
        }
        if (request.getMinMatchScore() != null) {
            pref.setMinMatchScore(request.getMinMatchScore());
        }
        if (request.getPreferredLocale() != null) {
            pref.setPreferredLocale(request.getPreferredLocale());
        }

        UserNotificationPreference saved = preferenceRepository.save(pref);
        return ResponseEntity.ok(toResponse(saved));
    }

    private NotificationPreferenceResponse toResponse(UserNotificationPreference pref) {
        return NotificationPreferenceResponse.builder()
                .emailApplicationUpdates(pref.getEmailApplicationUpdates())
                .emailJobAlerts(pref.getEmailJobAlerts())
                .jobAlertFrequency(pref.getJobAlertFrequency())
                .minMatchScore(pref.getMinMatchScore())
                .emailBounced(pref.getEmailBounced())
                .preferredLocale(pref.getPreferredLocale())
                .build();
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UpdateNotificationPreferenceRequest {
        private Boolean emailApplicationUpdates;
        private Boolean emailJobAlerts;
        @Pattern(regexp = "DAILY|WEEKLY|OFF")
        private String jobAlertFrequency;
        @DecimalMin("0.30")
        @DecimalMax("0.95")
        private BigDecimal minMatchScore;
        @Pattern(regexp = "vi|en")
        private String preferredLocale;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class NotificationPreferenceResponse {
        private Boolean emailApplicationUpdates;
        private Boolean emailJobAlerts;
        private String jobAlertFrequency;
        private BigDecimal minMatchScore;
        private Boolean emailBounced;
        private String preferredLocale;
    }
}
