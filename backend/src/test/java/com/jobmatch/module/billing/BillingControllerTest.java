package com.jobmatch.module.billing;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.jobmatch.core.exception.GlobalExceptionHandler;
import com.jobmatch.core.security.UserPrincipal;
import com.jobmatch.module.auth.entity.UserRole;
import com.jobmatch.module.billing.controller.BillingController;
import com.jobmatch.module.billing.dto.CheckoutRequest;
import com.jobmatch.module.billing.dto.CheckoutResponse;
import com.jobmatch.module.billing.dto.OrderStatusResponse;
import com.jobmatch.module.billing.entity.BillingPlan;
import com.jobmatch.module.billing.exception.QuotaExceededException;
import com.jobmatch.module.billing.service.BillingService;
import com.jobmatch.module.billing.service.EntitlementService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.MethodParameter;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class BillingControllerTest {

    @Mock private BillingService billingService;
    @Mock private EntitlementService entitlementService;

    @InjectMocks
    private BillingController controller;

    private MockMvc mockMvc;
    private UUID userId;
    private UserPrincipal principal;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        principal = new UserPrincipal(userId, "user@jobmatch.vn", "pw", UserRole.CANDIDATE, true);

        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .setCustomArgumentResolvers(new HandlerMethodArgumentResolver() {
                    @Override
                    public boolean supportsParameter(MethodParameter parameter) {
                        return parameter.hasParameterAnnotation(AuthenticationPrincipal.class);
                    }

                    @Override
                    public Object resolveArgument(MethodParameter parameter,
                                                  ModelAndViewContainer mavContainer,
                                                  NativeWebRequest webRequest,
                                                  WebDataBinderFactory binderFactory) {
                        return principal;
                    }
                })
                .build();
    }

    @Test
    @DisplayName("GET /api/v1/billing/plans returns plans")
    void getPlans_returnsPlans() throws Exception {
        BillingPlan p = new BillingPlan();
        p.setId("CANDIDATE_FREE");
        p.setName("Miễn phí");
        p.setTargetRole("CANDIDATE");
        p.setPlanTier("FREE");
        p.setPriceVnd(0);
        p.setBillingCycle("MONTHLY");
        p.setQuotasJson(Map.of("INTERVIEW_S2S", 5, "DEEP_MATCH", 3));
        p.setQuotaPeriodsJson(Map.of("INTERVIEW_S2S", "MONTHLY", "DEEP_MATCH", "DAILY"));
        p.setFeaturesJson(Map.of("AI_COACHING", true));

        when(billingService.getAllActivePlans()).thenReturn(List.of(p));

        mockMvc.perform(get("/api/v1/billing/plans"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value("CANDIDATE_FREE"))
                .andExpect(jsonPath("$[0].quotas.INTERVIEW_S2S").value(5));
    }

    @Test
    @DisplayName("POST /api/v1/payments/checkout returns checkoutUrl")
    void checkout_returnsCheckoutUrl() throws Exception {
        CheckoutRequest req = CheckoutRequest.builder()
                .planId("CANDIDATE_PRO")
                .idempotencyKey(UUID.randomUUID().toString())
                .build();

        when(billingService.checkout(eq(userId), eq(UserRole.CANDIDATE), eq("CANDIDATE_PRO"), any(), any(), any()))
                .thenReturn(CheckoutResponse.builder()
                        .orderCode(100099L)
                        .checkoutUrl("https://pay.payos.vn/web/xyz")
                        .status("PENDING")
                        .build());

        mockMvc.perform(post("/api/v1/payments/checkout")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.orderCode").value(100099))
                .andExpect(jsonPath("$.checkoutUrl").value("https://pay.payos.vn/web/xyz"));
    }

    @Test
    @DisplayName("POST /api/v1/payments/orders/{orderCode}/cancel returns CANCELLED")
    void cancelOrder_returnsCancelled() throws Exception {
        when(billingService.cancelOrder(userId, 100003L))
                .thenReturn(OrderStatusResponse.builder()
                        .orderCode(100003L)
                        .status("CANCELLED")
                        .planId("RECRUITER_BUSINESS_PRO")
                        .amountVnd(10000)
                        .build());

        mockMvc.perform(post("/api/v1/payments/orders/100003/cancel"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));
    }

    @Test
    @DisplayName("QuotaExceededException maps to HTTP 402 with QUOTA_EXCEEDED & upgradeRequired=true")
    void quotaExceeded_mapsTo402() throws Exception {
        when(billingService.getOrderStatus(userId, 999L))
                .thenThrow(new QuotaExceededException("INTERVIEW_S2S"));

        mockMvc.perform(get("/api/v1/payments/orders/999/status"))
                .andExpect(status().isPaymentRequired())
                .andExpect(jsonPath("$.status").value(402))
                .andExpect(jsonPath("$.errorCode").value("QUOTA_EXCEEDED"))
                .andExpect(jsonPath("$.featureKey").value("INTERVIEW_S2S"))
                .andExpect(jsonPath("$.upgradeRequired").value(true));
    }
}
