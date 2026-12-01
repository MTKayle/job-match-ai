package com.jobmatch.module.admin.repository;

import com.jobmatch.module.admin.dto.AdminAiCostAnalyticsResponse.*;
import com.jobmatch.module.admin.dto.AdminBillingTransactionDtos.*;
import com.jobmatch.module.admin.dto.AdminRevenueAnalyticsResponse.*;
import com.jobmatch.module.billing.service.AiUsageService;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.ZoneId;
import java.util.*;

/**
 * Dedicated Query Repository (DAO) cho toàn bộ truy vấn phân tích tài chính, chi phí AI và giao dịch PayOS.
 * - Tất cả Dashboard KPI, biểu đồ ngày, phân bổ Feature/Model và Top Users ĐỌC TỪ BẢNG TỔNG HỢP DAILY ROLLUP
 *   (`ai_usage_daily_summary` và `ai_usage_user_daily_summary`) để đảm bảo độ trễ < 2ms ngay cả khi log thô lên hàng triệu dòng.
 * - Bảng thô `ai_usage_logs` chỉ dùng cho 30 bản ghi audit gần nhất (index `created_at DESC`).
 */
@Repository
@RequiredArgsConstructor
public class AdminBillingQueryRepository {

    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final JdbcTemplate jdbcTemplate;
    private final AiUsageService aiUsageService;

    public record OrderAggregateRow(
            long paidRevenueVnd,
            long paidCount,
            long pendingCount,
            long failedCount,
            long totalCount,
            long payingUsersCount
    ) {}

    public record SubscriptionAggregateRow(long activeSubscriptions, long mrrEstimateVnd) {}

    public record AiCostAggregateRow(
            long totalCalls,
            long inputTokens,
            long outputTokens,
            long cachedTokens,
            long thoughtsTokens,
            long audioInputTokens,
            long audioOutputTokens,
            long durationSecs,
            long costUsdMicro
    ) {}

    public OrderAggregateRow fetchOrderAggregate(Timestamp cutoff) {
        Map<String, Object> row = jdbcTemplate.queryForMap("""
                SELECT
                    COALESCE(SUM(CASE WHEN status = 'PAID' THEN amount_vnd ELSE 0 END), 0) AS paid_revenue,
                    COUNT(*) FILTER (WHERE status = 'PAID') AS paid_count,
                    COUNT(*) FILTER (WHERE status = 'PENDING') AS pending_count,
                    COUNT(*) FILTER (WHERE status IN ('CANCELLED', 'EXPIRED', 'FAILED')) AS failed_count,
                    COUNT(*) AS total_count,
                    COUNT(DISTINCT CASE WHEN status = 'PAID' THEN user_id END) AS paying_users
                FROM payment_orders
                WHERE created_at >= ?
                """, cutoff);

        return new OrderAggregateRow(
                toLong(row.get("paid_revenue")),
                toLong(row.get("paid_count")),
                toLong(row.get("pending_count")),
                toLong(row.get("failed_count")),
                toLong(row.get("total_count")),
                toLong(row.get("paying_users"))
        );
    }

    public long fetchTotalAiCostMicro(Timestamp cutoff) {
        Date cutoffDate = toSummaryDate(cutoff);
        Long val = jdbcTemplate.queryForObject("""
                SELECT COALESCE(SUM(total_cost_usd_micro), 0)
                FROM ai_usage_daily_summary
                WHERE summary_date >= ?
                """, Long.class, cutoffDate);
        return val != null ? val : 0L;
    }

    public SubscriptionAggregateRow fetchActiveSubscriptionAggregate() {
        Map<String, Object> row = jdbcTemplate.queryForMap("""
                SELECT
                    COUNT(*) FILTER (WHERE us.status = 'ACTIVE' AND (us.expires_at IS NULL OR us.expires_at > NOW())) AS active_subs,
                    COALESCE(SUM(CASE WHEN us.status = 'ACTIVE' AND (us.expires_at IS NULL OR us.expires_at > NOW()) AND bp.billing_cycle = 'MONTHLY' THEN us.price_paid_vnd ELSE 0 END), 0) AS mrr_vnd
                FROM user_subscriptions us
                JOIN billing_plans bp ON bp.id = us.plan_id
                """);
        return new SubscriptionAggregateRow(toLong(row.get("active_subs")), toLong(row.get("mrr_vnd")));
    }

