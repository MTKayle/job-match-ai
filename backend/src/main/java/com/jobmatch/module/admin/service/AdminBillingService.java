package com.jobmatch.module.admin.service;

import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.admin.dto.AdminAiCostAnalyticsResponse;
import com.jobmatch.module.admin.dto.AdminAiCostAnalyticsResponse.*;
import com.jobmatch.module.admin.dto.AdminBillingTransactionDtos.*;
import com.jobmatch.module.admin.dto.AdminRevenueAnalyticsResponse;
import com.jobmatch.module.admin.dto.AdminRevenueAnalyticsResponse.*;
import com.jobmatch.module.admin.repository.AdminBillingQueryRepository;
import com.jobmatch.module.admin.repository.AdminBillingQueryRepository.*;
import com.jobmatch.module.billing.dto.OrderStatusResponse;
import com.jobmatch.module.billing.entity.AiModelPricing;
import com.jobmatch.module.billing.entity.PaymentOrder;
import com.jobmatch.module.billing.entity.PaymentWebhookLog;
import com.jobmatch.module.billing.repository.AiModelPricingRepository;
import com.jobmatch.module.billing.repository.PaymentOrderRepository;
import com.jobmatch.module.billing.repository.PaymentWebhookLogRepository;
import com.jobmatch.module.billing.service.AiUsageService;
import com.jobmatch.module.billing.service.BillingService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
@RequiredArgsConstructor
public class AdminBillingService {

    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final AdminBillingQueryRepository queryRepository;
    private final PaymentOrderRepository orderRepository;
    private final PaymentWebhookLogRepository webhookLogRepository;
    private final AiModelPricingRepository pricingRepository;
    private final AiUsageService aiUsageService;
    private final BillingService billingService;

    public record UpdateModelPricingRequest(
            long inputMicroPer1m,
            long outputMicroPer1m,
            long audioInputMicroPer1m,
            long audioOutputMicroPer1m,
            long cachedInputMicroPer1m,
            String notes
    ) {}

    @Transactional(readOnly = true)
    public AdminRevenueAnalyticsResponse getRevenueAnalytics(int days) {
        int normalizedDays = days <= 0 ? 0 : Math.min(days, 365);
        Timestamp cutoff = toCutoffTimestamp(normalizedDays);

        OrderAggregateRow orderAgg = queryRepository.fetchOrderAggregate(cutoff);
        long totalRevenueVnd = orderAgg.paidRevenueVnd();
        long totalPaidOrders = orderAgg.paidCount();

        long totalAiCostMicro = queryRepository.fetchTotalAiCostMicro(cutoff);
        long totalAiCostVnd = aiUsageService.usdMicroToVnd(totalAiCostMicro);
        double totalAiCostUsd = roundUsd(totalAiCostMicro);

        long netMarginVnd = totalRevenueVnd - totalAiCostVnd;
        double grossMarginPct = totalRevenueVnd > 0 ? roundPct((netMarginVnd * 100.0) / totalRevenueVnd) : 0.0;
        double conversionRatePct = orderAgg.totalCount() > 0 ? roundPct((totalPaidOrders * 100.0) / orderAgg.totalCount()) : 0.0;
        long arpuVnd = orderAgg.payingUsersCount() > 0 ? Math.round((double) totalRevenueVnd / orderAgg.payingUsersCount()) : 0L;

        SubscriptionAggregateRow subAgg = queryRepository.fetchActiveSubscriptionAggregate();
        Map<String, long[]> dailyMap = queryRepository.fetchDailyRevenueAndAiCost(cutoff);

        return AdminRevenueAnalyticsResponse.builder()
                .days(normalizedDays)
                .usdToVndRate(aiUsageService.getUsdToVndRate())
                .totalRevenueVnd(totalRevenueVnd)
                .totalPaidOrders(totalPaidOrders)
                .totalPendingOrders(orderAgg.pendingCount())
                .totalCancelledOrExpiredOrders(orderAgg.failedCount())
                .totalAiCostVnd(totalAiCostVnd)
                .totalAiCostUsd(totalAiCostUsd)
                .netMarginVnd(netMarginVnd)
                .grossMarginPct(grossMarginPct)
                .conversionRatePct(conversionRatePct)
                .payingUsersCount(orderAgg.payingUsersCount())
                .arpuVnd(arpuVnd)
                .activePaidSubscriptions(subAgg.activeSubscriptions())
                .mrrEstimateVnd(subAgg.mrrEstimateVnd())
                .dailySeries(buildDailyFinancialSeries(normalizedDays, dailyMap))
                .planBreakdown(queryRepository.fetchPlanBreakdown(cutoff, totalRevenueVnd))
                .topSpenders(queryRepository.fetchTopSpenders(cutoff))
                .build();
    }

