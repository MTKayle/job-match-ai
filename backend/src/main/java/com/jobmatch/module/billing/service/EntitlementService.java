package com.jobmatch.module.billing.service;

import com.jobmatch.module.billing.entity.*;
import com.jobmatch.module.billing.exception.QuotaExceededException;
import com.jobmatch.module.billing.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.util.*;

/**
 * EntitlementService: Quản lý toàn bộ quota và quyền truy cập feature.
 *
 * Nguyên tắc:
 * 1. 100% Data-driven: đọc limits và period_type từ DB (billing_plans), không hardcode
 * 2. Lazy reset: reset quota khi user sử dụng sau kỳ hạn
 * 3. Reserve/Commit/Refund Saga pattern cho Interview S2S & Deep Match
 * 4. Pessimistic WRITE lock trên user_quota_balances chống race condition
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class EntitlementService {

    public static final String FEATURE_INTERVIEW_S2S = "INTERVIEW_S2S";
    public static final String FEATURE_DEEP_MATCH = "DEEP_MATCH";
    public static final String FEATURE_ACTIVE_JOBS = "ACTIVE_JOBS";
    public static final String FEATURE_AI_RANKING = "AI_RANKING";
    public static final String FEATURE_AI_SCREENING = "AI_SCREENING";
    public static final String FEATURE_AI_COACHING = "AI_COACHING";

    private final UserSubscriptionRepository subscriptionRepository;
    private final UserQuotaBalanceRepository quotaBalanceRepository;
    private final QuotaReservationRepository reservationRepository;
    private final BillingPlanRepository planRepository;

    /**
     * Lấy plan đang active của user. Nếu chưa mua hoặc đã hết hạn -> fallback FREE plan mặc định.
     */
    @Transactional(readOnly = true)
    public BillingPlan getActivePlan(UUID userId, String defaultFreePlanId) {
        return subscriptionRepository.findActiveByUserId(userId)
                .filter(s -> !s.isExpired())
                .map(UserSubscription::getPlan)
                .orElseGet(() -> planRepository.findById(defaultFreePlanId)
                        .orElseThrow(() -> new IllegalStateException("Default plan not found: " + defaultFreePlanId)));
    }

    /**
     * Kiểm tra feature flag (không trừ quota).
     */
    @Transactional(readOnly = true)
    public boolean hasFeatureAccess(UUID userId, String featureKey, String defaultFreePlanId) {
        BillingPlan plan = getActivePlan(userId, defaultFreePlanId);
        return plan.hasFeature(featureKey);
    }

    /**
     * Bắt buộc user phải có quyền dùng feature flag, nếu không ném QuotaExceededException (HTTP 402).
     */
    @Transactional(readOnly = true)
    public void requireFeatureAccess(UUID userId, String featureKey, String defaultFreePlanId) {
        if (!hasFeatureAccess(userId, featureKey, defaultFreePlanId)) {
            throw new QuotaExceededException(featureKey);
        }
    }

    /**
     * Kiểm tra còn quota khả dụng hay không (read-only, tính cả lazy reset).
     */
    @Transactional(readOnly = true)
    public boolean hasQuotaAvailable(UUID userId, String featureKey, String defaultFreePlanId) {
        Optional<UserQuotaBalance> balanceOpt = quotaBalanceRepository.findByUserIdAndFeatureKey(userId, featureKey);
        if (balanceOpt.isEmpty()) {
            BillingPlan plan = getActivePlan(userId, defaultFreePlanId);
            int limit = plan.getQuotaLimit(featureKey);
            return limit == -1 || limit > 0;
        }
        UserQuotaBalance balance = balanceOpt.get();
        if (balance.needsReset()) {
            BillingPlan plan = getActivePlan(userId, defaultFreePlanId);
            int limit = plan.getQuotaLimit(featureKey);
            return limit == -1 || limit > 0 || balance.getAddonRemaining() > 0;
        }
        return balance.getPeriodRemaining() == -1
                || balance.getPeriodRemaining() > 0
                || balance.getAddonRemaining() > 0;
    }

    /**
     * Kiểm tra quota dựa trên số đếm hiện tại (ví dụ: số active jobs của company).
     */
    @Transactional(readOnly = true)
    public void checkCountQuota(UUID userId, String featureKey, long currentCount, String defaultFreePlanId) {
        BillingPlan plan = getActivePlan(userId, defaultFreePlanId);
        int limit = plan.getQuotaLimit(featureKey);
        if (limit == -1) {
            return; // Unlimited
        }
        if (currentCount >= limit) {
            throw new QuotaExceededException(featureKey);
        }
    }

    /**
     * RESERVE quota (Saga step 1): Trừ tạm trước khi thao tác AI bắt đầu.
     * Hỗ trợ idempotency qua idempotencyKey hoặc sessionRef.
     */
    @Transactional
    public QuotaReservation reserveQuota(UUID userId, String featureKey, String sessionRef,
                                         String idempotencyKey, String defaultFreePlanId) {
        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            Optional<QuotaReservation> existingByKey = reservationRepository.findByIdempotencyKey(idempotencyKey);
            if (existingByKey.isPresent()) {
                log.info("Quota already reserved for idempotencyKey={}", idempotencyKey);
                return existingByKey.get();
            }
        }
        Optional<QuotaReservation> existingByRef = reservationRepository.findBySessionRef(sessionRef);
        if (existingByRef.isPresent()) {
            log.info("Quota already reserved for sessionRef={}", sessionRef);
            return existingByRef.get();
        }

        UserQuotaBalance balance = getOrCreateBalance(userId, featureKey, defaultFreePlanId);
        if (balance.needsReset()) {
            applyLazyReset(balance, userId, featureKey, defaultFreePlanId);
        }

        String source;
        if (balance.getPeriodRemaining() == -1) {
            source = "PERIOD";
        } else if (balance.getPeriodRemaining() > 0) {
            balance.setPeriodRemaining(balance.getPeriodRemaining() - 1);
            quotaBalanceRepository.save(balance);
            source = "PERIOD";
        } else if (balance.getAddonRemaining() > 0) {
            balance.setAddonRemaining(balance.getAddonRemaining() - 1);
            quotaBalanceRepository.save(balance);
            source = "ADDON";
        } else {
            throw new QuotaExceededException(featureKey);
        }

        QuotaReservation reservation = new QuotaReservation();
        reservation.setUserId(userId);
        reservation.setFeatureKey(featureKey);
        reservation.setSessionRef(sessionRef);
        reservation.setIdempotencyKey(idempotencyKey);
        reservation.setSource(source);
        reservation = reservationRepository.save(reservation);

        log.info("Quota reserved: userId={}, feature={}, sessionRef={}, source={}, periodLeft={}, addonLeft={}",
                userId, featureKey, sessionRef, source,
                balance.getPeriodRemaining(), balance.getAddonRemaining());
        return reservation;
    }

    /**
     * Cập nhật sessionRef thật sau khi tạo session thành công ở interview-service.
     */
    @Transactional
    public void bindSessionRef(Long reservationId, String realSessionRef) {
        reservationRepository.findById(reservationId).ifPresent(r -> {
            r.setSessionRef(realSessionRef);
            reservationRepository.save(r);
        });
    }

    /**
     * COMMIT reservation (Saga step 2): Xác nhận đã sử dụng thành công. Idempotent.
     */
    @Transactional(readOnly = true)
    public Optional<UUID> findUserIdBySessionRef(String sessionRef) {
        return reservationRepository.findBySessionRef(sessionRef).map(QuotaReservation::getUserId);
    }

    @Transactional
    public void commitReservation(String sessionRef) {
        reservationRepository.findBySessionRefForUpdate(sessionRef).ifPresent(r -> {
            if ("RESERVED".equals(r.getStatus())) {
                r.setStatus("COMMITTED");
                r.setCommittedAt(Instant.now());
                reservationRepository.save(r);
                log.info("Quota committed for sessionRef={}", sessionRef);
            }
        });
    }

    /**
     * REFUND reservation (Saga compensating action): Hoàn trả nếu thất bại hoặc 0 turn. Idempotent.
     */
    @Transactional
    public void refundReservation(String sessionRef, int actualTurnCount, int minTurnCountForCharge) {
        reservationRepository.findBySessionRefForUpdate(sessionRef).ifPresent(r -> {
            if (!"RESERVED".equals(r.getStatus())) {
                log.info("Skip refund: sessionRef={}, status={}", sessionRef, r.getStatus());
                return;
            }

            if (actualTurnCount >= minTurnCountForCharge) {
                log.info("No refund (turns threshold reached): sessionRef={}, turns={} >= min={}",
                        sessionRef, actualTurnCount, minTurnCountForCharge);
                r.setStatus("COMMITTED");
                r.setCommittedAt(Instant.now());
                reservationRepository.save(r);
                return;
            }

            quotaBalanceRepository.findByUserIdAndFeatureKeyForUpdate(r.getUserId(), r.getFeatureKey())
                    .ifPresent(balance -> {
                        if ("PERIOD".equals(r.getSource()) && balance.getPeriodRemaining() != -1) {
                            balance.setPeriodRemaining(balance.getPeriodRemaining() + r.getReservedCount());
                            quotaBalanceRepository.save(balance);
                        } else if ("ADDON".equals(r.getSource())) {
                            balance.setAddonRemaining(balance.getAddonRemaining() + r.getReservedCount());
                            quotaBalanceRepository.save(balance);
                        }
                    });

            r.setStatus("REFUNDED");
            r.setRefundedAt(Instant.now());
            reservationRepository.save(r);
            log.info("Quota refunded for sessionRef={}, turns={}", sessionRef, actualTurnCount);
        });
    }

    /**
     * Trừ quota trực tiếp 1 lượt (khi chắc chắn đã phát sinh chi phí).
     */
    @Transactional
    public void deductQuota(UUID userId, String featureKey, String defaultFreePlanId) {
        UserQuotaBalance balance = getOrCreateBalance(userId, featureKey, defaultFreePlanId);
        if (balance.needsReset()) {
            applyLazyReset(balance, userId, featureKey, defaultFreePlanId);
        }

        if (balance.getPeriodRemaining() == -1) {
            return;
        }

        if (balance.getPeriodRemaining() > 0) {
            balance.setPeriodRemaining(balance.getPeriodRemaining() - 1);
        } else if (balance.getAddonRemaining() > 0) {
            balance.setAddonRemaining(balance.getAddonRemaining() - 1);
        } else {
            throw new QuotaExceededException(featureKey);
        }

        quotaBalanceRepository.save(balance);
    }

    /**
     * Cộng thêm Add-on quota (không bị reset theo kỳ). Tự khởi tạo balance nếu chưa có.
     */
    @Transactional
    public void addAddonQuota(UUID userId, String featureKey, int quantity, String defaultFreePlanId) {
        if (quantity <= 0) return;
        UserQuotaBalance balance = getOrCreateBalance(userId, featureKey, defaultFreePlanId);
        balance.setAddonRemaining(balance.getAddonRemaining() + quantity);
        quotaBalanceRepository.save(balance);
        log.info("Add-on quota added: userId={}, feature={}, +{}, newAddon={}",
                userId, featureKey, quantity, balance.getAddonRemaining());
    }

    /**
     * Lấy quota balances cho user (tự đồng bộ từ plan nếu user chưa có balance row nào).
     */
    @Transactional
    public List<UserQuotaBalance> getOrInitQuotaBalances(UUID userId, String defaultFreePlanId) {
        BillingPlan plan = getActivePlan(userId, defaultFreePlanId);
        Map<String, Integer> quotas = plan.getQuotasJson();
        if (quotas != null) {
            for (String featureKey : quotas.keySet()) {
                UserQuotaBalance b = getOrCreateBalance(userId, featureKey, defaultFreePlanId);
                if (b.needsReset()) {
                    applyLazyReset(b, userId, featureKey, defaultFreePlanId);
                }
            }
        }
        return quotaBalanceRepository.findByUserId(userId);
    }

    /**
     * Kích hoạt quota sau khi mua subscription mới.
     */
    @Transactional
    public void activateSubscriptionQuota(UUID userId, BillingPlan plan) {
        Map<String, Integer> quotas = plan.getQuotasJson();
        if (quotas == null) return;

        quotas.forEach((featureKey, limit) -> {
            UserQuotaBalance balance = quotaBalanceRepository
                    .findByUserIdAndFeatureKeyForUpdate(userId, featureKey)
                    .orElseGet(() -> {
                        UserQuotaBalance b = new UserQuotaBalance();
                        b.setUserId(userId);
                        b.setFeatureKey(featureKey);
                        b.setAddonRemaining(0);
                        return b;
                    });

            String periodType = plan.getQuotaPeriod(featureKey);
            balance.setPeriodType(periodType);
            balance.setPeriodRemaining(limit);
            balance.setPeriodResetAt(calcNextReset(periodType));
            balance.setPlanIdAtReset(plan.getId());
            quotaBalanceRepository.save(balance);
        });

        log.info("Activated quota for userId={}, planId={}", userId, plan.getId());
    }

    // ---- Private helpers ----

    private UserQuotaBalance getOrCreateBalance(UUID userId, String featureKey, String defaultFreePlanId) {
        Optional<UserQuotaBalance> existing = quotaBalanceRepository.findByUserIdAndFeatureKeyForUpdate(userId, featureKey);
        if (existing.isPresent()) {
            return existing.get();
        }

        BillingPlan activePlan = getActivePlan(userId, defaultFreePlanId);
        int limit = activePlan.getQuotaLimit(featureKey);
        String periodType = activePlan.getQuotaPeriod(featureKey);
        Instant nextReset = calcNextReset(periodType);

        // Atomic insert-if-absent prevents unique constraint failure on concurrent first-time requests
        quotaBalanceRepository.insertIfAbsent(
                userId, featureKey, limit, periodType, nextReset, activePlan.getId());

        return quotaBalanceRepository.findByUserIdAndFeatureKeyForUpdate(userId, featureKey)
                .orElseThrow(() -> new IllegalStateException("Failed to initialize quota balance for user " + userId));
    }

    private void applyLazyReset(UserQuotaBalance balance, UUID userId, String featureKey, String defaultFreePlanId) {
        BillingPlan currentPlan = getActivePlan(userId, defaultFreePlanId);
        int newLimit = currentPlan.getQuotaLimit(featureKey);
        String newPeriodType = currentPlan.getQuotaPeriod(featureKey);
        balance.setPeriodType(newPeriodType);
        balance.setPeriodRemaining(newLimit);
        balance.setPeriodResetAt(calcNextReset(newPeriodType));
        balance.setPlanIdAtReset(currentPlan.getId());
        quotaBalanceRepository.save(balance);
        log.info("Lazy quota reset: userId={}, feature={}, plan={}, newLimit={}",
                userId, featureKey, currentPlan.getId(), newLimit);
    }

    private Instant calcNextReset(String periodType) {
        return switch (periodType != null ? periodType.toUpperCase(Locale.ROOT) : "MONTHLY") {
            case "DAILY" -> LocalDate.now(ZoneOffset.UTC)
                    .plusDays(1)
                    .atStartOfDay(ZoneOffset.UTC)
                    .toInstant();
            default -> LocalDate.now(ZoneOffset.UTC)
                    .plusMonths(1)
                    .withDayOfMonth(1)
                    .atStartOfDay(ZoneOffset.UTC)
                    .toInstant();
        };
    }
}
