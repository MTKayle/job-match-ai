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

    @Test
    @DisplayName("Boundary: CANDIDATE_FREE allows 5 interviews/month and blocks 6th with 402")
    void boundary_fiveFreeInterviewsPerMonth() {
        UserQuotaBalance balance = new UserQuotaBalance();
        balance.setUserId(userId);
        balance.setFeatureKey("INTERVIEW_S2S");
        balance.setPeriodRemaining(5);
        balance.setAddonRemaining(0);
        balance.setPeriodType("MONTHLY");
        balance.setPeriodResetAt(Instant.now().plusSeconds(3600));

        when(reservationRepository.findBySessionRef(any())).thenReturn(Optional.empty());
        when(quotaBalanceRepository.findByUserIdAndFeatureKeyForUpdate(userId, "INTERVIEW_S2S"))
                .thenReturn(Optional.of(balance));
        when(reservationRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        for (int i = 1; i <= 5; i++) {
            entitlementService.reserveQuota(userId, "INTERVIEW_S2S", "int-" + i, null, "CANDIDATE_FREE");
        }
        assertThat(balance.getPeriodRemaining()).isEqualTo(0);

        assertThatThrownBy(() -> entitlementService.reserveQuota(userId, "INTERVIEW_S2S", "int-6", null, "CANDIDATE_FREE"))
                .isInstanceOf(QuotaExceededException.class);
    }

    @Test
    @DisplayName("Boundary: CANDIDATE_FREE allows 3 Deep Matches/day and blocks 4th with 402")
    void boundary_threeDeepMatchPerDay() {
        UserQuotaBalance balance = new UserQuotaBalance();
        balance.setUserId(userId);
        balance.setFeatureKey("DEEP_MATCH");
        balance.setPeriodRemaining(3);
        balance.setAddonRemaining(0);
        balance.setPeriodType("DAILY");
        balance.setPeriodResetAt(Instant.now().plusSeconds(3600));

        when(reservationRepository.findBySessionRef(any())).thenReturn(Optional.empty());
        when(quotaBalanceRepository.findByUserIdAndFeatureKeyForUpdate(userId, "DEEP_MATCH"))
                .thenReturn(Optional.of(balance));
        when(reservationRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        for (int i = 1; i <= 3; i++) {
            entitlementService.reserveQuota(userId, "DEEP_MATCH", "dm-" + i, null, "CANDIDATE_FREE");
        }
        assertThat(balance.getPeriodRemaining()).isEqualTo(0);

        assertThatThrownBy(() -> entitlementService.reserveQuota(userId, "DEEP_MATCH", "dm-4", null, "CANDIDATE_FREE"))
                .isInstanceOf(QuotaExceededException.class);
    }

    @Test
    @DisplayName("Boundary: RECRUITER_STARTER allows 5 active jobs, blocks 6th; PRO allows unlimited (-1)")
    void boundary_fiveActiveJobs() {
        BillingPlan starter = new BillingPlan();
        starter.setId("RECRUITER_STARTER");
        starter.setQuotasJson(Map.of("ACTIVE_JOBS", 5));

        when(subscriptionRepository.findActiveByUserId(userId)).thenReturn(Optional.empty());
        when(planRepository.findById("RECRUITER_STARTER")).thenReturn(Optional.of(starter));

        // 4 active jobs -> can publish 5th
        entitlementService.checkCountQuota(userId, "ACTIVE_JOBS", 4, "RECRUITER_STARTER");

        // 5 active jobs -> blocks 6th
        assertThatThrownBy(() -> entitlementService.checkCountQuota(userId, "ACTIVE_JOBS", 5, "RECRUITER_STARTER"))
                .isInstanceOf(QuotaExceededException.class);

        // Upgrade to Business Pro (-1 unlimited)
        BillingPlan pro = new BillingPlan();
        pro.setId("RECRUITER_BUSINESS_PRO");
        pro.setQuotasJson(Map.of("ACTIVE_JOBS", -1));
        com.jobmatch.module.billing.entity.UserSubscription sub = new com.jobmatch.module.billing.entity.UserSubscription();
        sub.setUserId(userId);
        sub.setPlanId("RECRUITER_BUSINESS_PRO");
        sub.setPlan(pro);
        when(subscriptionRepository.findActiveByUserId(userId)).thenReturn(Optional.of(sub));

        entitlementService.checkCountQuota(userId, "ACTIVE_JOBS", 999, "RECRUITER_STARTER");
    }

    @Test
    @DisplayName("commitReservation & refundReservation: turnCount >= 1 commits instead of refunding")
    void commitAndNoRefundWhenTurnsCompleted() {
        QuotaReservation res = new QuotaReservation();
        res.setUserId(userId);
        res.setFeatureKey("INTERVIEW_S2S");
        res.setSessionRef("s-turns");
        res.setStatus("RESERVED");
        res.setReservedCount(1);
        res.setSource("PERIOD");

        when(reservationRepository.findBySessionRefForUpdate("s-turns")).thenReturn(Optional.of(res));

        entitlementService.refundReservation("s-turns", 2, 1);
        assertThat(res.getStatus()).isEqualTo("COMMITTED");
        verifyNoInteractions(quotaBalanceRepository);

        QuotaReservation res2 = new QuotaReservation();
        res2.setSessionRef("s-commit");
        res2.setStatus("RESERVED");
        when(reservationRepository.findBySessionRefForUpdate("s-commit")).thenReturn(Optional.of(res2));
        entitlementService.commitReservation("s-commit");
        assertThat(res2.getStatus()).isEqualTo("COMMITTED");
        // Idempotent second commit
        entitlementService.commitReservation("s-commit");
        assertThat(res2.getStatus()).isEqualTo("COMMITTED");
    }
}
