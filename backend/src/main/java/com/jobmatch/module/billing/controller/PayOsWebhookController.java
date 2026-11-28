package com.jobmatch.module.billing.controller;

import com.jobmatch.module.billing.exception.InvalidWebhookSignatureException;
import com.jobmatch.module.billing.gateway.PaymentGatewayFactory;
import com.jobmatch.module.billing.gateway.PaymentGatewayProvider;
import com.jobmatch.module.billing.service.BillingService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * PayOS Webhook Controller.
 *
 * Security:
 * - Endpoint được permitAll trong SecurityConfig (PayOS không gửi JWT)
 * - Verify HMAC-SHA256 signature bằng constant-time comparison
 * - Trả 400 nếu signature sai (chống giả mạo, tránh retry)
 * - Trả 200 nếu thành công hoặc duplicate (idempotency)
 */
@Tag(name = "PayOS Webhook", description = "Webhook receiver for PayOS payment notifications")
@RestController
@RequestMapping("/api/v1/payments/webhook")
@RequiredArgsConstructor
@Slf4j
public class PayOsWebhookController {

    private final BillingService billingService;
    private final PaymentGatewayFactory gatewayFactory;

    @Operation(summary = "Receive PayOS webhook notification")
    @PostMapping("/payos")
    public ResponseEntity<Map<String, String>> handlePayOsWebhook(
            @RequestBody Map<String, Object> payload,
            @RequestHeader(value = "x-payos-signature", required = false) String headerSignature) {

        Object dataObj = payload.get("data");
        Object orderCode = (dataObj instanceof Map<?, ?> m) ? m.get("orderCode") : "unknown";
        log.info("Received PayOS webhook. orderCode={}", orderCode);

        // PayOS v2 gửi signature trong JSON body ("signature"), fallback sang header nếu có
        String signature = payload.get("signature") != null
                ? String.valueOf(payload.get("signature"))
                : (headerSignature != null ? headerSignature : "");

        try {
            PaymentGatewayProvider gateway = gatewayFactory.getDefaultProvider();
            gateway.verifyWebhookSignature(payload, signature);

            billingService.handleWebhook(payload);
            return ResponseEntity.ok(Map.of("success", "true"));

        } catch (InvalidWebhookSignatureException e) {
            log.warn("Invalid PayOS webhook signature: {}", e.getMessage());
            return ResponseEntity.badRequest().body(Map.of("error", "invalid_signature"));
        } catch (Exception e) {
            log.error("Error processing PayOS webhook: {}", e.getMessage(), e);
            return ResponseEntity.internalServerError().body(Map.of("error", "processing_failed"));
        }
    }
}
