package com.jobmatch.module.billing;

import com.jobmatch.module.billing.exception.InvalidWebhookSignatureException;
import com.jobmatch.module.billing.gateway.PayOsGatewayProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PayOsGatewayProviderTest {

    private static final String CHECKSUM_KEY = "test-checksum-key-1234567890abcdef";
    private PayOsGatewayProvider provider;

    @BeforeEach
    void setUp() {
        provider = new PayOsGatewayProvider("test-client-id", "test-api-key", CHECKSUM_KEY);
    }

    @Test
    @DisplayName("verifyWebhookSignature: valid HMAC-SHA256 passes")
    void verifyWebhookSignature_validSignature_passes() throws Exception {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("orderCode", 100001);
        data.put("amount", 15000);
        data.put("description", "JobMatch 100001");
        data.put("code", "00");
        data.put("reference", "FT123456");

        String canonical = "amount=15000&code=00&description=JobMatch 100001&orderCode=100001&reference=FT123456";
        String sig = hmacSha256(CHECKSUM_KEY, canonical);

        Map<String, Object> payload = Map.of("data", data, "signature", sig);

        assertThatCode(() -> provider.verifyWebhookSignature(payload, sig))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("verifyWebhookSignature: tampered amount throws InvalidWebhookSignatureException")
    void verifyWebhookSignature_tamperedPayload_throws() throws Exception {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("orderCode", 100001);
        data.put("amount", 15000);
        data.put("code", "00");

        String validSig = hmacSha256(CHECKSUM_KEY, "amount=15000&code=00&orderCode=100001");

        // Attacker tampers amount to 1000
        Map<String, Object> tamperedData = new LinkedHashMap<>();
        tamperedData.put("orderCode", 100001);
        tamperedData.put("amount", 1000);
        tamperedData.put("code", "00");

        Map<String, Object> payload = Map.of("data", tamperedData, "signature", validSig);

        assertThatThrownBy(() -> provider.verifyWebhookSignature(payload, validSig))
                .isInstanceOf(InvalidWebhookSignatureException.class);
    }

    @Test
    @DisplayName("verifyWebhookSignature: missing signature throws InvalidWebhookSignatureException")
    void verifyWebhookSignature_missingSignature_throws() {
        Map<String, Object> payload = Map.of("data", Map.of("orderCode", 100001));

        assertThatThrownBy(() -> provider.verifyWebhookSignature(payload, ""))
                .isInstanceOf(InvalidWebhookSignatureException.class);
    }

    private String hmacSha256(String key, String data) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] hash = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        StringBuilder hex = new StringBuilder();
        for (byte b : hash) {
            hex.append(String.format("%02x", b));
        }
        return hex.toString();
    }
}
