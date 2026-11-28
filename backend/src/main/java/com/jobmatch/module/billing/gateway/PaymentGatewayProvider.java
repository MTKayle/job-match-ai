package com.jobmatch.module.billing.gateway;

import java.util.Map;

/**
 * Strategy interface cho Payment Gateway.
 * Hiện có: PayOsGatewayProvider, MockPayOsGatewayProvider.
 * Mở rộng sau: VNPay, Stripe, etc.
 */
public interface PaymentGatewayProvider {

    String getGatewayName();

    /**
     * Tạo payment link (checkout URL + QR code).
     */
    PaymentLinkResult createPaymentLink(CreatePaymentRequest request);

    /**
     * Verify HMAC signature của webhook từ gateway.
     * Throws InvalidWebhookSignatureException nếu chữ ký không hợp lệ.
     */
    void verifyWebhookSignature(Map<String, Object> payload, String receivedSignature);

    /**
     * Lấy trạng thái đơn hàng từ gateway (polling fallback).
     */
    PaymentStatusResult getPaymentStatus(Long orderCode);

    /**
     * Hủy payment link trên gateway khi người dùng bấm hủy thanh toán.
     */
    default void cancelPaymentLink(Long orderCode, String reason) {
        // Optional for mock/other providers
    }

    // ---- Inner DTOs ----

    record CreatePaymentRequest(
        Long orderCode,
        long amountVnd,
        String description,
        String buyerName,
        String buyerEmail,
        String returnUrl,
        String cancelUrl
    ) {}

    record PaymentLinkResult(
        String checkoutUrl,
        String qrCode,
        java.time.Instant expiresAt
    ) {}

    record PaymentStatusResult(
        Long orderCode,
        String status,  // PAID | CANCELLED | EXPIRED | PENDING
        java.time.Instant paidAt
    ) {}
}
