package com.jobmatch.module.admin;

import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.admin.dto.AdminAiCostAnalyticsResponse;
import com.jobmatch.module.admin.dto.AdminBillingTransactionDtos.TransactionDetailResponse;
import com.jobmatch.module.admin.dto.AdminBillingTransactionDtos.TransactionPageResponse;
import com.jobmatch.module.admin.dto.AdminBillingTransactionDtos.TransactionSummary;
import com.jobmatch.module.admin.dto.AdminRevenueAnalyticsResponse;
import com.jobmatch.module.admin.repository.AdminBillingQueryRepository;
import com.jobmatch.module.admin.repository.AdminBillingQueryRepository.*;
import com.jobmatch.module.admin.service.AdminBillingService;
import com.jobmatch.module.admin.service.AdminBillingService.UpdateModelPricingRequest;
import com.jobmatch.module.billing.dto.OrderStatusResponse;
import com.jobmatch.module.billing.entity.AiModelPricing;
import com.jobmatch.module.billing.entity.PaymentOrder;
import com.jobmatch.module.billing.entity.PaymentWebhookLog;
import com.jobmatch.module.billing.repository.AiModelPricingRepository;
import com.jobmatch.module.billing.repository.PaymentOrderRepository;
import com.jobmatch.module.billing.repository.PaymentWebhookLogRepository;
import com.jobmatch.module.billing.service.AiUsageService;
import com.jobmatch.module.billing.service.BillingService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AdminBillingServiceTest {

    @Mock
    private AdminBillingQueryRepository queryRepository;
    @Mock
    private PaymentOrderRepository orderRepository;
    @Mock
    private PaymentWebhookLogRepository webhookLogRepository;
    @Mock
    private AiModelPricingRepository pricingRepository;
    @Mock
    private AiUsageService aiUsageService;
    @Mock
    private BillingService billingService;

    @InjectMocks
    private AdminBillingService adminBillingService;

    @Test
    @DisplayName("getRevenueAnalytics delegates SQL to AdminBillingQueryRepository and computes KPIs")
    void getRevenueAnalyticsComputesMetrics() {
        when(aiUsageService.getUsdToVndRate()).thenReturn(25_400L);
        when(aiUsageService.usdMicroToVnd(anyLong())).thenAnswer(inv -> {
            long micro = inv.getArgument(0);
            return Math.round((micro / 1_000_000.0) * 25_400L);
        });

        when(queryRepository.fetchOrderAggregate(any(Timestamp.class)))
                .thenReturn(new OrderAggregateRow(300_000L, 3L, 1L, 1L, 5L, 2L));
        when(queryRepository.fetchTotalAiCostMicro(any(Timestamp.class))).thenReturn(1_000_000L);
        when(queryRepository.fetchActiveSubscriptionAggregate())
                .thenReturn(new SubscriptionAggregateRow(2L, 198_000L));
        when(queryRepository.fetchDailyRevenueAndAiCost(any(Timestamp.class))).thenReturn(Map.of());
        when(queryRepository.fetchPlanBreakdown(any(Timestamp.class), eq(300_000L))).thenReturn(List.of());
        when(queryRepository.fetchTopSpenders(any(Timestamp.class))).thenReturn(List.of());

        AdminRevenueAnalyticsResponse resp = adminBillingService.getRevenueAnalytics(30);

        assertThat(resp.getTotalRevenueVnd()).isEqualTo(300_000L);
        assertThat(resp.getTotalAiCostVnd()).isEqualTo(25_400L);
        assertThat(resp.getNetMarginVnd()).isEqualTo(274_600L);
        assertThat(resp.getConversionRatePct()).isEqualTo(60.0);
        assertThat(resp.getArpuVnd()).isEqualTo(150_000L);
        assertThat(resp.getDailySeries()).hasSize(30);
    }

    @Test
    @DisplayName("getAiCostAnalytics aggregates modality tokens, pricing catalog, and flags negative margin")
    void getAiCostAnalyticsFlagsNegativeMargin() {
        when(aiUsageService.getUsdToVndRate()).thenReturn(25_400L);
        when(aiUsageService.usdMicroToVnd(anyLong())).thenAnswer(inv -> {
            long micro = inv.getArgument(0);
            return Math.round((micro / 1_000_000.0) * 25_400L);
        });

        when(queryRepository.fetchAiCostAggregate(any(Timestamp.class)))
                .thenReturn(new AiCostAggregateRow(10L, 20_000L, 5_000L, 2_000L, 1_500L, 4_000L, 2_500L, 540L, 500_000L));
        when(queryRepository.fetchDailyAiTrend(any(Timestamp.class))).thenReturn(Map.of());
        when(queryRepository.fetchFeatureBreakdown(any(Timestamp.class), eq(500_000L))).thenReturn(List.of());
        when(queryRepository.fetchModelBreakdown(any(Timestamp.class), eq(500_000L))).thenReturn(List.of());
        when(queryRepository.fetchTopConsumers(any(Timestamp.class))).thenReturn(List.of(
                AdminAiCostAnalyticsResponse.TopAiConsumerItem.builder()
                        .userId(UUID.randomUUID())
                        .fullName("Heavy Free User")
                        .email("free@jobmatch.vn")
                        .aiCostVnd(45_000L)
                        .paidVnd(0L)
                        .netMarginVnd(-45_000L)
                        .negativeMargin(true)
                        .build()
        ));
        when(queryRepository.fetchRecentAiLogs(any(Timestamp.class))).thenReturn(List.of());
        when(pricingRepository.findAllByOrderByModelIdAsc()).thenReturn(List.of());

        AdminAiCostAnalyticsResponse resp = adminBillingService.getAiCostAnalytics(7);

        assertThat(resp.getTotalTokens()).isEqualTo(26_500L); // in + out + thoughts
        assertThat(resp.getTotalCachedTokens()).isEqualTo(2_000L);
        assertThat(resp.getTotalThoughtsTokens()).isEqualTo(1_500L);
        assertThat(resp.getTotalAudioInputTokens()).isEqualTo(4_000L);
        assertThat(resp.getTotalAudioOutputTokens()).isEqualTo(2_500L);
        assertThat(resp.getTotalCostVnd()).isEqualTo(12_700L);
        assertThat(resp.getNegativeMarginUsersCount()).isEqualTo(1L);
        assertThat(resp.getDailyTrend()).hasSize(7);
    }

    @Test
    @DisplayName("updateModelPricing persists updated rates and rejects unknown modelId")
    void updateModelPricingWorks() {
        AiModelPricing row = new AiModelPricing();
        row.setModelId("gemini-3.5-flash-lite");
        row.setDisplayName("Gemini 3.5 Flash-Lite");

        when(pricingRepository.findById("gemini-3.5-flash-lite")).thenReturn(Optional.of(row));
        when(pricingRepository.save(any(AiModelPricing.class))).thenAnswer(inv -> inv.getArgument(0));

        var updated = adminBillingService.updateModelPricing(
                "gemini-3.5-flash-lite",
                new UpdateModelPricingRequest(350_000L, 2_600_000L, 1_000_000L, 0L, 35_000L, "Updated rate")
        );
        assertThat(updated.getInputMicroPer1m()).isEqualTo(350_000L);
        assertThat(updated.getNotes()).isEqualTo("Updated rate");

        when(pricingRepository.findById("unknown")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> adminBillingService.updateModelPricing(
                "unknown", new UpdateModelPricingRequest(1, 1, 0, 0, 0, null)))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    @DisplayName("getTransactionDetail & listTransactions return expected data")
    void transactionsAndDetailWork() {
        UUID userId = UUID.randomUUID();
        PaymentOrder order = new PaymentOrder();
        order.setId(5L);
        order.setOrderCode(100007L);
        order.setUserId(userId);
        order.setPlanId("PRO_CANDIDATE");
        order.setAmountVnd(15_000L);
        order.setStatus("PAID");
        order.setGateway("PAYOS");
        order.setIdempotencyKey("idem-100007");
        order.setPaidAt(Instant.now());

        PaymentWebhookLog logRow = new PaymentWebhookLog();
        logRow.setId(18L);
        logRow.setOrderCode(100007L);
        logRow.setTransactionId("NGROK_REF_100007");
        logRow.setStatus("PAID");
        logRow.setProcessed(true);
        logRow.setRawPayload(Map.of("code", "00"));

        when(orderRepository.findByOrderCode(100007L)).thenReturn(Optional.of(order));
        when(webhookLogRepository.findByOrderCodeOrderByReceivedAtDesc(100007L)).thenReturn(List.of(logRow));
        when(queryRepository.fetchOrderUserAndPlan(100007L)).thenReturn(Map.of(
                "full_name", "Minh Tan",
                "email", "tan@jobmatch.vn",
                "user_role", "CANDIDATE",
                "plan_name", "Candidate Pro"
        ));

        TransactionDetailResponse detail = adminBillingService.getTransactionDetail(100007L);
        assertThat(detail.getOrder().getOrderCode()).isEqualTo(100007L);
        assertThat(detail.getWebhookLogs()).hasSize(1);

        OrderStatusResponse reconciled = OrderStatusResponse.builder().orderCode(100007L).status("PAID").build();
        when(billingService.reconcileOrderAsAdmin(100007L)).thenReturn(reconciled);
        assertThat(adminBillingService.reconcileTransaction(100007L).getStatus()).isEqualTo("PAID");

        when(queryRepository.fetchTransactionSummary()).thenReturn(TransactionSummary.builder().paidCount(2L).build());
        when(queryRepository.countFilteredTransactions("PAID", "", "%tan%")).thenReturn(2L);
        when(queryRepository.fetchFilteredTransactions("PAID", "", "%tan%", 15, 0)).thenReturn(List.of());

        TransactionPageResponse page = adminBillingService.listTransactions("PAID", "ALL", "tan", 0, 15);
        assertThat(page.getSummary().getPaidCount()).isEqualTo(2L);
        assertThat(page.getTotalElements()).isEqualTo(2L);
    }
}