    public Map<String, long[]> fetchDailyRevenueAndAiCost(Timestamp cutoff) {
        Date cutoffDate = toSummaryDate(cutoff);
        Map<String, long[]> dailyMap = new LinkedHashMap<>();
        jdbcTemplate.query("""
                SELECT
                    TO_CHAR((COALESCE(paid_at, created_at) AT TIME ZONE 'Asia/Ho_Chi_Minh'), 'YYYY-MM-DD') AS d,
                    COALESCE(SUM(amount_vnd), 0) AS rev,
                    COUNT(*) AS cnt
                FROM payment_orders
                WHERE status = 'PAID' AND created_at >= ?
                GROUP BY 1
                ORDER BY 1
                """, rs -> {
            String d = rs.getString("d");
            dailyMap.computeIfAbsent(d, k -> new long[4]);
            dailyMap.get(d)[0] = rs.getLong("rev");
            dailyMap.get(d)[1] = rs.getLong("cnt");
        }, cutoff);

        jdbcTemplate.query("""
                SELECT
                    TO_CHAR(summary_date, 'YYYY-MM-DD') AS d,
                    COALESCE(SUM(total_cost_usd_micro), 0) AS cost_micro,
                    COALESCE(SUM(total_requests), 0) AS calls
                FROM ai_usage_daily_summary
                WHERE summary_date >= ?
                GROUP BY 1
                ORDER BY 1
                """, rs -> {
            String d = rs.getString("d");
            dailyMap.computeIfAbsent(d, k -> new long[4]);
            dailyMap.get(d)[2] = aiUsageService.usdMicroToVnd(rs.getLong("cost_micro"));
            dailyMap.get(d)[3] = rs.getLong("calls");
        }, cutoffDate);

        return dailyMap;
    }

    public List<PlanRevenuePoint> fetchPlanBreakdown(Timestamp cutoff, long totalRevenueVnd) {
        return jdbcTemplate.query("""
                SELECT
                    bp.id AS plan_id,
                    bp.name AS plan_name,
                    bp.target_role,
                    bp.plan_tier,
                    bp.billing_cycle,
                    COUNT(o.id) FILTER (WHERE o.status = 'PAID' AND o.created_at >= ?) AS paid_orders,
                    COALESCE(SUM(CASE WHEN o.status = 'PAID' AND o.created_at >= ? THEN o.amount_vnd ELSE 0 END), 0) AS revenue_vnd,
                    (SELECT COUNT(*) FROM user_subscriptions us WHERE us.plan_id = bp.id AND us.status = 'ACTIVE' AND (us.expires_at IS NULL OR us.expires_at > NOW())) AS active_subs
                FROM billing_plans bp
                LEFT JOIN payment_orders o ON o.plan_id = bp.id
                WHERE bp.price_vnd > 0
                GROUP BY bp.id, bp.name, bp.target_role, bp.plan_tier, bp.billing_cycle, bp.display_order
                ORDER BY revenue_vnd DESC, bp.display_order ASC
                """, (rs, rowNum) -> {
            long rev = rs.getLong("revenue_vnd");
            return PlanRevenuePoint.builder()
                    .planId(rs.getString("plan_id"))
                    .planName(rs.getString("plan_name"))
                    .targetRole(rs.getString("target_role"))
                    .planTier(rs.getString("plan_tier"))
                    .billingCycle(rs.getString("billing_cycle"))
                    .paidOrders(rs.getLong("paid_orders"))
                    .revenueVnd(rev)
                    .revenueSharePct(totalRevenueVnd > 0 ? roundPct((rev * 100.0) / totalRevenueVnd) : 0.0)
                    .activeSubscribers(rs.getLong("active_subs"))
                    .build();
        }, cutoff, cutoff);
    }

