package com.jobmatch.module.billing;

import com.jobmatch.module.billing.entity.BillingPlan;
import com.jobmatch.module.billing.entity.QuotaReservation;
import com.jobmatch.module.billing.entity.UserQuotaBalance;
import com.jobmatch.module.billing.exception.QuotaExceededException;
import com.jobmatch.module.billing.repository.BillingPlanRepository;
import com.jobmatch.module.billing.repository.QuotaReservationRepository;
import com.jobmatch.module.billing.repository.UserQuotaBalanceRepository;
import com.jobmatch.module.billing.repository.UserSubscriptionRepository;
import com.jobmatch.module.billing.service.EntitlementService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class EntitlementServiceTest {

    @Mock private UserSubscriptionRepository subscriptionRepository;
    @Mock private UserQuotaBalanceRepository quotaBalanceRepository;
    @Mock private QuotaReservationRepository reservationRepository;
    @Mock private BillingPlanRepository planRepository;

    @InjectMocks
    private EntitlementService entitlementService;

    private UUID userId;
    private BillingPlan freePlan;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        freePlan = new BillingPlan();
        freePlan.setId("CANDIDATE_FREE");
        freePlan.setTargetRole("CANDIDATE");
        freePlan.setPlanTier("FREE");
        freePlan.setQuotasJson(Map.of("INTERVIEW_S2S", 5, "DEEP_MATCH", 3));
        freePlan.setQuotaPeriodsJson(Map.of("INTERVIEW_S2S", "MONTHLY", "DEEP_MATCH", "DAILY"));
        freePlan.setFeaturesJson(Map.of("AI_COACHING", true));
    }

    @Test
    @DisplayName("reserveQuota: deducts period first, then addon; throws 402 when both exhausted")
    void reserveQuota_deductsPeriodThenAddonThenThrows() {
        UserQuotaBalance balance = new UserQuotaBalance();
        balance.setUserId(userId);
        balance.setFeatureKey("INTERVIEW_S2S");
        balance.setPeriodRemaining(1);
        balance.setAddonRemaining(1);
        balance.setPeriodType("MONTHLY");
        balance.setPeriodResetAt(Instant.now().plusSeconds(3600));

        when(reservationRepository.findBySessionRef(any())).thenReturn(Optional.empty());
        when(quotaBalanceRepository.findByUserIdAndFeatureKeyForUpdate(userId, "INTERVIEW_S2S"))
                .thenReturn(Optional.of(balance));
        when(reservationRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        // 1st reserve -> takes from PERIOD
        QuotaReservation r1 = entitlementService.reserveQuota(userId, "INTERVIEW_S2S", "s1", "k1", "CANDIDATE_FREE");
        assertThat(r1.getSource()).isEqualTo("PERIOD");
        assertThat(balance.getPeriodRemaining()).isEqualTo(0);
        assertThat(balance.getAddonRemaining()).isEqualTo(1);

        // 2nd reserve -> takes from ADDON
        QuotaReservation r2 = entitlementService.reserveQuota(userId, "INTERVIEW_S2S", "s2", "k2", "CANDIDATE_FREE");
        assertThat(r2.getSource()).isEqualTo("ADDON");
        assertThat(balance.getAddonRemaining()).isEqualTo(0);

        // 3rd reserve -> throws QuotaExceededException
        assertThatThrownBy(() -> entitlementService.reserveQuota(userId, "INTERVIEW_S2S", "s3", "k3", "CANDIDATE_FREE"))
                .isInstanceOf(QuotaExceededException.class);
    }

    @Test
    @DisplayName("refundReservation: refunds when turnCount == 0, idempotent on second call")
    void refundReservation_refundsOnceWhenZeroTurns() {
        QuotaReservation res = new QuotaReservation();
        res.setUserId(userId);
        res.setFeatureKey("INTERVIEW_S2S");
        res.setSessionRef("s1");
        res.setStatus("RESERVED");
        res.setReservedCount(1);
        res.setSource("PERIOD");

        UserQuotaBalance balance = new UserQuotaBalance();
        balance.setUserId(userId);
        balance.setFeatureKey("INTERVIEW_S2S");
        balance.setPeriodRemaining(4);
        balance.setAddonRemaining(0);

        when(reservationRepository.findBySessionRefForUpdate("s1")).thenReturn(Optional.of(res));
        when(quotaBalanceRepository.findByUserIdAndFeatureKeyForUpdate(userId, "INTERVIEW_S2S"))
                .thenReturn(Optional.of(balance));

        entitlementService.refundReservation("s1", 0, 1);
        assertThat(balance.getPeriodRemaining()).isEqualTo(5);
        assertThat(res.getStatus()).isEqualTo("REFUNDED");

        // Second refund call -> no-op
        entitlementService.refundReservation("s1", 0, 1);
        assertThat(balance.getPeriodRemaining()).isEqualTo(5);
    }

    @Test
    @DisplayName("reserveQuota: lazy reset restores period limit while preserving addon")
    void reserveQuota_lazyResetPreservesAddon() {
        UserQuotaBalance balance = new UserQuotaBalance();
        balance.setUserId(userId);
        balance.setFeatureKey("INTERVIEW_S2S");
        balance.setPeriodRemaining(0);
        balance.setAddonRemaining(3);
        balance.setPeriodType("MONTHLY");
        balance.setPeriodResetAt(Instant.now().minusSeconds(60)); // Expired period

        when(subscriptionRepository.findActiveByUserId(userId)).thenReturn(Optional.empty());
        when(planRepository.findById("CANDIDATE_FREE")).thenReturn(Optional.of(freePlan));
        when(reservationRepository.findBySessionRef("s-reset")).thenReturn(Optional.empty());
        when(quotaBalanceRepository.findByUserIdAndFeatureKeyForUpdate(userId, "INTERVIEW_S2S"))
                .thenReturn(Optional.of(balance));
        when(reservationRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        entitlementService.reserveQuota(userId, "INTERVIEW_S2S", "s-reset", null, "CANDIDATE_FREE");

        // 5 from freePlan minus 1 reserved = 4; addon stays 3
        assertThat(balance.getPeriodRemaining()).isEqualTo(4);
        assertThat(balance.getAddonRemaining()).isEqualTo(3);
    }
}
