package com.jobmatch.module.billing.gateway;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Factory để lấy đúng PaymentGatewayProvider theo gateway name.
 * Khi payos.mock.enabled=true, ưu tiên MockPayOsGatewayProvider.
 */
@Component
@RequiredArgsConstructor
public class PaymentGatewayFactory {

    private final List<PaymentGatewayProvider> providers;

    public PaymentGatewayProvider getProvider(String gatewayName) {
        return providers.stream()
                .filter(p -> p.getGatewayName().equalsIgnoreCase(gatewayName))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException(
                        "No payment gateway provider found for: " + gatewayName));
    }

    /**
     * Lấy provider mặc định: ưu tiên PAYOS_MOCK nếu được bật, ngược lại dùng PAYOS.
     */
    public PaymentGatewayProvider getDefaultProvider() {
        return providers.stream()
                .filter(p -> "PAYOS_MOCK".equalsIgnoreCase(p.getGatewayName()))
                .findFirst()
                .orElseGet(() -> getProvider("PAYOS"));
    }
}