    public List<TopSpenderItem> fetchTopSpenders(Timestamp cutoff) {
        Date cutoffDate = toSummaryDate(cutoff);
        return jdbcTemplate.query("""
                SELECT
                    u.id AS user_id,
                    u.full_name,
                    u.email,
                    (SELECT uo.avatar_url FROM user_oauth_accounts uo
                     WHERE uo.user_id = u.id AND uo.avatar_url IS NOT NULL AND uo.avatar_url <> ''
                     ORDER BY uo.created_at DESC LIMIT 1) AS avatar_url,
                    u.role::text AS user_role,
                    COALESCE(SUM(o.amount_vnd), 0) AS total_paid_vnd,
                    COUNT(o.id) AS paid_orders,
                    (SELECT us.plan_id FROM user_subscriptions us
                     WHERE us.user_id = u.id AND us.status = 'ACTIVE' AND (us.expires_at IS NULL OR us.expires_at > NOW())
                     ORDER BY us.created_at DESC LIMIT 1) AS current_plan_id,
                    COALESCE((SELECT SUM(a.total_cost_usd_micro) FROM ai_usage_user_daily_summary a WHERE a.user_id = u.id AND a.summary_date >= ?), 0) AS ai_cost_micro
                FROM payment_orders o
                JOIN users u ON u.id = o.user_id
                WHERE o.status = 'PAID' AND o.created_at >= ?
                GROUP BY u.id, u.full_name, u.email, u.role
                ORDER BY total_paid_vnd DESC
                LIMIT 10
                """, (rs, rowNum) -> {
            long paidVnd = rs.getLong("total_paid_vnd");
            long aiVnd = aiUsageService.usdMicroToVnd(rs.getLong("ai_cost_micro"));
            return TopSpenderItem.builder()
                    .userId(rs.getObject("user_id", UUID.class))
                    .fullName(rs.getString("full_name"))
                    .email(rs.getString("email"))
                    .avatarUrl(rs.getString("avatar_url"))
                    .role(rs.getString("user_role"))
                    .totalPaidVnd(paidVnd)
                    .paidOrders(rs.getLong("paid_orders"))
                    .currentPlanId(rs.getString("current_plan_id"))
                    .aiCostVnd(aiVnd)
                    .netContributionVnd(paidVnd - aiVnd)
                    .build();
        }, cutoffDate, cutoff);
    }

    public AiCostAggregateRow fetchAiCostAggregate(Timestamp cutoff) {
        Date cutoffDate = toSummaryDate(cutoff);
        Map<String, Object> row = jdbcTemplate.queryForMap("""
                SELECT
                    COALESCE(SUM(total_requests), 0) AS total_calls,
                    COALESCE(SUM(total_input_tokens), 0) AS in_tokens,
                    COALESCE(SUM(total_output_tokens), 0) AS out_tokens,
                    COALESCE(SUM(total_cached_tokens), 0) AS cached_tok,
                    COALESCE(SUM(total_thoughts_tokens), 0) AS thoughts_tok,
                    COALESCE(SUM(total_audio_input_tokens), 0) AS audio_in_tok,
                    COALESCE(SUM(total_audio_output_tokens), 0) AS audio_out_tok,
                    COALESCE(SUM(total_duration_secs), 0) AS dur_secs,
                    COALESCE(SUM(total_cost_usd_micro), 0) AS cost_micro
                FROM ai_usage_daily_summary
                WHERE summary_date >= ?
                """, cutoffDate);

        return new AiCostAggregateRow(
                toLong(row.get("total_calls")),
                toLong(row.get("in_tokens")),
                toLong(row.get("out_tokens")),
                toLong(row.get("cached_tok")),
                toLong(row.get("thoughts_tok")),
                toLong(row.get("audio_in_tok")),
                toLong(row.get("audio_out_tok")),
                toLong(row.get("dur_secs")),
                toLong(row.get("cost_micro"))
        );
    }

