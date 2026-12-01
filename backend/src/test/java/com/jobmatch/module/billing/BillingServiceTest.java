package com.jobmatch.module.billing;

import com.jobmatch.core.event.EventPublisher;
import com.jobmatch.core.event.KafkaTopics;
import com.jobmatch.core.event.PaymentSucceededEvent;
import com.jobmatch.module.auth.entity.UserRole;
import com.jobmatch.module.billing.dto.CheckoutResponse;
import com.jobmatch.module.billing.entity.*;
import com.jobmatch.module.billing.gateway.PaymentGatewayFactory;
import com.jobmatch.module.billing.gateway.PaymentGatewayProvider;
import com.jobmatch.module.billing.repository.*;
import com.jobmatch.module.billing.service.BillingService;
import com.jobmatch.module.billing.service.EntitlementService;
import com.jobmatch.module.notification.service.OutboxService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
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
    @Mock private OutboxService outboxService;
    @Mock private EventPublisher eventPublisher;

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
        proPlan.setName("Candidate Pro");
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
        order.setGateway("PAYOS");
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

        ArgumentCaptor<PaymentSucceededEvent> eventCaptor = ArgumentCaptor.forClass(PaymentSucceededEvent.class);
        verify(outboxService, times(1)).recordEvent(
                eq("PaymentOrder"),
                any(UUID.class),
                eventCaptor.capture(),
                eq(KafkaTopics.NOTIFICATION_EVENTS),
                eq(userId.toString())
        );
        verify(eventPublisher, times(1)).publishPaymentSucceeded(eventCaptor.getValue());
        assertThat(eventCaptor.getValue().getOrderCode()).isEqualTo(100001L);
        assertThat(eventCaptor.getValue().getPlanId()).isEqualTo("CANDIDATE_PRO");
        assertThat(eventCaptor.getValue().getPlanName()).isEqualTo("Candidate Pro");
        assertThat(eventCaptor.getValue().getAmountVnd()).isEqualTo(15000L);
        assertThat(eventCaptor.getValue().getSubscriptionExpiresAt()).isNotNull();

        // Second call with same TXN_999 (already processed) -> completely skipped
        PaymentWebhookLog processedLog = new PaymentWebhookLog();
        processedLog.setProcessed(true);
        when(webhookLogRepository.findByGatewayAndTransactionId("PAYOS", "TXN_999"))
                .thenReturn(Optional.of(processedLog));

        billingService.handleWebhook(payload);

        // Still only 1 invocation total
        verify(entitlementService, times(1)).activateSubscriptionQuota(userId, proPlan);
        verify(eventPublisher, times(1)).publishPaymentSucceeded(any());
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
        verifyNoInteractions(entitlementService, outboxService, eventPublisher);
    }

    @Test
    @DisplayName("getOrderStatus: active reconciliation confirming PAID publishes PAYMENT_SUCCEEDED once")
    void getOrderStatus_activeReconciliation_publishesNotificationEvent() {
        BillingPlan addonPlan = new BillingPlan();
        addonPlan.setId("ADDON_AI_10");
        addonPlan.setName("AI Pack 10");
        addonPlan.setTargetRole("CANDIDATE");
        addonPlan.setPlanTier("ADDON");
        addonPlan.setPriceVnd(10000);
        addonPlan.setBillingCycle("ONE_TIME");
        addonPlan.setQuotasJson(Map.of("ai_match", 10));

        PaymentOrder order = new PaymentOrder();
        order.setId(2L);
        order.setUserId(userId);
        order.setPlanId("ADDON_AI_10");
        order.setOrderCode(100009L);
        order.setAmountVnd(10000);
        order.setGateway("MOCK_PAYOS");
        order.setStatus("PENDING");

        PaymentGatewayProvider mockGateway = mock(PaymentGatewayProvider.class);
        when(orderRepository.findByOrderCodeForUpdate(100009L)).thenReturn(Optional.of(order));
        when(gatewayFactory.getProvider("MOCK_PAYOS")).thenReturn(mockGateway);
        when(mockGateway.getPaymentStatus(100009L))
                .thenReturn(new PaymentGatewayProvider.PaymentStatusResult(100009L, "PAID", java.time.Instant.now()));
        when(planRepository.findById("ADDON_AI_10")).thenReturn(Optional.of(addonPlan));

        var statusResp = billingService.getOrderStatus(userId, 100009L);

        assertThat(statusResp.getStatus()).isEqualTo("PAID");
        verify(entitlementService, times(1)).addAddonQuota(eq(userId), eq("ai_match"), eq(10), any());
        verify(outboxService, times(1)).recordEvent(
                eq("PaymentOrder"), any(UUID.class), any(PaymentSucceededEvent.class),
                eq(KafkaTopics.NOTIFICATION_EVENTS), eq(userId.toString())
        );
        verify(eventPublisher, times(1)).publishPaymentSucceeded(any(PaymentSucceededEvent.class));
    }
}
