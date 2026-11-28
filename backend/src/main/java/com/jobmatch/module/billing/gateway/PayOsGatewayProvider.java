package com.jobmatch.module.billing.gateway;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.jobmatch.module.billing.exception.InvalidWebhookSignatureException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.*;

/**
 * PayOS Payment Gateway Provider.
 *
 * Security:
 * - HMAC-SHA256 signature verification dùng MessageDigest.isEqual (constant-time)
 * - Không log API key hay checksum key
 * - orderCode phải là BIGINT (số nguyên dương)
 */
@Component
@Slf4j
public class PayOsGatewayProvider implements PaymentGatewayProvider {

    private static final String PAYOS_API_BASE = "https://api-merchant.payos.vn";
    private static final String GATEWAY_NAME = "PAYOS";

    private final String clientId;
    private final String apiKey;
    private final String checksumKey;
    private final RestClient restClient;
    private final ObjectMapper canonicalMapper;

    public PayOsGatewayProvider(
            @Value("${payos.client-id:}") String clientId,
            @Value("${payos.api-key:}") String apiKey,
            @Value("${payos.checksum-key:}") String checksumKey
    ) {
        this.clientId = clientId;
        this.apiKey = apiKey;
        this.checksumKey = checksumKey;

        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5000);
        factory.setReadTimeout(15000);
        this.restClient = RestClient.builder()
                .baseUrl(PAYOS_API_BASE)
                .requestFactory(factory)
                .build();