    @Transactional(readOnly = true)
    public AdminAiCostAnalyticsResponse getAiCostAnalytics(int days) {
        int normalizedDays = days <= 0 ? 0 : Math.min(days, 365);
        Timestamp cutoff = toCutoffTimestamp(normalizedDays);

        AiCostAggregateRow agg = queryRepository.fetchAiCostAggregate(cutoff);
        long totalCostVnd = aiUsageService.usdMicroToVnd(agg.costUsdMicro());
        long avgCostVndPerCall = agg.totalCalls() > 0 ? Math.round((double) totalCostVnd / agg.totalCalls()) : 0L;

        Map<String, long[]> trendMap = queryRepository.fetchDailyAiTrend(cutoff);
        List<TopAiConsumerItem> topConsumers = queryRepository.fetchTopConsumers(cutoff);
        long negativeMarginCount = topConsumers.stream().filter(TopAiConsumerItem::isNegativeMargin).count();

        return AdminAiCostAnalyticsResponse.builder()
                .days(normalizedDays)
                .usdToVndRate(aiUsageService.getUsdToVndRate())
                .totalRequests(agg.totalCalls())
                .totalInputTokens(agg.inputTokens())
                .totalOutputTokens(agg.outputTokens())
                .totalCachedTokens(agg.cachedTokens())
                .totalThoughtsTokens(agg.thoughtsTokens())
                .totalAudioInputTokens(agg.audioInputTokens())
                .totalAudioOutputTokens(agg.audioOutputTokens())
                .totalTokens(agg.inputTokens() + agg.outputTokens() + agg.thoughtsTokens())
                .totalDurationSecs(agg.durationSecs())
                .totalCostUsdMicro(agg.costUsdMicro())
                .totalCostUsd(roundUsd(agg.costUsdMicro()))
                .totalCostVnd(totalCostVnd)
                .avgCostVndPerCall(avgCostVndPerCall)
                .negativeMarginUsersCount(negativeMarginCount)
                .dailyTrend(buildDailyAiSeries(normalizedDays, trendMap))
                .featureBreakdown(queryRepository.fetchFeatureBreakdown(cutoff, agg.costUsdMicro()))
                .modelBreakdown(queryRepository.fetchModelBreakdown(cutoff, agg.costUsdMicro()))
                .topConsumers(topConsumers)
                .recentLogs(queryRepository.fetchRecentAiLogs(cutoff))
                .pricingCatalog(getModelPricingCatalog())
                .build();
    }

    @Transactional(readOnly = true)
    public List<ModelPricingItem> getModelPricingCatalog() {
        return pricingRepository.findAllByOrderByModelIdAsc().stream()
                .map(this::toPricingItem)
                .toList();
    }

    @Transactional
    public ModelPricingItem updateModelPricing(String modelId, UpdateModelPricingRequest request) {
        AiModelPricing pricing = pricingRepository.findById(modelId)
                .orElseThrow(() -> new ResourceNotFoundException("AiModelPricing", "modelId", modelId));
        pricing.setInputMicroPer1m(Math.max(0L, request.inputMicroPer1m()));
        pricing.setOutputMicroPer1m(Math.max(0L, request.outputMicroPer1m()));
        pricing.setAudioInputMicroPer1m(Math.max(0L, request.audioInputMicroPer1m()));
        pricing.setAudioOutputMicroPer1m(Math.max(0L, request.audioOutputMicroPer1m()));
        pricing.setCachedInputMicroPer1m(Math.max(0L, request.cachedInputMicroPer1m()));
        if (request.notes() != null) {
            pricing.setNotes(request.notes());
        }
        return toPricingItem(pricingRepository.save(pricing));
    }

