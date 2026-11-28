package com.jobmatch.module.billing;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.jobmatch.module.billing.controller.PayOsWebhookController;
import com.jobmatch.module.billing.exception.InvalidWebhookSignatureException;
import com.jobmatch.module.billing.gateway.PaymentGatewayFactory;
import com.jobmatch.module.billing.gateway.PaymentGatewayProvider;
import com.jobmatch.module.billing.service.BillingService;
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

import java.util.Map;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class PayOsWebhookControllerTest {

    @Mock private BillingService billingService;
    @Mock private PaymentGatewayFactory gatewayFactory;
    @Mock private PaymentGatewayProvider gatewayProvider;

    @InjectMocks
    private PayOsWebhookController controller;

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(controller).build();
        when(gatewayFactory.getDefaultProvider()).thenReturn(gatewayProvider);
    }

    @Test
    @DisplayName("POST /api/v1/payments/webhook/payos: valid signature returns 200")
    void webhook_validSignature_returns200() throws Exception {
        Map<String, Object> payload = Map.of(
                "data", Map.of("orderCode", 100001, "amount", 15000, "code", "00"),
                "signature", "valid-sig"
        );

        mockMvc.perform(post("/api/v1/payments/webhook/payos")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payload)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value("true"));

        verify(gatewayProvider).verifyWebhookSignature(any(), eq("valid-sig"));
        verify(billingService).handleWebhook(any());
    }

    @Test
    @DisplayName("POST /api/v1/payments/webhook/payos: tampered signature returns 400 and skips handleWebhook")
    void webhook_invalidSignature_returns400() throws Exception {
        doThrow(new InvalidWebhookSignatureException("Webhook HMAC signature mismatch"))
                .when(gatewayProvider).verifyWebhookSignature(any(), any());

        Map<String, Object> payload = Map.of(
                "data", Map.of("orderCode", 100001, "amount", 1000, "code", "00"),
                "signature", "tampered-sig"
        );

        mockMvc.perform(post("/api/v1/payments/webhook/payos")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payload)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("invalid_signature"));

        verifyNoInteractions(billingService);
    }
}