        this.canonicalMapper = new ObjectMapper();
        this.canonicalMapper.configure(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS, true);
    }

    @Override
    public String getGatewayName() {
        return GATEWAY_NAME;
    }

    @Override
    public PaymentLinkResult createPaymentLink(CreatePaymentRequest request) {
        if (clientId.isBlank() || apiKey.isBlank() || checksumKey.isBlank()) {
            throw new IllegalStateException(
                    "PayOS credentials are not configured (PAYOS_CLIENT_ID / PAYOS_API_KEY / PAYOS_CHECKSUM_KEY)");
        }

        // PayOS yêu cầu description <= 25 ký tự
        String safeDescription = sanitizeDescription(request.description(), request.orderCode());

        // PayOS createPaymentLink signature: sorted alphabetical keys
        // amount, cancelUrl, description, orderCode, returnUrl
        String signatureData = "amount=" + request.amountVnd()
                + "&cancelUrl=" + request.cancelUrl()
                + "&description=" + safeDescription
                + "&orderCode=" + request.orderCode()
                + "&returnUrl=" + request.returnUrl();

        String signature = hmacSHA256(checksumKey, signatureData);

        long expiredAtUnix = Instant.now().plusSeconds(1800).getEpochSecond();

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("orderCode", request.orderCode());
        body.put("amount", request.amountVnd());
        body.put("description", safeDescription);
        body.put("cancelUrl", request.cancelUrl());
        body.put("returnUrl", request.returnUrl());
        body.put("expiredAt", expiredAtUnix);
        body.put("signature", signature);
        if (request.buyerName() != null && !request.buyerName().isBlank()) {
            body.put("buyerName", request.buyerName());
        }
        if (request.buyerEmail() != null && !request.buyerEmail().isBlank()) {
            body.put("buyerEmail", request.buyerEmail());
        }

        @SuppressWarnings("unchecked")
        Map<String, Object> response = restClient.post()
                .uri("/v2/payment-requests")
                .contentType(MediaType.APPLICATION_JSON)
                .header("x-client-id", clientId)
                .header("x-api-key", apiKey)
                .body(body)
                .retrieve()
                .body(Map.class);

        if (response == null || !"00".equals(String.valueOf(response.get("code")))) {
            String desc = response != null ? String.valueOf(response.get("desc")) : "null response";
            throw new RuntimeException("PayOS createPaymentLink failed: " + desc);
        }

        @SuppressWarnings("unchecked")
        Map<String, Object> data = (Map<String, Object>) response.get("data");
        String checkoutUrl = String.valueOf(data.get("checkoutUrl"));
        String qrCode = data.get("qrCode") != null ? String.valueOf(data.get("qrCode")) : null;

        return new PaymentLinkResult(checkoutUrl, qrCode, Instant.ofEpochSecond(expiredAtUnix));
    }

    @Override
    public void verifyWebhookSignature(Map<String, Object> payload, String receivedSignature) {
        if (checksumKey.isBlank()) {
            throw new InvalidWebhookSignatureException("PayOS checksum key is not configured");
        }
        if (receivedSignature == null || receivedSignature.isBlank()) {
            throw new InvalidWebhookSignatureException("Missing webhook signature");
        }

        @SuppressWarnings("unchecked")
        Map<String, Object> data = (Map<String, Object>) payload.get("data");
        if (data == null) {
            throw new InvalidWebhookSignatureException("Missing 'data' field in webhook payload");
        }

        // PayOS webhook signature: sort data keys alphabetically, null -> ""
        List<String> sortedKeys = new ArrayList<>(data.keySet());
        Collections.sort(sortedKeys);

        StringBuilder sb = new StringBuilder();
        for (String key : sortedKeys) {
            if (!sb.isEmpty()) {
                sb.append('&');
            }
            Object rawVal = data.get(key);
            String valStr = serializeWebhookValue(rawVal);
            sb.append(key).append('=').append(valStr);
        }

        String expectedSignature = hmacSHA256(checksumKey, sb.toString());

        if (!MessageDigest.isEqual(
                expectedSignature.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8),
                receivedSignature.trim().toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8))) {
            log.warn("PayOS webhook signature mismatch. orderCode={}", data.get("orderCode"));
            throw new InvalidWebhookSignatureException("Webhook HMAC signature mismatch");
        }
    }

    @Override
    public PaymentStatusResult getPaymentStatus(Long orderCode) {
        if (clientId.isBlank() || apiKey.isBlank()) {
            return new PaymentStatusResult(orderCode, "UNKNOWN", null);
        }

        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> response = restClient.get()
                    .uri("/v2/payment-requests/" + orderCode)
                    .header("x-client-id", clientId)
                    .header("x-api-key", apiKey)
                    .retrieve()
                    .body(Map.class);

            if (response == null || !"00".equals(String.valueOf(response.get("code")))) {
                return new PaymentStatusResult(orderCode, "UNKNOWN", null);
            }

            @SuppressWarnings("unchecked")
            Map<String, Object> data = (Map<String, Object>) response.get("data");
            String status = mapPayOsStatus(data != null ? String.valueOf(data.get("status")) : null);

            return new PaymentStatusResult(orderCode, status, "PAID".equals(status) ? Instant.now() : null);
        } catch (Exception ex) {
            log.warn("Failed to query PayOS order status for orderCode={}: {}", orderCode, ex.getMessage());
            return new PaymentStatusResult(orderCode, "UNKNOWN", null);
        }
    }

    @Override
    public void cancelPaymentLink(Long orderCode, String reason) {
        if (clientId.isBlank() || apiKey.isBlank()) {
            return;
        }
        try {
            Map<String, String> body = Map.of(
                    "cancellationReason",
                    (reason != null && !reason.isBlank()) ? reason : "User cancelled checkout"
            );
            restClient.post()
                    .uri("/v2/payment-requests/" + orderCode + "/cancel")
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("x-client-id", clientId)
                    .header("x-api-key", apiKey)
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();
            log.info("Cancelled PayOS payment link orderCode={}", orderCode);
        } catch (Exception ex) {
            log.debug("PayOS cancelPaymentLink ignored for orderCode={}: {}", orderCode, ex.getMessage());
        }
    }

    private String serializeWebhookValue(Object val) {
        if (val == null) {
            return "";
        }
        if (val instanceof Map<?, ?> || val instanceof Collection<?>) {
            try {
                return canonicalMapper.writeValueAsString(val);
            } catch (Exception e) {
                return String.valueOf(val);
            }
        }
        return String.valueOf(val);
    }

    private String sanitizeDescription(String raw, Long orderCode) {
        String candidate = (raw != null && !raw.isBlank()) ? raw.trim() : ("JM-" + orderCode);
        if (candidate.length() > 25) {
            candidate = candidate.substring(0, 25);
        }
        return candidate;
    }

    private String mapPayOsStatus(String payosStatus) {
        if (payosStatus == null) return "UNKNOWN";
        return switch (payosStatus.toUpperCase(Locale.ROOT)) {
            case "PAID" -> "PAID";
            case "CANCELLED" -> "CANCELLED";
            case "EXPIRED" -> "EXPIRED";
            default -> "PENDING";
        };
    }

    private String hmacSHA256(String key, String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] hash = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            for (byte b : hash) {
                hex.append(String.format("%02x", b));
            }
            return hex.toString();
        } catch (Exception e) {
            throw new RuntimeException("HMAC-SHA256 computation failed", e);
        }
    }
}
