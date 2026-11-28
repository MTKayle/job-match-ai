package com.jobmatch.module.billing.dto;

import lombok.*;

import java.time.Instant;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OrderStatusResponse {
    private Long orderCode;
    private String status;   // PENDING | PAID | CANCELLED | EXPIRED
    private String planId;
    private long amountVnd;
    private Instant paidAt;
}