    public Map<String, long[]> fetchDailyAiTrend(Timestamp cutoff) {
        Date cutoffDate = toSummaryDate(cutoff);
        Map<String, long[]> trendMap = new LinkedHashMap<>();
        jdbcTemplate.query("""
                SELECT
                    TO_CHAR(summary_date, 'YYYY-MM-DD') AS d,
                    COALESCE(SUM(total_requests), 0) AS calls,
                    COALESCE(SUM(total_input_tokens), 0) AS in_tok,
                    COALESCE(SUM(total_output_tokens), 0) AS out_tok,
                    COALESCE(SUM(total_thoughts_tokens), 0) AS thoughts_tok,
                    COALESCE(SUM(total_audio_input_tokens + total_audio_output_tokens), 0) AS audio_tok,
                    COALESCE(SUM(total_duration_secs), 0) AS dur,
                    COALESCE(SUM(total_cost_usd_micro), 0) AS cost_micro
                FROM ai_usage_daily_summary
                WHERE summary_date >= ?
                GROUP BY 1
                ORDER BY 1
                """, rs -> {
            trendMap.put(rs.getString("d"), new long[]{
                    rs.getLong("calls"),
                    rs.getLong("in_tok"),
                    rs.getLong("out_tok"),
                    rs.getLong("thoughts_tok"),
                    rs.getLong("audio_tok"),
                    rs.getLong("dur"),
                    rs.getLong("cost_micro")
            });
        }, cutoffDate);
        return trendMap;
    }

    public List<FeatureCostPoint> fetchFeatureBreakdown(Timestamp cutoff, long totalCostMicro) {
        Date cutoffDate = toSummaryDate(cutoff);
        return jdbcTemplate.query("""
                SELECT
                    feature_key,
                    COALESCE(SUM(total_requests), 0) AS calls,
                    COALESCE(SUM(total_input_tokens), 0) AS in_tok,
                    COALESCE(SUM(total_output_tokens), 0) AS out_tok,
                    COALESCE(SUM(total_thoughts_tokens), 0) AS thoughts_tok,
                    COALESCE(SUM(total_audio_input_tokens + total_audio_output_tokens), 0) AS audio_tok,
                    COALESCE(SUM(total_duration_secs), 0) AS dur,
                    COALESCE(SUM(total_cost_usd_micro), 0) AS cost_micro
                FROM ai_usage_daily_summary
                WHERE summary_date >= ?
                GROUP BY feature_key
                ORDER BY cost_micro DESC, calls DESC
                """, (rs, rowNum) -> {
            long costMicro = rs.getLong("cost_micro");
            return FeatureCostPoint.builder()
                    .featureKey(rs.getString("feature_key"))
                    .calls(rs.getLong("calls"))
                    .inputTokens(rs.getLong("in_tok"))
                    .outputTokens(rs.getLong("out_tok"))
                    .thoughtsTokens(rs.getLong("thoughts_tok"))
                    .audioTokens(rs.getLong("audio_tok"))
                    .durationSecs(rs.getLong("dur"))
                    .costUsd(roundUsd(costMicro))
                    .costVnd(aiUsageService.usdMicroToVnd(costMicro))
                    .sharePct(totalCostMicro > 0 ? roundPct((costMicro * 100.0) / totalCostMicro) : 0.0)
                    .build();
        }, cutoffDate);
    }

