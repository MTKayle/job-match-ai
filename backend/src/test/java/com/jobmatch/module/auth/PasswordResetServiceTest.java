package com.jobmatch.module.auth;

import com.jobmatch.core.event.EventPublisher;
import com.jobmatch.core.event.KafkaTopics;
import com.jobmatch.core.event.PasswordResetOtpRequestedEvent;
import com.jobmatch.core.exception.BadRequestException;
import com.jobmatch.core.exception.TooManyRequestsException;
import com.jobmatch.module.auth.dto.ForgotPasswordRequest;
import com.jobmatch.module.auth.dto.ForgotPasswordResponse;
import com.jobmatch.module.auth.dto.ResetPasswordRequest;
import com.jobmatch.module.auth.dto.VerifyOtpRequest;
import com.jobmatch.module.auth.dto.VerifyOtpResponse;
import com.jobmatch.module.auth.entity.PasswordResetOtp;
import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.auth.entity.UserRole;
import com.jobmatch.module.auth.repository.PasswordResetOtpRepository;
import com.jobmatch.module.auth.repository.RefreshTokenRepository;
import com.jobmatch.module.auth.repository.UserRepository;
import com.jobmatch.module.auth.service.PasswordResetService;
import com.jobmatch.module.notification.service.OutboxService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PasswordResetServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private RefreshTokenRepository refreshTokenRepository;
    @Mock private PasswordResetOtpRepository otpRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private OutboxService outboxService;
    @Mock private EventPublisher eventPublisher;

    @InjectMocks
    private PasswordResetService passwordResetService;

    private User activeUser;
    private UUID userId;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        activeUser = User.builder()
                .id(userId)
                .email("user@example.com")
                .passwordHash("old_hash")
                .fullName("Nguyen Van A")
                .role(UserRole.CANDIDATE)
                .isActive(true)
                .build();
    }

    @Test
    @DisplayName("requestOtp: generates 6-digit OTP, invalidates prior OTPs, records outbox & publishes Kafka")
    void requestOtp_activeUser_queuesKafkaEmail() {
        when(otpRepository.findTopByEmailOrderByCreatedAtDesc("user@example.com"))
                .thenReturn(Optional.empty());
        when(otpRepository.findByEmailAndCreatedAtAfterOrderByCreatedAtAsc(eq("user@example.com"), any()))
                .thenReturn(List.of());
        when(userRepository.findByEmail("user@example.com")).thenReturn(Optional.of(activeUser));
        when(otpRepository.save(any(PasswordResetOtp.class))).thenAnswer(inv -> {
            PasswordResetOtp row = inv.getArgument(0);
            if (row.getId() == null) row.setId(UUID.randomUUID());
            return row;
        });

        ForgotPasswordResponse resp = passwordResetService.requestOtp(
                ForgotPasswordRequest.builder().email("  USER@Example.com ").locale("vi").build(),
                false
        );

        assertThat(resp.getOtpExpirySeconds()).isEqualTo(300L);
        assertThat(resp.getResendCooldownSeconds()).isEqualTo(60L);
        assertThat(resp.getResendsRemainingInWindow()).isEqualTo(4);

        verify(otpRepository).invalidateAllActiveByEmail(eq("user@example.com"), any(Instant.class));
        ArgumentCaptor<PasswordResetOtpRequestedEvent> eventCaptor =
                ArgumentCaptor.forClass(PasswordResetOtpRequestedEvent.class);
        verify(outboxService, times(1)).recordEvent(
                eq("PasswordResetOtp"),
                any(UUID.class),
                eventCaptor.capture(),
                eq(KafkaTopics.NOTIFICATION_EVENTS),
                eq(userId.toString())
        );
        verify(eventPublisher, times(1)).publishPasswordResetOtpRequested(eventCaptor.getValue());
        assertThat(eventCaptor.getValue().getOtp()).matches("\\d{6}");
        assertThat(eventCaptor.getValue().getEmail()).isEqualTo("user@example.com");
    }

    @Test
    @DisplayName("requestOtp: enforces 60s resend cooldown with 429 TooManyRequestsException")
    void requestOtp_resendBeforeCooldown_throws429() {
        PasswordResetOtp recent = PasswordResetOtp.builder()
                .id(UUID.randomUUID())
                .email("user@example.com")
                .otpHash("h")
                .expiresAt(Instant.now().plusSeconds(250))
                .createdAt(Instant.now().minusSeconds(20))
                .build();
        when(otpRepository.findTopByEmailOrderByCreatedAtDesc("user@example.com"))
                .thenReturn(Optional.of(recent));

        assertThatThrownBy(() -> passwordResetService.requestOtp(
                ForgotPasswordRequest.builder().email("user@example.com").build(),
                true
        ))
                .isInstanceOf(TooManyRequestsException.class)
                .satisfies(ex -> {
                    TooManyRequestsException tmr = (TooManyRequestsException) ex;
                    assertThat(tmr.getErrorCode()).isEqualTo("OTP_RESEND_COOLDOWN");
                    assertThat(tmr.getRetryAfterSeconds()).isBetween(35L, 41L);
                });

        verifyNoInteractions(outboxService, eventPublisher);
    }

    @Test
    @DisplayName("requestOtp: enforces 5 requests/hour cap with 429 TooManyRequestsException")
    void requestOtp_hourlyLimitExceeded_throws429() {
        Instant oldFirst = Instant.now().minusSeconds(1800);
        PasswordResetOtp oldest = PasswordResetOtp.builder().createdAt(oldFirst).build();
        PasswordResetOtp latest = PasswordResetOtp.builder().createdAt(Instant.now().minusSeconds(90)).build();

        when(otpRepository.findTopByEmailOrderByCreatedAtDesc("user@example.com"))
                .thenReturn(Optional.of(latest));
        when(otpRepository.findByEmailAndCreatedAtAfterOrderByCreatedAtAsc(eq("user@example.com"), any()))
                .thenReturn(List.of(oldest, oldest, oldest, oldest, latest));

        assertThatThrownBy(() -> passwordResetService.requestOtp(
                ForgotPasswordRequest.builder().email("user@example.com").build(),
                true
        ))
                .isInstanceOf(TooManyRequestsException.class)
                .satisfies(ex -> {
                    TooManyRequestsException tmr = (TooManyRequestsException) ex;
                    assertThat(tmr.getErrorCode()).isEqualTo("OTP_RATE_LIMIT_EXCEEDED");
                    assertThat(tmr.getRetryAfterSeconds()).isGreaterThan(1700L);
                });

        verify(otpRepository, never()).save(any());
        verifyNoInteractions(outboxService, eventPublisher);
    }

    @Test
    @DisplayName("requestOtp: unknown email records rate-limit marker but does not emit email event")
    void requestOtp_unknownEmail_doesNotLeakOrSendEmail() {
        when(otpRepository.findTopByEmailOrderByCreatedAtDesc("unknown@example.com"))
                .thenReturn(Optional.empty());
        when(otpRepository.findByEmailAndCreatedAtAfterOrderByCreatedAtAsc(eq("unknown@example.com"), any()))
                .thenReturn(List.of());
        when(userRepository.findByEmail("unknown@example.com")).thenReturn(Optional.empty());
        when(otpRepository.save(any(PasswordResetOtp.class))).thenAnswer(inv -> inv.getArgument(0));

        ForgotPasswordResponse resp = passwordResetService.requestOtp(
                ForgotPasswordRequest.builder().email("unknown@example.com").build(),
                false
        );

        assertThat(resp.getResendsRemainingInWindow()).isEqualTo(4);
        verify(otpRepository).save(any(PasswordResetOtp.class));
        verifyNoInteractions(outboxService, eventPublisher);
    }

    @Test
    @DisplayName("verifyOtp + resetPassword: invalidates on 5th wrong guess, succeeds on valid OTP and revokes tokens")
    void verifyOtp_and_resetPassword_flow() throws Exception {
        String otp = "123456";
        String otpHash = sha256("user@example.com:" + otp);
        PasswordResetOtp active = PasswordResetOtp.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .email("user@example.com")
                .otpHash(otpHash)
                .attemptCount(0)
                .maxAttempts(5)
                .expiresAt(Instant.now().plusSeconds(240))
                .createdAt(Instant.now().minusSeconds(60))
                .build();

        when(otpRepository.findTopByEmailAndConsumedAtIsNullAndInvalidatedAtIsNullOrderByCreatedAtDesc("user@example.com"))
                .thenReturn(Optional.of(active));
        when(otpRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        // Wrong OTP decrements remaining attempts
        assertThatThrownBy(() -> passwordResetService.verifyOtp(
                VerifyOtpRequest.builder().email("user@example.com").otp("000000").build()
        ))
                .isInstanceOf(BadRequestException.class)
                .satisfies(ex -> {
                    BadRequestException bre = (BadRequestException) ex;
                    assertThat(bre.getErrorCode()).isEqualTo("INVALID_OTP");
                    assertThat(bre.getRemainingAttempts()).isEqualTo(4);
                });

        // Valid OTP issues one-time reset token
        VerifyOtpResponse verifyResp = passwordResetService.verifyOtp(
                VerifyOtpRequest.builder().email("user@example.com").otp("123456").build()
        );
        assertThat(verifyResp.isVerified()).isTrue();
        assertThat(verifyResp.getResetToken()).isNotBlank();

        // Reset password updates password hash, consumes OTP, and revokes refresh tokens
        when(userRepository.findByEmail("user@example.com")).thenReturn(Optional.of(activeUser));
        when(passwordEncoder.encode("NewStrongPass123!")).thenReturn("new_encoded_hash");

        passwordResetService.resetPassword(
                ResetPasswordRequest.builder()
                        .email("user@example.com")
                        .resetToken(verifyResp.getResetToken())
                        .newPassword("NewStrongPass123!")
                        .build()
        );

        assertThat(activeUser.getPasswordHash()).isEqualTo("new_encoded_hash");
        assertThat(active.getConsumedAt()).isNotNull();
        verify(userRepository).save(activeUser);
        verify(refreshTokenRepository).revokeAllByUserId(eq(userId), any(Instant.class));
    }

    @Test
    @DisplayName("verifyOtp: locks OTP on max failed attempts (5/5)")
    void verifyOtp_maxAttemptsExceeded_invalidatesOtp() throws Exception {
        PasswordResetOtp active = PasswordResetOtp.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .email("user@example.com")
                .otpHash(sha256("user@example.com:654321"))
                .attemptCount(4)
                .maxAttempts(5)
                .expiresAt(Instant.now().plusSeconds(120))
                .build();
        when(otpRepository.findTopByEmailAndConsumedAtIsNullAndInvalidatedAtIsNullOrderByCreatedAtDesc("user@example.com"))
                .thenReturn(Optional.of(active));
        when(otpRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        assertThatThrownBy(() -> passwordResetService.verifyOtp(
                VerifyOtpRequest.builder().email("user@example.com").otp("111111").build()
        ))
                .isInstanceOf(BadRequestException.class)
                .satisfies(ex -> {
                    BadRequestException bre = (BadRequestException) ex;
                    assertThat(bre.getErrorCode()).isEqualTo("OTP_MAX_ATTEMPTS_EXCEEDED");
                    assertThat(bre.getRemainingAttempts()).isEqualTo(0);
                });

        assertThat(active.getInvalidatedAt()).isNotNull();
    }

    private String sha256(String input) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        return HexFormat.of().formatHex(md.digest(input.getBytes(StandardCharsets.UTF_8)));
    }
}
