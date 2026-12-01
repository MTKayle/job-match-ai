package com.jobmatch.module.billing.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.jobmatch.module.billing.service.AiUsageService.PricingRates;
import com.jobmatch.module.billing.service.AiUsageService.RecordUsageCommand;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;

/**
 * High-throughput JDBC Batch + Daily Rollup Ingestion Service.
 * - Nhận lô event từ Kafka Batch Consumer (tối đa 100 events / 5 giây) hoặc Internal HTTP fallback.
 * - Chống trùng lặp theo idempotency_key trước khi cộng dồn vào bảng Rollup.
 * - Sắp xếp khóa Rollup theo thứ tự tăng dần trước khi Upsert để loại bỏ deadlock giữa các thread partition.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class AiUsageBatchIngestionService {

    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final JdbcTemplate jdbcTemplate;
    private final AiUsageService aiUsageService;
    private final ObjectMapper objectMapper;

    public record BatchIngestResult(int insertedCount, long totalCostUsdMicro) {}

    private record PreparedUsageRow(
            UUID userId,
            String featureKey,
            String sessionRef,
            int inputTokens,
            int outputTokens,
            int cachedTokens,
            int thoughtsTokens,
            int audioInputTokens,
            int audioOutputTokens,
            int toolUseTokens,
            int durationSecs,
            long costUsdMicro,
            String modelId,
            String tokenSource,
            String metadataJsonStr,
            String idempotencyKey,
            Instant createdAt,
            LocalDate summaryDate
    ) {}

    private record DailyKey(LocalDate summaryDate, String featureKey, String modelId)
            implements Comparable<DailyKey> {
        @Override
        public int compareTo(DailyKey o) {
            int c = this.summaryDate.compareTo(o.summaryDate);
            if (c != 0) return c;
            c = this.featureKey.compareTo(o.featureKey);
            return c != 0 ? c : this.modelId.compareTo(o.modelId);
        }
    }

    private record UserDailyKey(LocalDate summaryDate, UUID userId)
            implements Comparable<UserDailyKey> {
        @Override
        public int compareTo(UserDailyKey o) {
            int c = this.summaryDate.compareTo(o.summaryDate);
            return c != 0 ? c : this.userId.toString().compareTo(o.userId.toString());
        }
    }

    private static final class DailyAccumulator {
        long requests, input, output, cached, thoughts, audioIn, audioOut, duration, costMicro;
    }

    private static final class UserAccumulator {
        long calls, tokens, duration, costMicro;
    }

    @Transactional
    public BatchIngestResult ingestBatch(List<RecordUsageCommand> rawCommands) {
        if (rawCommands == null || rawCommands.isEmpty()) {
            return new BatchIngestResult(0, 0L);
        }

        // 1. In-memory dedup by idempotencyKey & drop blank featureKey
        Set<String> seenKeysInBatch = new HashSet<>();
        List<RecordUsageCommand> candidates = new ArrayList<>(rawCommands.size());
        Set<String> idempKeysToCheck = new LinkedHashSet<>();

        for (RecordUsageCommand cmd : rawCommands) {
            if (cmd == null || cmd.featureKey() == null || cmd.featureKey().isBlank()) continue;
            String normalizedKey = trimTo(cmd.idempotencyKey(), 120);
            if (normalizedKey != null && !normalizedKey.isBlank()) {
                if (!seenKeysInBatch.add(normalizedKey)) continue;
                idempKeysToCheck.add(normalizedKey);
            }
            candidates.add(cmd);
        }
        if (candidates.isEmpty()) {
            return new BatchIngestResult(0, 0L);
        }

        // 2. Filter out already-persisted idempotencyKeys in 1 batch query
        Set<String> existingKeys = fetchExistingIdempotencyKeys(idempKeysToCheck);
        List<RecordUsageCommand> filtered = new ArrayList<>(candidates.size());
        for (RecordUsageCommand cmd : candidates) {
            String key = trimTo(cmd.idempotencyKey(), 120);
            if (key != null && existingKeys.contains(key)) {
                continue;
            }
            filtered.add(cmd);
        }
        if (filtered.isEmpty()) {
            return new BatchIngestResult(0, 0L);
        }

        // 3. Bulk resolve userId map (candidateId / jobId / recruiterId / sessionRef) - 0 N+1 queries
        Map<UUID, UUID> candidateUserMap = resolveCandidateUsers(filtered);
        Map<UUID, UUID> jobUserMap = resolveJobUsers(filtered);
        Map<UUID, UUID> recruiterUserMap = resolveRecruiterUsers(filtered);
        Map<String, UUID> sessionUserMap = resolveSessionUsers(filtered);

        // 4. Load pricing catalog once for entire batch
        Map<String, PricingRates> pricingCache = aiUsageService.loadPricingRatesMap();
        Instant batchNow = Instant.now();

        List<PreparedUsageRow> rowsToInsert = new ArrayList<>(filtered.size());
        Map<DailyKey, DailyAccumulator> dailyRollups = new TreeMap<>();
        Map<UserDailyKey, UserAccumulator> userRollups = new TreeMap<>();
        long totalCostMicro = 0L;

        for (RecordUsageCommand cmd : filtered) {
            UUID resolvedUserId = cmd.userId();
            if (resolvedUserId == null && cmd.recruiterId() != null) {
                resolvedUserId = recruiterUserMap.get(cmd.recruiterId());
            }
            if (resolvedUserId == null && cmd.candidateId() != null) {
                resolvedUserId = candidateUserMap.get(cmd.candidateId());
            }
            if (resolvedUserId == null && cmd.sessionRef() != null) {
                String baseRef = baseSessionRef(cmd.sessionRef());
                resolvedUserId = sessionUserMap.get(baseRef);
            }
            if (resolvedUserId == null && cmd.jobId() != null) {
                resolvedUserId = jobUserMap.get(cmd.jobId());
            }

            String featureKey = cmd.featureKey().trim().toUpperCase(Locale.ROOT);
            String modelId = (cmd.modelId() != null && !cmd.modelId().isBlank())
                    ? cmd.modelId().trim().toLowerCase(Locale.ROOT)
                    : AiUsageService.DEFAULT_CHAT_MODEL;
            String tokenSource = (cmd.tokenSource() != null && !cmd.tokenSource().isBlank())
                    ? trimTo(cmd.tokenSource().trim().toUpperCase(Locale.ROOT), 20)
                    : "EXACT";

            int safeIn = Math.max(0, cmd.inputTokens());
            int safeOut = Math.max(0, cmd.outputTokens());
            int safeCached = Math.max(0, cmd.cachedTokens());
            int safeThoughts = Math.max(0, cmd.thoughtsTokens());
            int safeAudioIn = Math.max(0, cmd.audioInputTokens());
            int safeAudioOut = Math.max(0, cmd.audioOutputTokens());
            int safeToolUse = Math.max(0, cmd.toolUseTokens());
            int safeDur = Math.max(0, cmd.durationSecs());

            long costMicro = cmd.overrideCostUsdMicro() != null && cmd.overrideCostUsdMicro() >= 0
                    ? cmd.overrideCostUsdMicro()
                    : aiUsageService.calculateModalityCostUsdMicroWithCache(
                            pricingCache, modelId, safeIn, safeOut, safeCached, safeThoughts,
                            safeAudioIn, safeAudioOut, safeToolUse, safeDur, tokenSource
                    );

            LocalDate summaryDate = batchNow.atZone(VN_ZONE).toLocalDate();
            String metaJsonStr = serializeMetadata(cmd.metadataJson());

            rowsToInsert.add(new PreparedUsageRow(
                    resolvedUserId, featureKey, trimTo(cmd.sessionRef(), 100),
                    safeIn, safeOut, safeCached, safeThoughts, safeAudioIn, safeAudioOut, safeToolUse,
                    safeDur, costMicro, trimTo(modelId, 100), tokenSource, metaJsonStr,
                    trimTo(cmd.idempotencyKey(), 120), batchNow, summaryDate
            ));

            totalCostMicro += costMicro;

            DailyAccumulator dAcc = dailyRollups.computeIfAbsent(
                    new DailyKey(summaryDate, featureKey, trimTo(modelId, 100)),
                    k -> new DailyAccumulator()
            );
            dAcc.requests += 1;
            dAcc.input += safeIn;
            dAcc.output += safeOut;
            dAcc.cached += safeCached;
            dAcc.thoughts += safeThoughts;
            dAcc.audioIn += safeAudioIn;
            dAcc.audioOut += safeAudioOut;
            dAcc.duration += safeDur;
            dAcc.costMicro += costMicro;

            if (resolvedUserId != null) {
                UserAccumulator uAcc = userRollups.computeIfAbsent(
                        new UserDailyKey(summaryDate, resolvedUserId),
                        k -> new UserAccumulator()
                );
                uAcc.calls += 1;
                uAcc.tokens += safeIn + safeOut + safeThoughts;
                uAcc.duration += safeDur;
                uAcc.costMicro += costMicro;
            }
        }

        // 5. Batch INSERT raw logs (single wire roundtrip when reWriteBatchedInserts=true)
        batchInsertRawLogs(rowsToInsert);

        // 6. Batch UPSERT sorted Daily Rollups in same transaction
        upsertDailySummaryRollup(dailyRollups);
        upsertUserDailySummaryRollup(userRollups);

        log.info("[AI-USAGE-BATCH] Inserted {} raw logs across {} daily rollup buckets, totalCostMicro={}",
                rowsToInsert.size(), dailyRollups.size(), totalCostMicro);
        return new BatchIngestResult(rowsToInsert.size(), totalCostMicro);
    }

    private void batchInsertRawLogs(List<PreparedUsageRow> rows) {
        String sql = """
                INSERT INTO ai_usage_logs (
                    user_id, feature_key, session_ref,
                    input_tokens, output_tokens, cached_tokens, thoughts_tokens,
                    audio_input_tokens, audio_output_tokens, tool_use_tokens,
                    duration_secs, cost_usd_micro, model_id, token_source,
                    metadata_json, idempotency_key, created_at
                ) VALUES (
                    ?, ?, ?,
                    ?, ?, ?, ?,
                    ?, ?, ?,
                    ?, ?, ?, ?,
                    CAST(? AS jsonb), ?, ?
                )
                ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
                """;

        jdbcTemplate.batchUpdate(sql, rows, 100, (ps, r) -> {
            ps.setObject(1, r.userId());
            ps.setString(2, r.featureKey());
            ps.setString(3, r.sessionRef());
            ps.setInt(4, r.inputTokens());
            ps.setInt(5, r.outputTokens());
            ps.setInt(6, r.cachedTokens());
            ps.setInt(7, r.thoughtsTokens());
            ps.setInt(8, r.audioInputTokens());
            ps.setInt(9, r.audioOutputTokens());
            ps.setInt(10, r.toolUseTokens());
            ps.setInt(11, r.durationSecs());
            ps.setLong(12, r.costUsdMicro());
            ps.setString(13, r.modelId());
            ps.setString(14, r.tokenSource());
            ps.setString(15, r.metadataJsonStr());
            ps.setString(16, r.idempotencyKey());
            ps.setTimestamp(17, Timestamp.from(r.createdAt()));
        });
    }

    private void upsertDailySummaryRollup(Map<DailyKey, DailyAccumulator> dailyRollups) {
        if (dailyRollups.isEmpty()) return;
        List<Map.Entry<DailyKey, DailyAccumulator>> entries = new ArrayList<>(dailyRollups.entrySet());

        String sql = """
                INSERT INTO ai_usage_daily_summary (
                    summary_date, feature_key, model_id,
                    total_requests, total_input_tokens, total_output_tokens,
                    total_cached_tokens, total_thoughts_tokens,
                    total_audio_input_tokens, total_audio_output_tokens,
                    total_duration_secs, total_cost_usd_micro, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
                ON CONFLICT (summary_date, feature_key, model_id) DO UPDATE SET
                    total_requests            = ai_usage_daily_summary.total_requests + EXCLUDED.total_requests,
                    total_input_tokens        = ai_usage_daily_summary.total_input_tokens + EXCLUDED.total_input_tokens,
                    total_output_tokens       = ai_usage_daily_summary.total_output_tokens + EXCLUDED.total_output_tokens,
                    total_cached_tokens       = ai_usage_daily_summary.total_cached_tokens + EXCLUDED.total_cached_tokens,
                    total_thoughts_tokens     = ai_usage_daily_summary.total_thoughts_tokens + EXCLUDED.total_thoughts_tokens,
                    total_audio_input_tokens  = ai_usage_daily_summary.total_audio_input_tokens + EXCLUDED.total_audio_input_tokens,
                    total_audio_output_tokens = ai_usage_daily_summary.total_audio_output_tokens + EXCLUDED.total_audio_output_tokens,
                    total_duration_secs       = ai_usage_daily_summary.total_duration_secs + EXCLUDED.total_duration_secs,
                    total_cost_usd_micro      = ai_usage_daily_summary.total_cost_usd_micro + EXCLUDED.total_cost_usd_micro,
                    updated_at                = NOW()
                """;

        jdbcTemplate.batchUpdate(sql, entries, 100, (ps, e) -> {
            DailyKey k = e.getKey();
            DailyAccumulator v = e.getValue();
            ps.setDate(1, Date.valueOf(k.summaryDate()));
            ps.setString(2, k.featureKey());
            ps.setString(3, k.modelId());
            ps.setLong(4, v.requests);
            ps.setLong(5, v.input);
            ps.setLong(6, v.output);
            ps.setLong(7, v.cached);
            ps.setLong(8, v.thoughts);
            ps.setLong(9, v.audioIn);
            ps.setLong(10, v.audioOut);
            ps.setLong(11, v.duration);
            ps.setLong(12, v.costMicro);
        });
    }

    private void upsertUserDailySummaryRollup(Map<UserDailyKey, UserAccumulator> userRollups) {
        if (userRollups.isEmpty()) return;
        List<Map.Entry<UserDailyKey, UserAccumulator>> entries = new ArrayList<>(userRollups.entrySet());

        String sql = """
                INSERT INTO ai_usage_user_daily_summary (
                    summary_date, user_id, total_calls, total_tokens,
                    total_duration_secs, total_cost_usd_micro, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, NOW())
                ON CONFLICT (summary_date, user_id) DO UPDATE SET
                    total_calls          = ai_usage_user_daily_summary.total_calls + EXCLUDED.total_calls,
                    total_tokens         = ai_usage_user_daily_summary.total_tokens + EXCLUDED.total_tokens,
                    total_duration_secs  = ai_usage_user_daily_summary.total_duration_secs + EXCLUDED.total_duration_secs,
                    total_cost_usd_micro = ai_usage_user_daily_summary.total_cost_usd_micro + EXCLUDED.total_cost_usd_micro,
                    updated_at           = NOW()
                """;

        jdbcTemplate.batchUpdate(sql, entries, 100, (ps, e) -> {
            UserDailyKey k = e.getKey();
            UserAccumulator v = e.getValue();
            ps.setDate(1, Date.valueOf(k.summaryDate()));
            ps.setObject(2, k.userId());
            ps.setLong(3, v.calls);
            ps.setLong(4, v.tokens);
            ps.setLong(5, v.duration);
            ps.setLong(6, v.costMicro);
        });
    }

    private Set<String> fetchExistingIdempotencyKeys(Set<String> keys) {
        if (keys.isEmpty()) return Collections.emptySet();
        String placeholders = String.join(",", Collections.nCopies(keys.size(), "?"));
        String sql = "SELECT idempotency_key FROM ai_usage_logs WHERE idempotency_key IN (" + placeholders + ")";
        List<String> found = jdbcTemplate.queryForList(sql, String.class, keys.toArray());
        return new HashSet<>(found);
    }

    private Map<UUID, UUID> resolveCandidateUsers(List<RecordUsageCommand> cmds) {
        Set<UUID> ids = new LinkedHashSet<>();
        for (var c : cmds) {
            if (c.userId() == null && c.candidateId() != null) ids.add(c.candidateId());
        }
        if (ids.isEmpty()) return Collections.emptyMap();
        return queryUuidPairMap("SELECT id, user_id FROM candidate_profiles WHERE id IN (" + placeholders(ids.size()) + ")", ids);
    }

    private Map<UUID, UUID> resolveJobUsers(List<RecordUsageCommand> cmds) {
        Set<UUID> ids = new LinkedHashSet<>();
        for (var c : cmds) {
            if (c.userId() == null && c.jobId() != null) ids.add(c.jobId());
        }
        if (ids.isEmpty()) return Collections.emptyMap();
        return queryUuidPairMap("SELECT id, created_by FROM jobs WHERE id IN (" + placeholders(ids.size()) + ")", ids);
    }

    private Map<UUID, UUID> resolveRecruiterUsers(List<RecordUsageCommand> cmds) {
        Set<UUID> ids = new LinkedHashSet<>();
        for (var c : cmds) {
            if (c.userId() == null && c.recruiterId() != null) ids.add(c.recruiterId());
        }
        if (ids.isEmpty()) return Collections.emptyMap();
        Map<UUID, UUID> map = new HashMap<>();
        String ph = placeholders(ids.size());
        jdbcTemplate.query("SELECT id FROM users WHERE id IN (" + ph + ")", rs -> {
            UUID uid = rs.getObject("id", UUID.class);
            map.put(uid, uid);
        }, ids.toArray());
        if (map.size() < ids.size()) {
            map.putAll(queryUuidPairMap(
                    "SELECT id, user_id FROM recruiter_profiles WHERE id IN (" + ph + ")", ids));
        }
        return map;
    }

    private Map<String, UUID> resolveSessionUsers(List<RecordUsageCommand> cmds) {
        Set<String> refs = new LinkedHashSet<>();
        for (var c : cmds) {
            if (c.userId() == null && c.sessionRef() != null && !c.sessionRef().isBlank()) {
                refs.add(baseSessionRef(c.sessionRef()));
            }
        }
        if (refs.isEmpty()) return Collections.emptyMap();
        Map<String, UUID> map = new HashMap<>();
        String ph = placeholders(refs.size());
        jdbcTemplate.query("SELECT session_ref, user_id FROM quota_reservations WHERE session_ref IN (" + ph + ")",
                rs -> {
                    map.put(rs.getString("session_ref"), rs.getObject("user_id", UUID.class));
                }, refs.toArray());
        return map;
    }

    private Map<UUID, UUID> queryUuidPairMap(String sql, Set<UUID> ids) {
        Map<UUID, UUID> map = new HashMap<>();
        jdbcTemplate.query(sql, rs -> {
            UUID k = rs.getObject(1, UUID.class);
            UUID v = rs.getObject(2, UUID.class);
            if (k != null && v != null) map.put(k, v);
        }, ids.toArray());
        return map;
    }

    private String placeholders(int count) {
        return String.join(",", Collections.nCopies(count, "?"));
    }

    private String baseSessionRef(String ref) {
        int idx = ref.indexOf(':');
        return idx > 0 ? ref.substring(0, idx) : ref;
    }

    private String serializeMetadata(Map<String, Object> metadataJson) {
        if (metadataJson == null || metadataJson.isEmpty()) return null;
        try {
            return objectMapper.writeValueAsString(metadataJson);
        } catch (Exception e) {
            return null;
        }
    }

    private String trimTo(String s, int maxLen) {
        if (s == null) return null;
        return s.length() > maxLen ? s.substring(0, maxLen) : s;
    }
}