    public List<ModelCostPoint> fetchModelBreakdown(Timestamp cutoff, long totalCostMicro) {
        Date cutoffDate = toSummaryDate(cutoff);
        return jdbcTemplate.query("""
                SELECT
                    model_id,
                    COALESCE(SUM(total_requests), 0) AS calls,
                    COALESCE(SUM(total_input_tokens + total_output_tokens + total_thoughts_tokens), 0) AS total_tok,
                    COALESCE(SUM(total_cached_tokens), 0) AS cached_tok,
                    COALESCE(SUM(total_thoughts_tokens), 0) AS thoughts_tok,
                    COALESCE(SUM(total_audio_input_tokens + total_audio_output_tokens), 0) AS audio_tok,
                    COALESCE(SUM(total_duration_secs), 0) AS dur,
                    COALESCE(SUM(total_cost_usd_micro), 0) AS cost_micro
                FROM ai_usage_daily_summary
                WHERE summary_date >= ?
                GROUP BY model_id
                ORDER BY cost_micro DESC, calls DESC
                """, (rs, rowNum) -> {
            long costMicro = rs.getLong("cost_micro");
            return ModelCostPoint.builder()
                    .modelId(rs.getString("model_id"))
                    .calls(rs.getLong("calls"))
                    .totalTokens(rs.getLong("total_tok"))
                    .cachedTokens(rs.getLong("cached_tok"))
                    .thoughtsTokens(rs.getLong("thoughts_tok"))
                    .audioTokens(rs.getLong("audio_tok"))
                    .durationSecs(rs.getLong("dur"))
                    .costUsd(roundUsd(costMicro))
                    .costVnd(aiUsageService.usdMicroToVnd(costMicro))
                    .sharePct(totalCostMicro > 0 ? roundPct((costMicro * 100.0) / totalCostMicro) : 0.0)
                    .build();
        }, cutoffDate);
    }

    public List<TopAiConsumerItem> fetchTopConsumers(Timestamp cutoff) {
        Date cutoffDate = toSummaryDate(cutoff);
        return jdbcTemplate.query("""
                SELECT
                    u.id AS user_id,
                    u.full_name,
                    u.email,
                    (SELECT uo.avatar_url FROM user_oauth_accounts uo
                     WHERE uo.user_id = u.id AND uo.avatar_url IS NOT NULL AND uo.avatar_url <> ''
                     ORDER BY uo.created_at DESC LIMIT 1) AS avatar_url,
                    u.role::text AS user_role,
                    (SELECT us.plan_id FROM user_subscriptions us
                     WHERE us.user_id = u.id AND us.status = 'ACTIVE' AND (us.expires_at IS NULL OR us.expires_at > NOW())
                     ORDER BY us.created_at DESC LIMIT 1) AS current_plan_id,
                    COALESCE(SUM(a.total_calls), 0) AS calls,
                    COALESCE(SUM(a.total_tokens), 0) AS total_tok,
                    COALESCE(SUM(a.total_duration_secs), 0) AS dur,
                    COALESCE(SUM(a.total_cost_usd_micro), 0) AS cost_micro,
                    COALESCE((SELECT SUM(o.amount_vnd) FROM payment_orders o WHERE o.user_id = u.id AND o.status = 'PAID' AND o.created_at >= ?), 0) AS paid_vnd
                FROM ai_usage_user_daily_summary a
                JOIN users u ON u.id = a.user_id
                WHERE a.summary_date >= ?
                GROUP BY u.id, u.full_name, u.email, u.role
                ORDER BY cost_micro DESC
                LIMIT 15
                """, (rs, rowNum) -> {
            long aiVnd = aiUsageService.usdMicroToVnd(rs.getLong("cost_micro"));
            long paidVnd = rs.getLong("paid_vnd");
            long margin = paidVnd - aiVnd;
            return TopAiConsumerItem.builder()
                    .userId(rs.getObject("user_id", UUID.class))
                    .fullName(rs.getString("full_name"))
                    .email(rs.getString("email"))
                    .avatarUrl(rs.getString("avatar_url"))
                    .role(rs.getString("user_role"))
                    .currentPlanId(rs.getString("current_plan_id"))
                    .calls(rs.getLong("calls"))
                    .totalTokens(rs.getLong("total_tok"))
                    .durationSecs(rs.getLong("dur"))
                    .aiCostVnd(aiVnd)
                    .paidVnd(paidVnd)
                    .netMarginVnd(margin)
                    .negativeMargin(margin < 0)
                    .build();
        }, cutoff, cutoffDate);
    }