    @Transactional(readOnly = true)
    public TransactionPageResponse listTransactions(String status, String planId, String search, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 100);
        int offset = safePage * safeSize;

        String statusFilter = (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status))
                ? status.trim().toUpperCase(Locale.ROOT)
                : "";
        String planFilter = (planId != null && !planId.isBlank() && !"ALL".equalsIgnoreCase(planId))
                ? planId.trim()
                : "";
        String searchPattern = (search != null && !search.isBlank())
                ? "%" + search.trim().toLowerCase(Locale.ROOT) + "%"
                : "";

        TransactionSummary summary = queryRepository.fetchTransactionSummary();
        long totalElements = queryRepository.countFilteredTransactions(statusFilter, planFilter, searchPattern);
        List<TransactionItem> items = queryRepository.fetchFilteredTransactions(
                statusFilter, planFilter, searchPattern, safeSize, offset);

        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / safeSize);

        return TransactionPageResponse.builder()
                .content(items)
                .page(safePage)
                .size(safeSize)
                .totalElements(totalElements)
                .totalPages(totalPages)
                .summary(summary)
                .build();
    }

    @Transactional(readOnly = true)
    public TransactionDetailResponse getTransactionDetail(Long orderCode) {
        PaymentOrder order = orderRepository.findByOrderCode(orderCode)
                .orElseThrow(() -> new ResourceNotFoundException("PaymentOrder", "orderCode", orderCode));

        List<PaymentWebhookLog> logs = webhookLogRepository.findByOrderCodeOrderByReceivedAtDesc(orderCode);
        Map<String, Object> userAndPlan = queryRepository.fetchOrderUserAndPlan(orderCode);

        String lastErr = logs.stream()
                .map(PaymentWebhookLog::getErrorMessage)
                .filter(Objects::nonNull)
                .findFirst()
                .orElse(null);

        TransactionItem item = TransactionItem.builder()
                .id(order.getId())
                .orderCode(order.getOrderCode())
                .userId(order.getUserId())
                .userFullName((String) userAndPlan.get("full_name"))
                .userEmail((String) userAndPlan.get("email"))
                .userRole((String) userAndPlan.get("user_role"))
                .planId(order.getPlanId())
                .planName((String) userAndPlan.get("plan_name"))
                .amountVnd(order.getAmountVnd())
                .status(order.getStatus())
                .gateway(order.getGateway())
                .checkoutUrl(order.getCheckoutUrl())
                .createdAt(order.getCreatedAt())
                .paidAt(order.getPaidAt())
                .expiresAt(order.getExpiresAt())
                .webhookCount(logs.size())
                .lastWebhookError(lastErr)
                .build();

        return TransactionDetailResponse.builder()
                .order(item)
                .idempotencyKey(order.getIdempotencyKey())
                .qrCode(order.getQrCode())
                .gatewayResponse(order.getGatewayResponse())
                .updatedAt(order.getUpdatedAt())
                .webhookLogs(logs.stream().map(this::toWebhookDto).toList())
                .build();
    }

    @Transactional
    public OrderStatusResponse reconcileTransaction(Long orderCode) {
        return billingService.reconcileOrderAsAdmin(orderCode);
    }

    @Transactional(readOnly = true)
    public WebhookLogPageResponse listWebhookLogs(int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 100);
        Page<PaymentWebhookLog> result = webhookLogRepository.findAll(
                PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "receivedAt")));
        return WebhookLogPageResponse.builder()
                .content(result.getContent().stream().map(this::toWebhookDto).toList())
                .page(result.getNumber())
                .size(result.getSize())
                .totalElements(result.getTotalElements())
                .totalPages(result.getTotalPages())
                .build();
    }

    private ModelPricingItem toPricingItem(AiModelPricing p) {
        return ModelPricingItem.builder()
                .modelId(p.getModelId())
                .displayName(p.getDisplayName())
                .provider(p.getProvider())
                .modalityType(p.getModalityType())
                .inputMicroPer1m(p.getInputMicroPer1m())
                .outputMicroPer1m(p.getOutputMicroPer1m())
                .audioInputMicroPer1m(p.getAudioInputMicroPer1m())
                .audioOutputMicroPer1m(p.getAudioOutputMicroPer1m())
                .cachedInputMicroPer1m(p.getCachedInputMicroPer1m())
                .isActive(p.isActive())
                .notes(p.getNotes())
                .updatedAt(p.getUpdatedAt())
                .build();
    }

    private WebhookLogItem toWebhookDto(PaymentWebhookLog w) {
        return WebhookLogItem.builder()
                .id(w.getId())
                .gateway(w.getGateway())
                .transactionId(w.getTransactionId())
                .orderCode(w.getOrderCode())
                .status(w.getStatus())
                .rawPayload(w.getRawPayload())
                .processed(w.isProcessed())
                .processedAt(w.getProcessedAt())
                .errorMessage(w.getErrorMessage())
                .receivedAt(w.getReceivedAt())
                .build();
    }

    private Timestamp toCutoffTimestamp(int days) {
        if (days <= 0) {
            return Timestamp.from(Instant.EPOCH);
        }
        LocalDate startDate = LocalDate.now(VN_ZONE).minusDays(days - 1L);
        return Timestamp.from(startDate.atStartOfDay(VN_ZONE).toInstant());
    }

    private List<DailyFinancialPoint> buildDailyFinancialSeries(int days, Map<String, long[]> dailyMap) {
        List<String> keys = resolveDateKeys(days, dailyMap.keySet());
        List<DailyFinancialPoint> points = new ArrayList<>(keys.size());
        for (String key : keys) {
            long[] v = dailyMap.getOrDefault(key, new long[4]);
            points.add(DailyFinancialPoint.builder()
                    .date(key)
                    .revenueVnd(v[0])
                    .paidOrders(v[1])
                    .aiCostVnd(v[2])
                    .aiCalls(v[3])
                    .build());
        }
        return points;
    }

    private List<DailyAiCostPoint> buildDailyAiSeries(int days, Map<String, long[]> trendMap) {
        List<String> keys = resolveDateKeys(days, trendMap.keySet());
        List<DailyAiCostPoint> points = new ArrayList<>(keys.size());
        for (String key : keys) {
            long[] v = trendMap.getOrDefault(key, new long[7]);
            points.add(DailyAiCostPoint.builder()
                    .date(key)
                    .calls(v[0])
                    .inputTokens(v[1])
                    .outputTokens(v[2])
                    .thoughtsTokens(v[3])
                    .audioTokens(v[4])
                    .durationSecs(v[5])
                    .costUsdMicro(v[6])
                    .costUsd(roundUsd(v[6]))
                    .costVnd(aiUsageService.usdMicroToVnd(v[6]))
                    .build());
        }
        return points;
    }

    private List<String> resolveDateKeys(int days, Set<String> observedDates) {
        if (days > 0) {
            LocalDate today = LocalDate.now(VN_ZONE);
            LocalDate start = today.minusDays(days - 1L);
            List<String> list = new ArrayList<>(days);
            for (int i = 0; i < days; i++) {
                list.add(start.plusDays(i).toString());
            }
            return list;
        }
        if (observedDates.isEmpty()) {
            LocalDate today = LocalDate.now(VN_ZONE);
            List<String> list = new ArrayList<>(7);
            for (int i = 6; i >= 0; i--) {
                list.add(today.minusDays(i).toString());
            }
            return list;
        }
        TreeSet<String> sorted = new TreeSet<>(observedDates);
        LocalDate min = LocalDate.parse(sorted.first());
        LocalDate max = LocalDate.parse(sorted.last());
        long span = ChronoUnit.DAYS.between(min, max) + 1;
        if (span > 180) {
            return new ArrayList<>(sorted);
        }
        List<String> list = new ArrayList<>((int) span);
        for (int i = 0; i < span; i++) {
            list.add(min.plusDays(i).toString());
        }
        return list;
    }

    private double roundUsd(long costUsdMicro) {
        return Math.round((costUsdMicro / 1_000_000.0) * 10000.0) / 10000.0;
    }

    private double roundPct(double pct) {
        return Math.round(pct * 10.0) / 10.0;
    }
}
