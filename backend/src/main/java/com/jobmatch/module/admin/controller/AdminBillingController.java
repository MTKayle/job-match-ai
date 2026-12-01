package com.jobmatch.module.admin.controller;

import com.jobmatch.module.admin.dto.AdminAiCostAnalyticsResponse;
import com.jobmatch.module.admin.dto.AdminAiCostAnalyticsResponse.ModelPricingItem;
import com.jobmatch.module.admin.dto.AdminBillingTransactionDtos.*;
import com.jobmatch.module.admin.dto.AdminRevenueAnalyticsResponse;
import com.jobmatch.module.admin.service.AdminBillingService;
import com.jobmatch.module.admin.service.AdminBillingService.UpdateModelPricingRequest;
import com.jobmatch.module.billing.dto.OrderStatusResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@Tag(name = "Admin Billing & AI Cost Analytics", description = "Revenue analytics, AI token/cost tracking, pricing config, and PayOS transaction logs")
@RestController
@RequestMapping("/api/v1/admin/billing")
@RequiredArgsConstructor
@SecurityRequirement(name = "BearerAuth")
@PreAuthorize("hasRole('ADMIN')")
public class AdminBillingController {

    private final AdminBillingService adminBillingService;

    @Operation(summary = "Get revenue, margin, plan breakdown, and top spenders analytics")
    @GetMapping("/revenue")
    public ResponseEntity<AdminRevenueAnalyticsResponse> getRevenueAnalytics(
            @RequestParam(defaultValue = "30") int days
    ) {
        return ResponseEntity.ok(adminBillingService.getRevenueAnalytics(days));
    }

    @Operation(summary = "Get AI token, duration, modality cost USD/VND, and negative-margin user analytics")
    @GetMapping("/ai-costs")
    public ResponseEntity<AdminAiCostAnalyticsResponse> getAiCostAnalytics(
            @RequestParam(defaultValue = "30") int days
    ) {
        return ResponseEntity.ok(adminBillingService.getAiCostAnalytics(days));
    }

    @Operation(summary = "List configurable AI model pricing schedules")
    @GetMapping("/pricing")
    public ResponseEntity<List<ModelPricingItem>> getPricingCatalog() {
        return ResponseEntity.ok(adminBillingService.getModelPricingCatalog());
    }

    @Operation(summary = "Update pricing schedule for a specific Gemini model SKU")
    @PutMapping("/pricing/{modelId}")
    public ResponseEntity<ModelPricingItem> updateModelPricing(
            @PathVariable String modelId,
            @RequestBody UpdateModelPricingRequest request
    ) {
        return ResponseEntity.ok(adminBillingService.updateModelPricing(modelId, request));
    }

    @Operation(summary = "List all user payment orders with search, status/plan filters, and summary counts")
    @GetMapping("/transactions")
    public ResponseEntity<TransactionPageResponse> listTransactions(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String planId,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size
    ) {
        return ResponseEntity.ok(adminBillingService.listTransactions(status, planId, search, page, size));
    }

    @Operation(summary = "Get full transaction details and PayOS webhook audit logs for an order")
    @GetMapping("/transactions/{orderCode}/logs")
    public ResponseEntity<TransactionDetailResponse> getTransactionDetail(@PathVariable Long orderCode) {
        return ResponseEntity.ok(adminBillingService.getTransactionDetail(orderCode));
    }

    @Operation(summary = "Manually reconcile a PENDING PayOS transaction against PayOS gateway")
    @PostMapping("/transactions/{orderCode}/reconcile")
    public ResponseEntity<OrderStatusResponse> reconcileTransaction(@PathVariable Long orderCode) {
        return ResponseEntity.ok(adminBillingService.reconcileTransaction(orderCode));
    }

    @Operation(summary = "List global PayOS webhook audit logs ordered by receivedAt desc")
    @GetMapping("/webhook-logs")
    public ResponseEntity<WebhookLogPageResponse> listWebhookLogs(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size
    ) {
        return ResponseEntity.ok(adminBillingService.listWebhookLogs(page, size));
    }
}