    public List<AiUsageLogItem> fetchRecentAiLogs(Timestamp cutoff) {
        return jdbcTemplate.query("""
                SELECT
                    a.id,
                    a.user_id,
                    u.full_name,
                    u.email,
                    a.feature_key,
                    a.session_ref,
                    a.model_id,
                    a.token_source,
                    a.input_tokens,
                    a.output_tokens,
                    a.cached_tokens,
                    a.thoughts_tokens,
                    a.audio_input_tokens,
                    a.audio_output_tokens,
                    a.duration_secs,
                    CASE WHEN (a.metadata_json->>'callCount') ~ '^[0-9]+$' THEN (a.metadata_json->>'callCount')::int ELSE 1 END AS batch_call_count,
                    a.cost_usd_micro,
                    a.created_at
                FROM ai_usage_logs a
                LEFT JOIN users u ON u.id = a.user_id
                WHERE a.created_at >= ?
                ORDER BY a.created_at DESC
                LIMIT 30
                """, (rs, rowNum) -> {
            long costMicro = rs.getLong("cost_usd_micro");
            Timestamp created = rs.getTimestamp("created_at");
            return AiUsageLogItem.builder()
                    .id(rs.getLong("id"))
                    .userId(rs.getObject("user_id", UUID.class))
                    .userFullName(rs.getString("full_name"))
                    .userEmail(rs.getString("email"))
                    .featureKey(rs.getString("feature_key"))
                    .sessionRef(rs.getString("session_ref"))
                    .modelId(rs.getString("model_id"))
                    .tokenSource(rs.getString("token_source"))
                    .inputTokens(rs.getInt("input_tokens"))
                    .outputTokens(rs.getInt("output_tokens"))
                    .cachedTokens(rs.getInt("cached_tokens"))
                    .thoughtsTokens(rs.getInt("thoughts_tokens"))
                    .audioInputTokens(rs.getInt("audio_input_tokens"))
                    .audioOutputTokens(rs.getInt("audio_output_tokens"))
                    .durationSecs(rs.getInt("duration_secs"))
                    .callCount(Math.max(1, rs.getInt("batch_call_count")))
                    .costUsdMicro(costMicro)
                    .costUsd(roundUsd(costMicro))
                    .costVnd(aiUsageService.usdMicroToVnd(costMicro))
                    .createdAt(created != null ? created.toInstant() : null)
                    .build();
        }, cutoff);
    }

    public TransactionSummary fetchTransactionSummary() {
        Map<String, Object> sumRow = jdbcTemplate.queryForMap("""
                SELECT
                    COUNT(*) AS total_cnt,
                    COUNT(*) FILTER (WHERE status = 'PAID') AS paid_cnt,
                    COUNT(*) FILTER (WHERE status = 'PENDING') AS pending_cnt,
                    COUNT(*) FILTER (WHERE status = 'CANCELLED') AS cancelled_cnt,
                    COUNT(*) FILTER (WHERE status = 'EXPIRED') AS expired_cnt,
                    COALESCE(SUM(CASE WHEN status = 'PAID' THEN amount_vnd ELSE 0 END), 0) AS paid_vnd
                FROM payment_orders
                """);

        return TransactionSummary.builder()
                .totalCount(toLong(sumRow.get("total_cnt")))
                .paidCount(toLong(sumRow.get("paid_cnt")))
                .pendingCount(toLong(sumRow.get("pending_cnt")))
                .cancelledCount(toLong(sumRow.get("cancelled_cnt")))
                .expiredCount(toLong(sumRow.get("expired_cnt")))
                .totalPaidAmountVnd(toLong(sumRow.get("paid_vnd")))
                .build();
    }

    public long countFilteredTransactions(String statusFilter, String planFilter, String searchPattern) {
        Long cnt = jdbcTemplate.queryForObject("""
                SELECT COUNT(*)
                FROM payment_orders o
                LEFT JOIN users u ON u.id = o.user_id
                WHERE (? = '' OR o.status = ?)
                  AND (? = '' OR o.plan_id = ?)
                  AND (? = '' OR LOWER(COALESCE(u.email, '')) LIKE ? OR LOWER(COALESCE(u.full_name, '')) LIKE ? OR CAST(o.order_code AS TEXT) LIKE ?)
                """,
                Long.class,
                statusFilter, statusFilter,
                planFilter, planFilter,
                searchPattern, searchPattern, searchPattern, searchPattern);
        return cnt != null ? cnt : 0L;
    }

