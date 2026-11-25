package com.jobmatch.module.billing.dto;

import lombok.*;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CheckoutResponse {
    private Long orderCode;
    private String checkoutUrl;
    private String qrCode;
    private String status;
}
