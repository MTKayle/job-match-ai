package com.jobmatch.module.billing.controller;

import com.jobmatch.core.security.UserPrincipal;
import com.jobmatch.module.billing.dto.*;
import com.jobmatch.module.billing.entity.BillingPlan;
import com.jobmatch.module.billing.entity.UserQuotaBalance;
import com.jobmatch.module.billing.entity.UserSubscription;
import com.jobmatch.module.billing.service.BillingService;
import com.jobmatch.module.billing.service.EntitlementService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@Tag(name = "Billing", description = "Subscription plans, PayOS checkout and user quota balances")
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
@Slf4j
public class BillingController {

    private final BillingService billingService;
    private final EntitlementService entitlementService;

    /**
     * GET /api/v1/billing/plans - Danh sách các gói (public)
     */
    @GetMapping("/billing/plans")
    @Operation(summary = "Lấy danh sách gói subscription")
    public ResponseEntity<List<BillingPlanResponse>> getPlans(
            @RequestParam(required = false) String role) {

        List<BillingPlan> plans = (role != null && !role.isBlank())
                ? billingService.getPlansByRole(role)
                : billingService.getAllActivePlans();

        return ResponseEntity.ok(plans.stream()
                .map(BillingPlanResponse::from)
                .toList());
    }

    /**
     * POST /api/v1/payments/checkout - Tạo đơn thanh toán PayOS
     */
    @PostMapping("/payments/checkout")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Tạo checkout link PayOS")
    public ResponseEntity<CheckoutResponse> checkout(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody CheckoutRequest request) {

        CheckoutResponse response = billingService.checkout(
                principal.getId(),
                principal.getRole(),
                request.getPlanId(),
                request.getIdempotencyKey(),
                request.getBuyerName(),
                request.getBuyerEmail()
        );
        return ResponseEntity.ok(response);
    }

    /**
     * GET /api/v1/payments/orders/{orderCode}/status - Polling trạng thái đơn (có active reconciliation)
     */
    @GetMapping("/payments/orders/{orderCode}/status")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Lấy trạng thái đơn hàng")
    public ResponseEntity<OrderStatusResponse> getOrderStatus(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long orderCode) {

        return ResponseEntity.ok(billingService.getOrderStatus(principal.getId(), orderCode));
    }

    /**
     * POST /api/v1/payments/orders/{orderCode}/cancel - Đồng bộ hủy đơn khi user hủy trên PayOS
     */
    @PostMapping("/payments/orders/{orderCode}/cancel")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Hủy đơn thanh toán đang PENDING")
    public ResponseEntity<OrderStatusResponse> cancelOrder(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long orderCode) {

        return ResponseEntity.ok(billingService.cancelOrder(principal.getId(), orderCode));
    }

    /**
     * GET /api/v1/subscriptions/me - Trạng thái subscription & quota của user hiện tại
     */
    @GetMapping("/subscriptions/me")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Subscription và quota của user hiện tại")
    public ResponseEntity<SubscriptionStatusResponse> getMySubscription(
            @AuthenticationPrincipal UserPrincipal principal) {

        String defaultFreePlan = billingService.getDefaultFreePlanForRole(principal.getRole());
        UserSubscription subscription = billingService.getCurrentSubscription(principal.getId()).orElse(null);
        BillingPlan plan = entitlementService.getActivePlan(principal.getId(), defaultFreePlan);
        List<UserQuotaBalance> balances = entitlementService.getOrInitQuotaBalances(principal.getId(), defaultFreePlan);

        return ResponseEntity.ok(SubscriptionStatusResponse.from(subscription, plan, balances));
    }
}