    public List<TransactionItem> fetchFilteredTransactions(
            String statusFilter, String planFilter, String searchPattern, int limit, int offset) {
        return jdbcTemplate.query("""
                SELECT
                    o.id,
                    o.order_code,
                    o.user_id,
                    u.full_name,
                    u.email,
                    u.role::text AS user_role,
                    o.plan_id,
                    bp.name AS plan_name,
                    o.amount_vnd,
                    o.status,
                    o.gateway,
                    o.checkout_url,
                    o.created_at,
                    o.paid_at,
                    o.expires_at,
                    (SELECT COUNT(*) FROM payment_webhook_logs w WHERE w.order_code = o.order_code) AS webhook_cnt,
                    (SELECT w.error_message FROM payment_webhook_logs w WHERE w.order_code = o.order_code AND w.error_message IS NOT NULL ORDER BY w.received_at DESC LIMIT 1) AS last_err
                FROM payment_orders o
                LEFT JOIN users u ON u.id = o.user_id
                LEFT JOIN billing_plans bp ON bp.id = o.plan_id
                WHERE (? = '' OR o.status = ?)
                  AND (? = '' OR o.plan_id = ?)
                  AND (? = '' OR LOWER(COALESCE(u.email, '')) LIKE ? OR LOWER(COALESCE(u.full_name, '')) LIKE ? OR CAST(o.order_code AS TEXT) LIKE ?)
                ORDER BY o.created_at DESC
                LIMIT ? OFFSET ?
                """,
                (rs, rowNum) -> {
                    Timestamp createdAt = rs.getTimestamp("created_at");
                    Timestamp paidAt = rs.getTimestamp("paid_at");
                    Timestamp expiresAt = rs.getTimestamp("expires_at");
                    return TransactionItem.builder()
                            .id(rs.getLong("id"))
                            .orderCode(rs.getLong("order_code"))
                            .userId(rs.getObject("user_id", UUID.class))
                            .userFullName(rs.getString("full_name"))
                            .userEmail(rs.getString("email"))
                            .userRole(rs.getString("user_role"))
                            .planId(rs.getString("plan_id"))
                            .planName(rs.getString("plan_name"))
                            .amountVnd(rs.getLong("amount_vnd"))
                            .status(rs.getString("status"))
                            .gateway(rs.getString("gateway"))
                            .checkoutUrl(rs.getString("checkout_url"))
                            .createdAt(createdAt != null ? createdAt.toInstant() : null)
                            .paidAt(paidAt != null ? paidAt.toInstant() : null)
                            .expiresAt(expiresAt != null ? expiresAt.toInstant() : null)
                            .webhookCount(rs.getLong("webhook_cnt"))
                            .lastWebhookError(rs.getString("last_err"))
                            .build();
                },
                statusFilter, statusFilter,
                planFilter, planFilter,
                searchPattern, searchPattern, searchPattern, searchPattern,
                limit, offset);
    }

    public Map<String, Object> fetchOrderUserAndPlan(Long orderCode) {
        return jdbcTemplate.queryForMap("""
                SELECT
                    u.full_name,
                    u.email,
                    u.role::text AS user_role,
                    bp.name AS plan_name
                FROM payment_orders o
                LEFT JOIN users u ON u.id = o.user_id
                LEFT JOIN billing_plans bp ON bp.id = o.plan_id
                WHERE o.order_code = ?
                """, orderCode);
    }

    private Date toSummaryDate(Timestamp cutoff) {
        return Date.valueOf(cutoff.toInstant().atZone(VN_ZONE).toLocalDate());
    }

    private long toLong(Object val) {
        if (val instanceof Number n) return n.longValue();
        if (val == null) return 0L;
        return Long.parseLong(val.toString());
    }

    private double roundUsd(long costUsdMicro) {
        return Math.round((costUsdMicro / 1_000_000.0) * 10000.0) / 10000.0;
    }

    private double roundPct(double pct) {
        return Math.round(pct * 10.0) / 10.0;
    }
}
