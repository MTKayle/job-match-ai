package com.jobmatch.module.admin;

import com.jobmatch.module.admin.controller.AdminBillingController;
import com.jobmatch.module.admin.dto.AdminAiCostAnalyticsResponse;
import com.jobmatch.module.admin.dto.AdminAiCostAnalyticsResponse.ModelPricingItem;
import com.jobmatch.module.admin.dto.AdminAiCostAnalyticsResponse.TopAiConsumerItem;
import com.jobmatch.module.admin.dto.AdminBillingTransactionDtos.TransactionDetailResponse;
import com.jobmatch.module.admin.dto.AdminBillingTransactionDtos.TransactionPageResponse;
import com.jobmatch.module.admin.dto.AdminBillingTransactionDtos.WebhookLogPageResponse;
import com.jobmatch.module.admin.dto.AdminRevenueAnalyticsResponse;
import com.jobmatch.module.admin.service.AdminBillingService;
import com.jobmatch.module.admin.service.AdminBillingService.UpdateModelPricingRequest;
import com.jobmatch.module.billing.dto.OrderStatusResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class AdminBillingControllerTest {

    @Mock
    private AdminBillingService adminBillingService;

    @InjectMocks
    private AdminBillingController adminBillingController;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(adminBillingController).build();
    }

    @Test
    @DisplayName("GET /api/v1/admin/billing/revenue delegates to AdminBillingService")
    void getRevenueAnalytics() throws Exception {
        when(adminBillingService.getRevenueAnalytics(30)).thenReturn(
                AdminRevenueAnalyticsResponse.builder()
                        .days(30)
                        .totalRevenueVnd(500_000L)
                        .netMarginVnd(450_000L)
                        .dailySeries(List.of())
                        .planBreakdown(List.of())
                        .topSpenders(List.of())
                        .build()
        );

        mockMvc.perform(get("/api/v1/admin/billing/revenue").param("days", "30"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalRevenueVnd").value(500000))
                .andExpect(jsonPath("$.netMarginVnd").value(450000));

        verify(adminBillingService).getRevenueAnalytics(30);
    }

    @Test
    @DisplayName("GET /api/v1/admin/billing/ai-costs and pricing endpoints work")
    void getAiCostsAndPricing() throws Exception {
        when(adminBillingService.getAiCostAnalytics(7)).thenReturn(
                AdminAiCostAnalyticsResponse.builder()
                        .days(7)
                        .totalTokens(12_500L)
                        .totalCostVnd(8_000L)
                        .dailyTrend(List.of())
                        .featureBreakdown(List.of())
                        .modelBreakdown(List.of())
                        .topConsumers(List.of(
                                TopAiConsumerItem.builder()
                                        .fullName("Heavy Free User")
                                        .negativeMargin(true)
                                        .build()
                        ))
                        .recentLogs(List.of())
                        .pricingCatalog(List.of(
                                ModelPricingItem.builder()
                                        .modelId("gemini-3.5-flash-lite")
                                        .isActive(true)
                                        .build()
                        ))
                        .build()
        );
        when(adminBillingService.getModelPricingCatalog()).thenReturn(List.of(
                ModelPricingItem.builder().modelId("gemini-3.5-flash-lite").inputMicroPer1m(300_000L).isActive(true).build()
        ));
        when(adminBillingService.updateModelPricing(eq("gemini-3.5-flash-lite"), any(UpdateModelPricingRequest.class)))
                .thenReturn(ModelPricingItem.builder().modelId("gemini-3.5-flash-lite").inputMicroPer1m(400_000L).isActive(true).build());

        mockMvc.perform(get("/api/v1/admin/billing/ai-costs").param("days", "7"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalTokens").value(12500))
                .andExpect(jsonPath("$.totalCostVnd").value(8000))
                .andExpect(jsonPath("$.topConsumers[0].negativeMargin").value(true))
                .andExpect(jsonPath("$.pricingCatalog[0].isActive").value(true));

        mockMvc.perform(get("/api/v1/admin/billing/pricing"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].modelId").value("gemini-3.5-flash-lite"))
                .andExpect(jsonPath("$[0].isActive").value(true));

        mockMvc.perform(put("/api/v1/admin/billing/pricing/gemini-3.5-flash-lite")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"inputMicroPer1m":400000,"outputMicroPer1m":2500000,"audioInputMicroPer1m":1000000,"audioOutputMicroPer1m":0,"cachedInputMicroPer1m":30000}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.inputMicroPer1m").value(400000));
    }

    @Test
    @DisplayName("Transactions list, detail logs, reconcile, and webhook logs endpoints work")
    void transactionsAndWebhookEndpoints() throws Exception {
        when(adminBillingService.listTransactions("PAID", null, null, 0, 15)).thenReturn(
                TransactionPageResponse.builder().content(List.of()).page(0).size(15).totalElements(0).totalPages(0).build()
        );
        when(adminBillingService.getTransactionDetail(100007L)).thenReturn(
                TransactionDetailResponse.builder().webhookLogs(List.of()).build()
        );
        when(adminBillingService.reconcileTransaction(100007L)).thenReturn(
                OrderStatusResponse.builder().orderCode(100007L).status("PAID").build()
        );
        when(adminBillingService.listWebhookLogs(0, 15)).thenReturn(
                WebhookLogPageResponse.builder().content(List.of()).page(0).size(15).totalElements(0).totalPages(0).build()
        );

        mockMvc.perform(get("/api/v1/admin/billing/transactions").param("status", "PAID"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(0));

        mockMvc.perform(get("/api/v1/admin/billing/transactions/100007/logs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.webhookLogs").isArray());

        mockMvc.perform(post("/api/v1/admin/billing/transactions/100007/reconcile"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PAID"));

        mockMvc.perform(get("/api/v1/admin/billing/webhook-logs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray());
    }
}
