package com.jobmatch.module.billing.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.jobmatch.core.event.EventPublisher;
import com.jobmatch.core.event.KafkaTopics;
import com.jobmatch.core.event.PaymentSucceededEvent;
import com.jobmatch.core.exception.ForbiddenException;
import com.jobmatch.module.auth.entity.UserRole;
import com.jobmatch.module.billing.dto.*;
import com.jobmatch.module.billing.entity.*;
import com.jobmatch.module.billing.gateway.*;
import com.jobmatch.module.billing.repository.*;
import com.jobmatch.module.notification.service.OutboxService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;

/**
 * BillingService: Quản lý checkout, webhook processing, active reconciliation & subscription lifecycle.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class BillingService {

    @Value("${billing.default-candidate-free-plan:CANDIDATE_FREE}")
    private String defaultCandidateFreePlan;

    @Value("${billing.default-recruiter-free-plan:RECRUITER_STARTER}")
    private String defaultRecruiterFreePlan;

    @Value("${payos.return-url:http://localhost:3000/billing/result}")
    private String returnUrl;

    @Value("${payos.cancel-url:http://localhost:3000/billing/cancel}")
    private String cancelUrl;

    private final PaymentGatewayFactory gatewayFactory;
    private final BillingPlanRepository planRepository;
    private final PaymentOrderRepository orderRepository;
    private final PaymentWebhookLogRepository webhookLogRepository;
    private final UserSubscriptionRepository subscriptionRepository;
    private final EntitlementService entitlementService;
    private final OutboxService outboxService;
    private final EventPublisher eventPublisher;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @PersistenceContext
    private EntityManager em;

    public String getDefaultFreePlanForRole(UserRole role) {
        return role == UserRole.RECRUITER ? defaultRecruiterFreePlan : defaultCandidateFreePlan;
    }

    public List<BillingPlan> getAllActivePlans() {
        return planRepository.findByIsActiveTrueOrderByDisplayOrderAsc();
    }

    public List<BillingPlan> getPlansByRole(String role) {
        return planRepository.findByTargetRoleAndIsActiveTrueOrderByDisplayOrderAsc(role.toUpperCase(Locale.ROOT));
    }

    @Transactional(readOnly = true)
    public Optional<UserSubscription> getCurrentSubscription(UUID userId) {
        return subscriptionRepository.findActiveByUserId(userId)
                .filter(s -> !s.isExpired());
    }

    /**
     * Checkout: tạo payment order và trả về PayOS checkoutUrl.
     * Idempotent theo idempotencyKey.
     */
    @Transactional
    public CheckoutResponse checkout(UUID userId, UserRole userRole, String planId, String idempotencyKey,
                                     String buyerName, String buyerEmail) {
        // 1. Idempotency check
        Optional<PaymentOrder> existing = orderRepository.findByIdempotencyKey(idempotencyKey);
        if (existing.isPresent()) {
            PaymentOrder existingOrder = existing.get();
            if (!existingOrder.getUserId().equals(userId)) {
                throw new ForbiddenException("Idempotency key belongs to another user");
            }
            log.info("Duplicate checkout request, returning existing order. orderCode={}", existingOrder.getOrderCode());
            return CheckoutResponse.builder()
                    .orderCode(existingOrder.getOrderCode())
                    .checkoutUrl(existingOrder.getCheckoutUrl())
                    .qrCode(existingOrder.getQrCode())
                    .status(existingOrder.getStatus())
                    .build();
        }

        // 2. Validate plan & target role
        BillingPlan plan = planRepository.findById(planId)
                .filter(BillingPlan::isActive)
                .orElseThrow(() -> new IllegalArgumentException("Plan not found or inactive: " + planId));

        if (userRole != UserRole.ADMIN && !plan.getTargetRole().equalsIgnoreCase(userRole.name())) {
            throw new ForbiddenException("Plan " + planId + " is not available for role " + userRole);
        }

        if (plan.getPriceVnd() <= 0) {
            throw new IllegalArgumentException("Cannot checkout a free plan");
        }

        // 3. Lấy orderCode từ PostgreSQL sequence
        Long orderCode = getNextOrderCode();

        // 4. Tạo PaymentOrder pending
        PaymentOrder order = new PaymentOrder();
        order.setUserId(userId);
        order.setPlanId(planId);
        order.setOrderCode(orderCode);
        order.setIdempotencyKey(idempotencyKey);
        order.setAmountVnd(plan.getPriceVnd());
        order.setStatus("PENDING");
        order.setExpiresAt(Instant.now().plusSeconds(1800));

        // 5. Gọi gateway tạo link (gắn orderCode vào returnUrl/cancelUrl)
        PaymentGatewayProvider gateway = gatewayFactory.getDefaultProvider();
        order.setGateway(gateway.getGatewayName());

        String orderReturnUrl = appendQueryParam(returnUrl, "orderCode", String.valueOf(orderCode));
        String orderCancelUrl = appendQueryParam(cancelUrl, "orderCode", String.valueOf(orderCode));
        String description = "JobMatch " + orderCode;

        PaymentGatewayProvider.PaymentLinkResult linkResult = gateway.createPaymentLink(
                new PaymentGatewayProvider.CreatePaymentRequest(
                        orderCode, plan.getPriceVnd(), description,
                        buyerName, buyerEmail, orderReturnUrl, orderCancelUrl
                )
        );

        order.setCheckoutUrl(linkResult.checkoutUrl());
        order.setQrCode(linkResult.qrCode());
        order.setExpiresAt(linkResult.expiresAt());
        orderRepository.save(order);

        log.info("Payment order created: userId={}, planId={}, orderCode={}, gateway={}",
                userId, planId, orderCode, gateway.getGatewayName());

        return CheckoutResponse.builder()
                .orderCode(orderCode)
                .checkoutUrl(linkResult.checkoutUrl())
                .qrCode(linkResult.qrCode())
                .status("PENDING")
                .build();
    }

    /**
     * Lấy trạng thái đơn hàng (kiểm tra quyền sở hữu + active reconciliation khi PENDING).
     */
    @Transactional
    public OrderStatusResponse getOrderStatus(UUID userId, Long orderCode) {
        PaymentOrder order = orderRepository.findByOrderCodeForUpdate(orderCode)
                .orElseThrow(() -> new IllegalArgumentException("Order not found: " + orderCode));

        if (!order.getUserId().equals(userId)) {
            throw new ForbiddenException("You don't have permission to view this order");
        }

        // Active Reconciliation: nếu order đang PENDING (webhook chưa về tới localhost), chủ động hỏi PayOS
        if ("PENDING".equals(order.getStatus())) {
            PaymentGatewayProvider gateway = gatewayFactory.getProvider(order.getGateway());
            PaymentGatewayProvider.PaymentStatusResult remoteStatus = gateway.getPaymentStatus(orderCode);
            if ("PAID".equals(remoteStatus.status())) {
                log.info("Active reconciliation confirmed PAID for orderCode={}", orderCode);
                handlePaymentSuccess(order, Map.of("source", "active_reconciliation"));
            } else if ("CANCELLED".equals(remoteStatus.status()) || "EXPIRED".equals(remoteStatus.status())) {
                order.setStatus(remoteStatus.status());
                orderRepository.save(order);
            }
        }

        return OrderStatusResponse.builder()
                .orderCode(order.getOrderCode())
                .status(order.getStatus())
                .planId(order.getPlanId())
                .amountVnd(order.getAmountVnd())
                .paidAt(order.getPaidAt())
                .build();
    }

    /**
     * Admin chủ động đối soát lại trạng thái đơn hàng với PayOS (bỏ qua check ownerId).
     */
    @Transactional
    public OrderStatusResponse reconcileOrderAsAdmin(Long orderCode) {
        PaymentOrder order = orderRepository.findByOrderCodeForUpdate(orderCode)
                .orElseThrow(() -> new IllegalArgumentException("Order not found: " + orderCode));

        if ("PENDING".equals(order.getStatus())) {
            PaymentGatewayProvider gateway = gatewayFactory.getProvider(order.getGateway());
            PaymentGatewayProvider.PaymentStatusResult remoteStatus = gateway.getPaymentStatus(orderCode);
            if ("PAID".equals(remoteStatus.status())) {
                log.info("Admin reconciliation confirmed PAID for orderCode={}", orderCode);
                handlePaymentSuccess(order, Map.of("source", "admin_reconciliation"));
            } else if ("CANCELLED".equals(remoteStatus.status()) || "EXPIRED".equals(remoteStatus.status())) {
                order.setStatus(remoteStatus.status());
                order.setGatewayResponse(Map.of("source", "admin_reconciliation", "remoteStatus", remoteStatus.status()));
                orderRepository.save(order);
            }
        }

        return OrderStatusResponse.builder()
                .orderCode(order.getOrderCode())
                .status(order.getStatus())
                .planId(order.getPlanId())
                .amountVnd(order.getAmountVnd())
                .paidAt(order.getPaidAt())
                .build();
    }

    /**
     * Đồng bộ trạng thái hủy khi user bấm "Hủy" trên PayOS và quay về /billing/cancel.
     */
    @Transactional
    public OrderStatusResponse cancelOrder(UUID userId, Long orderCode) {
        PaymentOrder order = orderRepository.findByOrderCodeForUpdate(orderCode)
                .orElseThrow(() -> new IllegalArgumentException("Order not found: " + orderCode));

        if (!order.getUserId().equals(userId)) {
            throw new ForbiddenException("You don't have permission to cancel this order");
        }

        if ("PENDING".equals(order.getStatus())) {
            PaymentGatewayProvider gateway = gatewayFactory.getProvider(order.getGateway());
            PaymentGatewayProvider.PaymentStatusResult remote = gateway.getPaymentStatus(orderCode);
            if ("PAID".equals(remote.status())) {
                log.info("Order {} was actually PAID on gateway before cancel; activating instead", orderCode);
                handlePaymentSuccess(order, Map.of("source", "cancel_reconciliation"));
            } else {
                gateway.cancelPaymentLink(orderCode, "User cancelled checkout");
                order.setStatus("CANCELLED");
                order.setGatewayResponse(Map.of("source", "user_cancel_redirect"));
                orderRepository.save(order);
                log.info("Order {} marked CANCELLED by user redirect", orderCode);
            }
        }

        return OrderStatusResponse.builder()
                .orderCode(order.getOrderCode())
                .status(order.getStatus())
                .planId(order.getPlanId())
                .amountVnd(order.getAmountVnd())
                .paidAt(order.getPaidAt())
                .build();
    }

    /**
     * Quét định kỳ các đơn PENDING đã quá hạn expiresAt để đối soát lại lần cuối với PayOS (PAID hoặc EXPIRED).
     */
    @Scheduled(fixedDelay = 300000)
    @Transactional
    public void reconcileExpiredOrders() {
        List<PaymentOrder> expiredCandidates = orderRepository.findByStatusAndExpiresAtBefore("PENDING", Instant.now());
        if (expiredCandidates.isEmpty()) return;

        for (PaymentOrder candidate : expiredCandidates) {
            try {
                PaymentOrder locked = orderRepository.findByOrderCodeForUpdate(candidate.getOrderCode()).orElse(null);
                if (locked == null || !"PENDING".equals(locked.getStatus())) continue;

                PaymentGatewayProvider gateway = gatewayFactory.getProvider(locked.getGateway());
                PaymentGatewayProvider.PaymentStatusResult remote = gateway.getPaymentStatus(locked.getOrderCode());
                if ("PAID".equals(remote.status())) {
                    handlePaymentSuccess(locked, Map.of("source", "scheduled_reconciliation"));
                } else if ("CANCELLED".equals(remote.status())) {
                    locked.setStatus("CANCELLED");
                    orderRepository.save(locked);
                } else {
                    locked.setStatus("EXPIRED");
                    orderRepository.save(locked);
                }
            } catch (Exception ex) {
                log.warn("Failed scheduled reconciliation for orderCode={}: {}", candidate.getOrderCode(), ex.getMessage());
            }
        }
    }

    /**
     * Xử lý webhook từ PayOS (Idempotent + Pessimistic Lock + Amount Check).
     */
    @Transactional
    public void handleWebhook(Map<String, Object> payload) {
        @SuppressWarnings("unchecked")
        Map<String, Object> data = (Map<String, Object>) payload.get("data");
        if (data == null) {
            log.warn("Webhook payload missing 'data' field");
            return;
        }

        Object orderCodeObj = data.get("orderCode");
        if (orderCodeObj == null) {
            log.warn("Webhook payload missing 'orderCode'");
            return;
        }

        Long orderCode = Long.parseLong(String.valueOf(orderCodeObj));
        String transactionId = data.get("reference") != null && !String.valueOf(data.get("reference")).isBlank()
                ? String.valueOf(data.get("reference"))
                : (data.get("paymentLinkId") != null ? String.valueOf(data.get("paymentLinkId")) : "order-" + orderCode);

        // PayOS v2 webhook puts code="00" on data for paid transactions
        String dataCode = data.get("code") != null ? String.valueOf(data.get("code")) : "";
        boolean isSuccess = "00".equals(dataCode)
                || Boolean.TRUE.equals(payload.get("success"))
                || "PAID".equalsIgnoreCase(String.valueOf(data.get("status")));
        String normalizedStatus = isSuccess ? "PAID" : "FAILED";

        // 1. Atomic insert-if-absent + PESSIMISTIC_WRITE lock on webhook log (prevents concurrent race 500)
        String rawPayloadJson;
        try {
            rawPayloadJson = objectMapper.writeValueAsString(payload);
        } catch (Exception e) {
            rawPayloadJson = "{}";
        }
        webhookLogRepository.insertIfAbsent("PAYOS", transactionId, orderCode, normalizedStatus, rawPayloadJson);

        PaymentWebhookLog webhookLog = webhookLogRepository
                .findByGatewayAndTransactionIdForUpdate("PAYOS", transactionId)
                .orElseGet(() -> webhookLogRepository.findByGatewayAndTransactionId("PAYOS", transactionId)
                        .orElseGet(() -> {
                            PaymentWebhookLog fallback = new PaymentWebhookLog();
                            fallback.setGateway("PAYOS");
                            fallback.setTransactionId(transactionId);
                            fallback.setOrderCode(orderCode);
                            fallback.setStatus(normalizedStatus);
                            fallback.setRawPayload(payload);
                            return webhookLogRepository.save(fallback);
                        }));

        if (webhookLog.isProcessed()) {
            log.info("Webhook already processed: transactionId={}", transactionId);
            return;
        }

        try {
            // 2. Lấy order với PESSIMISTIC_WRITE lock
            PaymentOrder order = orderRepository.findByOrderCodeForUpdate(orderCode).orElse(null);
            if (order == null) {
                // PayOS dashboard sends test webhook with orderCode=123 when verifying webhook URL
                log.info("Webhook received for unknown orderCode={} (possibly PayOS verification ping)", orderCode);
                markWebhookProcessed(webhookLog, null);
                return;
            }

            if (!"PENDING".equals(order.getStatus())) {
                log.info("Order already finalized: orderCode={}, status={}", orderCode, order.getStatus());
                markWebhookProcessed(webhookLog, null);
                return;
            }

            if ("PAID".equals(normalizedStatus)) {
                // Security check: verify paid amount matches order amount
                Object amountObj = data.get("amount");
                if (amountObj != null) {
                    long paidAmount = Long.parseLong(String.valueOf(amountObj));
                    if (paidAmount < order.getAmountVnd()) {
                        String msg = String.format("Amount mismatch for orderCode=%d: expected=%d, got=%d",
                                orderCode, order.getAmountVnd(), paidAmount);
                        log.error(msg);
                        markWebhookProcessed(webhookLog, msg);
                        return;
                    }
                }
                handlePaymentSuccess(order, data);
            } else {
                order.setStatus("CANCELLED");
                order.setGatewayResponse(data);
                orderRepository.save(order);
                log.info("Order {} marked CANCELLED from webhook", orderCode);
            }

            markWebhookProcessed(webhookLog, null);

        } catch (Exception e) {
            log.error("Error processing webhook for orderCode={}: {}", orderCode, e.getMessage(), e);
            webhookLog.setErrorMessage(e.getMessage());
            webhookLogRepository.save(webhookLog);
            throw e;
        }
    }

    private void handlePaymentSuccess(PaymentOrder order, Map<String, Object> data) {
        order.setStatus("PAID");
        Instant paidAt = Instant.now();
        order.setPaidAt(paidAt);
        order.setGatewayResponse(data);
        orderRepository.save(order);

        BillingPlan plan = planRepository.findById(order.getPlanId())
                .orElseThrow(() -> new IllegalStateException("Plan not found: " + order.getPlanId()));

        UUID userId = order.getUserId();
        String defaultFree = "RECRUITER".equalsIgnoreCase(plan.getTargetRole())
                ? defaultRecruiterFreePlan
                : defaultCandidateFreePlan;

        Instant subscriptionExpiresAt = null;
        if ("ADDON".equalsIgnoreCase(plan.getPlanTier())) {
            activateAddonQuota(userId, plan, defaultFree);
        } else {
            subscriptionExpiresAt = activateSubscription(userId, plan, order.getId());
        }

        PaymentSucceededEvent event = PaymentSucceededEvent.builder()
                .userId(userId)
                .paymentOrderId(order.getId())
                .orderCode(order.getOrderCode())
                .planId(plan.getId())
                .planName(plan.getName())
                .planTier(plan.getPlanTier())
                .billingCycle(plan.getBillingCycle())
                .targetRole(plan.getTargetRole())
                .amountVnd(order.getAmountVnd())
                .gateway(order.getGateway())
                .paidAt(paidAt)
                .subscriptionExpiresAt(subscriptionExpiresAt)
                .build();

        UUID aggregateId = UUID.nameUUIDFromBytes(
                ("PaymentOrder:" + order.getOrderCode()).getBytes(StandardCharsets.UTF_8)
        );
        UUID outboxId = outboxService.recordEvent(
                "PaymentOrder",
                aggregateId,
                event,
                KafkaTopics.NOTIFICATION_EVENTS,
                userId.toString()
        );

        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    dispatchPaymentSucceededNotification(event, outboxId);
                }
            });
        } else {
            dispatchPaymentSucceededNotification(event, outboxId);
        }

        log.info("Payment success processed: userId={}, planId={}, orderCode={}",
                userId, plan.getId(), order.getOrderCode());
    }

    private void dispatchPaymentSucceededNotification(PaymentSucceededEvent event, UUID outboxId) {
        var future = eventPublisher.publishPaymentSucceeded(event);
        if (future != null) {
            future.whenComplete((res, ex) -> {
                if (ex == null) {
                    outboxService.markPublished(outboxId);
                }
            });
        }
    }

    private Instant activateSubscription(UUID userId, BillingPlan plan, Long paymentOrderId) {
        subscriptionRepository.findActiveByUserIdForUpdate(userId).ifPresent(old -> {
            old.setStatus("CANCELLED");
            subscriptionRepository.save(old);
            log.info("Cancelled old subscription: userId={}, oldPlanId={}", userId, old.getPlanId());
        });

        Instant expiresAt = null;
        UserSubscription sub = new UserSubscription();
        sub.setUserId(userId);
        sub.setPlanId(plan.getId());
        sub.setStatus("ACTIVE");
        sub.setPricePaidVnd(plan.getPriceVnd());
        sub.setPaymentOrderId(paymentOrderId);
        if ("MONTHLY".equalsIgnoreCase(plan.getBillingCycle())) {
            expiresAt = Instant.now().plusSeconds(30L * 24 * 3600);
            sub.setExpiresAt(expiresAt);
        }
        subscriptionRepository.save(sub);

        entitlementService.activateSubscriptionQuota(userId, plan);
        return expiresAt;
    }

    private void activateAddonQuota(UUID userId, BillingPlan plan, String defaultFreePlanId) {
        Map<String, Integer> quotas = plan.getQuotasJson();
        if (quotas == null) return;

        quotas.forEach((featureKey, qty) -> {
            if (qty != null && qty > 0) {
                entitlementService.addAddonQuota(userId, featureKey, qty, defaultFreePlanId);
            }
        });
    }

    private void markWebhookProcessed(PaymentWebhookLog webhookLog, String error) {
        webhookLog.setProcessed(error == null);
        webhookLog.setProcessedAt(Instant.now());
        webhookLog.setErrorMessage(error);
        webhookLogRepository.save(webhookLog);
    }

    private Long getNextOrderCode() {
        return ((Number) em.createNativeQuery("SELECT nextval('seq_payos_order_code')").getSingleResult())
                .longValue();
    }

    private String appendQueryParam(String baseUrl, String key, String value) {
        String sep = baseUrl.contains("?") ? "&" : "?";
        return baseUrl + sep + key + "=" + value;
    }
}
