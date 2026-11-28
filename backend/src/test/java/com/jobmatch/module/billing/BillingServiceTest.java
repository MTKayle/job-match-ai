package com.jobmatch.module.billing;

import com.jobmatch.module.auth.entity.UserRole;
import com.jobmatch.module.billing.dto.CheckoutResponse;
import com.jobmatch.module.billing.entity.*;
import com.jobmatch.module.billing.gateway.PaymentGatewayFactory;
import com.jobmatch.module.billing.gateway.PaymentGatewayProvider;
import com.jobmatch.module.billing.repository.*;
import com.jobmatch.module.billing.service.BillingService;
import com.jobmatch.module.billing.service.EntitlementService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BillingServiceTest {

    @Mock private PaymentGatewayFactory gatewayFactory;
    @Mock private BillingPlanRepository planRepository;
    @Mock private PaymentOrderRepository orderRepository;
    @Mock private PaymentWebhookLogRepository webhookLogRepository;
    @Mock private UserSubscriptionRepository subscriptionRepository;
    @Mock private EntitlementService entitlementService;

    @InjectMocks
    private BillingService billingService;

    private UUID userId;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
    }

    @Test
    @DisplayName("checkout: duplicate idempotencyKey returns existing order without calling gateway")
    void checkout_duplicateIdempotencyKey_returnsExistingOrder() {
        PaymentOrder existing = new PaymentOrder();
        existing.setUserId(userId);
        existing.setOrderCode(100042L);
        existing.setCheckoutUrl("https://pay.payos.vn/web/abc");
        existing.setQrCode("qr-data");
        existing.setStatus("PENDING");

        when(orderRepository.findByIdempotencyKey("idem-123")).thenReturn(Optional.of(existing));

        CheckoutResponse response = billingService.checkout(
                userId, UserRole.CANDIDATE, "CANDIDATE_PRO", "idem-123", "Test User", "test@example.com");

        assertThat(response.getOrderCode()).isEqualTo(100042L);
        assertThat(response.getCheckoutUrl()).isEqualTo("https://pay.payos.vn/web/abc");
        verifyNoInteractions(gatewayFactory);
    }

    @Test
    @DisplayName("handleWebhook: idempotent processing activates PRO subscription only once")
    void handleWebhook_idempotent_processesOnlyOnce() {
        BillingPlan proPlan = new BillingPlan();
        proPlan.setId("CANDIDATE_PRO");
        proPlan.setTargetRole("CANDIDATE");
        proPlan.setPlanTier("PRO");
        proPlan.setPriceVnd(15000);
        proPlan.setBillingCycle("MONTHLY");

        PaymentOrder order = new PaymentOrder();
        order.setId(1L);
        order.setUserId(userId);
        order.setPlanId("CANDIDATE_PRO");
        order.setOrderCode(100001L);
        order.setAmountVnd(15000);
        order.setStatus("PENDING");

        Map<String, Object> data = Map.of(
                "orderCode", 100001L,
                "amount", 15000,
                "code", "00",
                "reference", "TXN_999"
        );
        Map<String, Object> payload = Map.of("data", data, "success", true);

        // First call: not processed yet
        when(webhookLogRepository.findByGatewayAndTransactionId("PAYOS", "TXN_999"))
                .thenReturn(Optional.empty());
        when(webhookLogRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(orderRepository.findByOrderCodeForUpdate(100001L)).thenReturn(Optional.of(order));
        when(planRepository.findById("CANDIDATE_PRO")).thenReturn(Optional.of(proPlan));
        when(subscriptionRepository.findActiveByUserIdForUpdate(userId)).thenReturn(Optional.empty());

        billingService.handleWebhook(payload);

        assertThat(order.getStatus()).isEqualTo("PAID");
        verify(entitlementService, times(1)).activateSubscriptionQuota(userId, proPlan);
        verify(subscriptionRepository, times(1)).save(any(UserSubscription.class));

        // Second call with same TXN_999 (already processed) -> completely skipped
        PaymentWebhookLog processedLog = new PaymentWebhookLog();
        processedLog.setProcessed(true);
        when(webhookLogRepository.findByGatewayAndTransactionId("PAYOS", "TXN_999"))
                .thenReturn(Optional.of(processedLog));

        billingService.handleWebhook(payload);

        // Still only 1 invocation total
        verify(entitlementService, times(1)).activateSubscriptionQuota(userId, proPlan);
    }

    @Test
    @DisplayName("handleWebhook: rejects activation if paidAmount < order.amountVnd")
    void handleWebhook_amountMismatch_doesNotActivate() {
        PaymentOrder order = new PaymentOrder();
        order.setId(1L);
        order.setUserId(userId);
        order.setPlanId("CANDIDATE_PRO");
        order.setOrderCode(100002L);
        order.setAmountVnd(15000);
        order.setStatus("PENDING");

        Map<String, Object> data = Map.of(
                "orderCode", 100002L,
                "amount", 2000, // Underpaid!
                "code", "00",
                "reference", "TXN_UNDERPAID"
        );
        Map<String, Object> payload = Map.of("data", data, "success", true);

        when(webhookLogRepository.findByGatewayAndTransactionId("PAYOS", "TXN_UNDERPAID"))
                .thenReturn(Optional.empty());
        when(webhookLogRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(orderRepository.findByOrderCodeForUpdate(100002L)).thenReturn(Optional.of(order));

        billingService.handleWebhook(payload);

        assertThat(order.getStatus()).isEqualTo("PENDING");
        verifyNoInteractions(entitlementService);
    }
}
