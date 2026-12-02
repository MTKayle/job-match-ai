package com.jobmatch.module.auth.service;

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
import com.jobmatch.module.auth.repository.PasswordResetOtpRepository;
import com.jobmatch.module.auth.repository.RefreshTokenRepository;
import com.jobmatch.module.auth.repository.UserRepository;
import com.jobmatch.module.notification.service.OutboxService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

/**
 * Manages forgot-password OTP generation, resend cooldown/hourly rate limiting,
 * attempt tracking, verification, password reset, and async Kafka email outbox dispatch.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PasswordResetService {

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordResetOtpRepository otpRepository;
    private final PasswordEncoder passwordEncoder;
    private final OutboxService outboxService;
    private final EventPublisher eventPublisher;

    private final SecureRandom secureRandom = new SecureRandom();

    @Value("${app.auth.otp.expiry-seconds:300}")
    private long otpExpirySeconds = 300;

    @Value("${app.auth.otp.resend-cooldown-seconds:60}")
    private long resendCooldownSeconds = 60;

    @Value("${app.auth.otp.max-requests-per-hour:5}")
    private int maxRequestsPerHour = 5;

    @Value("${app.auth.otp.max-attempts:5}")
    private int maxAttempts = 5;

    @Value("${app.auth.otp.reset-token-expiry-seconds:600}")
    private long resetTokenExpirySeconds = 600;

    @Transactional
    public ForgotPasswordResponse requestOtp(ForgotPasswordRequest request, boolean isResend) {
        String email = normalizeEmail(request.getEmail());
        String locale = normalizeLocale(request.getLocale());
        Instant now = Instant.now();

        // 1. Enforce resend cooldown (60s between consecutive requests for the same email)
        Optional<PasswordResetOtp> latestOpt = otpRepository.findTopByEmailOrderByCreatedAtDesc(email);
        if (latestOpt.isPresent()) {
            Instant cooldownUntil = latestOpt.get().getCreatedAt().plusSeconds(resendCooldownSeconds);
            if (now.isBefore(cooldownUntil)) {
                long waitSeconds = Math.max(1L, Duration.between(now, cooldownUntil).getSeconds());
                throw new TooManyRequestsException(
                        "Vui lòng đợi " + waitSeconds + " giây trước khi gửi lại mã OTP.",
                        "OTP_RESEND_COOLDOWN",
                        waitSeconds
                );
            }
        }

        // 2. Enforce hourly send/resend cap (sliding 60-minute window)
        Instant windowStart = now.minusSeconds(3600);
        List<PasswordResetOtp> recentRequests = otpRepository.findByEmailAndCreatedAtAfterOrderByCreatedAtAsc(email, windowStart);
        if (recentRequests.size() >= maxRequestsPerHour) {
            Instant oldestResetAt = recentRequests.get(0).getCreatedAt().plusSeconds(3600);
            long waitSeconds = Math.max(1L, Duration.between(now, oldestResetAt).getSeconds());
            throw new TooManyRequestsException(
                    "Bạn đã vượt quá số lần gửi mã OTP cho phép trong 1 giờ. Vui lòng thử lại sau.",
                    "OTP_RATE_LIMIT_EXCEEDED",
                    waitSeconds
            );
        }

        // 3. Invalidate all previously active OTPs for this email (only newest OTP remains valid)
        otpRepository.invalidateAllActiveByEmail(email, now);

        Optional<User> activeUserOpt = userRepository.findByEmail(email).filter(User::isActive);
        String rawOtp = generateSixDigitOtp();

        PasswordResetOtp record = PasswordResetOtp.builder()
                .userId(activeUserOpt.map(User::getId).orElse(null))
                .email(email)
                .otpHash(hashWithEmail(email, rawOtp))
                .attemptCount(0)
                .maxAttempts(maxAttempts)
                .expiresAt(now.plusSeconds(otpExpirySeconds))
                .createdAt(now)
                .build();
        PasswordResetOtp saved = otpRepository.save(record);

        // 4. Only dispatch email for real active users (prevents email enumeration & quota abuse)
        if (activeUserOpt.isPresent()) {
            User user = activeUserOpt.get();
            UUID requestId = saved.getId() != null ? saved.getId() : UUID.randomUUID();
            int expiryMinutes = Math.max(1, (int) Math.ceil(otpExpirySeconds / 60.0));

            PasswordResetOtpRequestedEvent event = PasswordResetOtpRequestedEvent.builder()
                    .userId(user.getId())
                    .otpRequestId(requestId)
                    .email(user.getEmail())
                    .recipientName(user.getFullName() != null ? user.getFullName() : user.getEmail())
                    .otp(rawOtp)
                    .expiryMinutes(expiryMinutes)
                    .locale(locale)
                    .build();

            UUID outboxId = outboxService.recordEvent(
                    "PasswordResetOtp",
                    requestId,
                    event,
                    KafkaTopics.NOTIFICATION_EVENTS,
                    user.getId().toString()
            );

            if (TransactionSynchronizationManager.isSynchronizationActive()) {
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        dispatchOtpEvent(event, outboxId);
                    }
                });
            } else {
                dispatchOtpEvent(event, outboxId);
            }
            log.info("[PasswordReset] Queued {} OTP request id={} userId={}",
                    isResend ? "resend" : "initial", requestId, user.getId());
        } else {
            log.info("[PasswordReset] Accepted {} request for non-active/unknown email (no email sent)",
                    isResend ? "resend" : "initial");
        }

        int usedCount = recentRequests.size() + 1;
        int remaining = Math.max(0, maxRequestsPerHour - usedCount);

        return ForgotPasswordResponse.builder()
                .message("Nếu email tồn tại trong hệ thống, mã OTP 6 chữ số đã được gửi tới hộp thư của bạn.")
                .otpExpirySeconds(otpExpirySeconds)
                .resendCooldownSeconds(resendCooldownSeconds)
                .resendsRemainingInWindow(remaining)
                .maxAttempts(maxAttempts)
                .build();
    }

    @Transactional(noRollbackFor = BadRequestException.class)
    public VerifyOtpResponse verifyOtp(VerifyOtpRequest request) {
        String email = normalizeEmail(request.getEmail());
        Instant now = Instant.now();

        PasswordResetOtp activeOtp = otpRepository
                .findTopByEmailAndConsumedAtIsNullAndInvalidatedAtIsNullOrderByCreatedAtDesc(email)
                .orElseThrow(() -> new BadRequestException(
                        "Mã OTP không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu gửi lại mã mới.",
                        "INVALID_OR_EXPIRED_OTP"
                ));

        if (activeOtp.getExpiresAt().isBefore(now)) {
            activeOtp.setInvalidatedAt(now);
            otpRepository.save(activeOtp);
            throw new BadRequestException(
                    "Mã OTP đã hết hạn. Vui lòng nhấn gửi lại mã mới.",
                    "OTP_EXPIRED"
            );
        }

        String expectedHash = activeOtp.getOtpHash();
        String providedHash = hashWithEmail(email, request.getOtp().trim());
        boolean matched = MessageDigest.isEqual(
                expectedHash.getBytes(StandardCharsets.UTF_8),
                providedHash.getBytes(StandardCharsets.UTF_8)
        );

        if (!matched) {
            int nextAttempts = activeOtp.getAttemptCount() + 1;
            activeOtp.setAttemptCount(nextAttempts);
            if (nextAttempts >= activeOtp.getMaxAttempts()) {
                activeOtp.setInvalidatedAt(now);
                otpRepository.save(activeOtp);
                throw new BadRequestException(
                        "Bạn đã nhập sai mã OTP quá số lần cho phép. Vui lòng yêu cầu mã mới.",
                        "OTP_MAX_ATTEMPTS_EXCEEDED",
                        0
                );
            }
            otpRepository.save(activeOtp);
            int remaining = activeOtp.getMaxAttempts() - nextAttempts;
            throw new BadRequestException(
                    "Mã OTP không chính xác. Bạn còn " + remaining + " lần thử.",
                    "INVALID_OTP",
                    remaining
            );
        }

        String rawResetToken = generateResetToken();
        activeOtp.setResetTokenHash(sha256Hex(rawResetToken));
        activeOtp.setVerifiedAt(now);
        activeOtp.setResetExpiresAt(now.plusSeconds(resetTokenExpirySeconds));
        otpRepository.save(activeOtp);

        return VerifyOtpResponse.builder()
                .verified(true)
                .resetToken(rawResetToken)
                .resetTokenExpirySeconds(resetTokenExpirySeconds)
                .build();
    }

    @Transactional
    public void resetPassword(ResetPasswordRequest request) {
        String email = normalizeEmail(request.getEmail());
        Instant now = Instant.now();

        PasswordResetOtp activeOtp = otpRepository
                .findTopByEmailAndConsumedAtIsNullAndInvalidatedAtIsNullOrderByCreatedAtDesc(email)
                .orElseThrow(() -> new BadRequestException(
                        "Phiên đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.",
                        "INVALID_RESET_TOKEN"
                ));

        if (activeOtp.getVerifiedAt() == null
                || activeOtp.getResetTokenHash() == null
                || activeOtp.getResetExpiresAt() == null
                || activeOtp.getResetExpiresAt().isBefore(now)) {
            activeOtp.setInvalidatedAt(now);
            otpRepository.save(activeOtp);
            throw new BadRequestException(
                    "Phiên đặt lại mật khẩu đã hết hạn. Vui lòng thực hiện lại.",
                    "RESET_TOKEN_EXPIRED"
            );
        }

        String providedTokenHash = sha256Hex(request.getResetToken().trim());
        boolean tokenMatches = MessageDigest.isEqual(
                activeOtp.getResetTokenHash().getBytes(StandardCharsets.UTF_8),
                providedTokenHash.getBytes(StandardCharsets.UTF_8)
        );
        if (!tokenMatches) {
            throw new BadRequestException(
                    "Mã xác thực đặt lại mật khẩu không hợp lệ.",
                    "INVALID_RESET_TOKEN"
            );
        }

        User user = userRepository.findByEmail(email)
                .filter(User::isActive)
                .orElseThrow(() -> new BadRequestException(
                        "Tài khoản không tồn tại hoặc đã bị vô hiệu hóa.",
                        "USER_NOT_ACTIVE"
                ));

        user.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
        userRepository.save(user);

        activeOtp.setConsumedAt(now);
        otpRepository.save(activeOtp);

        // Revoke all active refresh tokens on password reset for security
        refreshTokenRepository.revokeAllByUserId(user.getId(), now);
        log.info("[PasswordReset] Completed password reset and revoked refresh tokens for userId={}", user.getId());
    }

    private void dispatchOtpEvent(PasswordResetOtpRequestedEvent event, UUID outboxId) {
        var future = eventPublisher.publishPasswordResetOtpRequested(event);
        if (future != null) {
            future.whenComplete((res, ex) -> {
                if (ex == null) {
                    outboxService.markPublished(outboxId);
                }
            });
        }
    }

    private String generateSixDigitOtp() {
        return String.format("%06d", secureRandom.nextInt(1_000_000));
    }

    private String generateResetToken() {
        byte[] bytes = new byte[32];
        secureRandom.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private String normalizeEmail(String raw) {
        return raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
    }

    private String normalizeLocale(String raw) {
        return (raw != null && raw.trim().toLowerCase(Locale.ROOT).startsWith("en")) ? "en" : "vi";
    }

    private String hashWithEmail(String normalizedEmail, String value) {
        return sha256Hex(normalizedEmail + ":" + value);
    }

    private String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm not available", e);
        }
    }
}
