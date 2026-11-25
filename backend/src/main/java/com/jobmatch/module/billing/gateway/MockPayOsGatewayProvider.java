package com.jobmatch.module.billing.gateway;

import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.Map;

/**
 * Mock PayOS Gateway cho dev/test sandbox.
 * Kích hoạt bằng: payos.mock.enabled=true trong application.yml hoặc env.
 *
 * Hành vi:
 * - createPaymentLink: trả về URL giả để redirect thẳng đến success page
 * - verifyWebhookSignature: luôn pass (bỏ qua verify)
 * - getPaymentStatus: luôn trả PAID
 */
@Component
@ConditionalOnProperty(name = "payos.mock.enabled", havingValue = "true")
@Slf4j
public class MockPayOsGatewayProvider implements PaymentGatewayProvider {

    @Override
    public String getGatewayName() {
        return "PAYOS_MOCK";
    }

    @Override
    public PaymentLinkResult createPaymentLink(CreatePaymentRequest request) {
        log.info("[MOCK-PAYOS] Creating payment link for orderCode={}, amount={}",
                request.orderCode(), request.amountVnd());
        // URL redirect thẳng về billing/result để test luồng thành công
        String mockUrl = "http://localhost:3000/billing/result?orderCode="
                + request.orderCode() + "&status=PAID&mock=true";
        return new PaymentLinkResult(mockUrl, "MOCK_QR_CODE", Instant.now().plusSeconds(1800));
    }

    @Override
    public void verifyWebhookSignature(Map<String, Object> payload, String receivedSignature) {
        log.info("[MOCK-PAYOS] Skipping webhook signature verification (mock mode)");
        // No-op in mock mode
    }

    @Override
    public PaymentStatusResult getPaymentStatus(Long orderCode) {
        log.info("[MOCK-PAYOS] getPaymentStatus orderCode={} -> PAID", orderCode);
        return new PaymentStatusResult(orderCode, "PAID", Instant.now());
    }
}
