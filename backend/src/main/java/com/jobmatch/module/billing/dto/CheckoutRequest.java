package com.jobmatch.module.billing.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.*;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CheckoutRequest {

    @NotBlank(message = "planId is required")
    private String planId;

    @NotBlank(message = "idempotencyKey is required")
    private String idempotencyKey;

    private String buyerName;
    private String buyerEmail;
}
