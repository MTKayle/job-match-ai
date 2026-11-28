package com.jobmatch.module.billing.service;

import com.jobmatch.module.auth.repository.UserRepository;
import com.jobmatch.module.billing.entity.AiModelPricing;
import com.jobmatch.module.billing.entity.AiUsageLog;
import com.jobmatch.module.billing.entity.QuotaReservation;
import com.jobmatch.module.billing.repository.AiModelPricingRepository;
import com.jobmatch.module.billing.repository.AiUsageLogRepository;
import com.jobmatch.module.billing.repository.QuotaReservationRepository;
import com.jobmatch.module.candidate.repository.CandidateProfileRepository;
import com.jobmatch.module.recruitment.repository.JobRepository;
import com.jobmatch.module.recruitment.repository.RecruiterProfileRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/**
 * Service tính toán chi phí Gemini AI theo đơn giá thực tế từng SKU & modality
 * (Text / Audio / Cached / Thinking / Embedding) từ bảng ai_model_pricing,
 * và lưu telemetry bất đồng bộ vào ai_usage_logs.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class AiUsageService {

    public static final String DEFAULT_CHAT_MODEL = "gemini-3.5-flash-lite";
    public static final String DEFAULT_LIVE_MODEL = "gemini-3.8-live";
    public static final String DEFAULT_STT_MODEL = "gemini-3.5-transcribe-live";
    public static final String DEFAULT_EMBEDDING_MODEL = "gemini-embedding-001";

    public record PricingRates(
            long inputMicroPer1M,
            long outputMicroPer1M,
            long audioInputMicroPer1M,
            long audioOutputMicroPer1M,
            long cachedInputMicroPer1M
    ) {}

    private static final Map<String, PricingRates> DEFAULT_RATES = Map.of(
            "gemini-3.5-flash-lite", new PricingRates(300_000L, 2_500_000L, 1_000_000L, 0L, 30_000L),
            "gemini-3.8-live", new PricingRates(750_000L, 4_500_000L, 3_000_000L, 12_000_000L, 0L),
            "gemini-3.5-transcribe-live", new PricingRates(2_000_000L, 12_000_000L, 2_000_000L, 0L, 0L),
            "gemini-3.8-flash", new PricingRates(500_000L, 3_000_000L, 1_000_000L, 0L, 50_000L),
            "gemini-3.6-flash", new PricingRates(500_000L, 3_000_000L, 1_000_000L, 0L, 50_000L),
            "gemini-3.1-flash-lite", new PricingRates(250_000L, 1_500_000L, 0L, 0L, 25_000L),
            "gemini-embedding-001", new PricingRates(150_000L, 0L, 0L, 0L, 0L)
    );

    @Value("${billing.usd-to-vnd-rate:25400}")
    private long usdToVndRate;

    private final AiUsageLogRepository aiUsageLogRepository;

    @Autowired(required = false)
    private AiModelPricingRepository pricingRepository;

    @Autowired(required = false)
    private QuotaReservationRepository reservationRepository;

    @Autowired(required = false)
    private CandidateProfileRepository candidateProfileRepository;

    @Autowired(required = false)
    private JobRepository jobRepository;

    @Autowired(required = false)
    private RecruiterProfileRepository recruiterProfileRepository;

    @Autowired(required = false)
    private UserRepository userRepository;

    public record RecordUsageCommand(
            UUID userId,
            UUID candidateId,
            UUID jobId,
            UUID recruiterId,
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
            Long overrideCostUsdMicro,
            String modelId,
            String tokenSource,
            Map<String, Object> metadataJson,
            String idempotencyKey
    ) {
        public RecordUsageCommand(
                UUID userId, UUID candidateId, UUID jobId, UUID recruiterId,
                String featureKey, String sessionRef,
                int inputTokens, int outputTokens, int cachedTokens, int thoughtsTokens,
                int audioInputTokens, int audioOutputTokens, int toolUseTokens,
                int durationSecs, Long overrideCostUsdMicro, String modelId,
                String tokenSource, Map<String, Object> metadataJson
        ) {
            this(userId, candidateId, jobId, recruiterId, featureKey, sessionRef,
                    inputTokens, outputTokens, cachedTokens, thoughtsTokens,
                    audioInputTokens, audioOutputTokens, toolUseTokens,
                    durationSecs, overrideCostUsdMicro, modelId, tokenSource, metadataJson, null);
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public AiUsageLog recordUsage(RecordUsageCommand cmd) {
        if (cmd == null || cmd.featureKey() == null || cmd.featureKey().isBlank()) {
            return null;
        }
        try {
            UUID resolvedUserId = resolveUserId(
                    cmd.userId(), cmd.candidateId(), cmd.jobId(), cmd.recruiterId(), cmd.sessionRef()
            );

            int safeIn = Math.max(0, cmd.inputTokens());
            int safeOut = Math.max(0, cmd.outputTokens());
            int safeCached = Math.max(0, cmd.cachedTokens());
            int safeThoughts = Math.max(0, cmd.thoughtsTokens());
            int safeAudioIn = Math.max(0, cmd.audioInputTokens());
            int safeAudioOut = Math.max(0, cmd.audioOutputTokens());
            int safeToolUse = Math.max(0, cmd.toolUseTokens());
            int safeDur = Math.max(0, cmd.durationSecs());

            String effectiveModel = (cmd.modelId() != null && !cmd.modelId().isBlank())
                    ? cmd.modelId().trim().toLowerCase(Locale.ROOT)
                    : DEFAULT_CHAT_MODEL;

            String effectiveTokenSource = (cmd.tokenSource() != null && !cmd.tokenSource().isBlank())
                    ? trimTo(cmd.tokenSource().trim().toUpperCase(Locale.ROOT), 20)
                    : "EXACT";

            long costMicro = cmd.overrideCostUsdMicro() != null && cmd.overrideCostUsdMicro() >= 0
                    ? cmd.overrideCostUsdMicro()
                    : calculateModalityCostUsdMicro(
                            effectiveModel, safeIn, safeOut, safeCached, safeThoughts,
                            safeAudioIn, safeAudioOut, safeToolUse, safeDur, effectiveTokenSource
                    );

            AiUsageLog entry = new AiUsageLog();
            entry.setUserId(resolvedUserId);
            entry.setFeatureKey(cmd.featureKey().trim().toUpperCase(Locale.ROOT));
            entry.setSessionRef(trimTo(cmd.sessionRef(), 100));
            entry.setInputTokens(safeIn);
            entry.setOutputTokens(safeOut);
            entry.setCachedTokens(safeCached);
            entry.setThoughtsTokens(safeThoughts);
            entry.setAudioInputTokens(safeAudioIn);
            entry.setAudioOutputTokens(safeAudioOut);
            entry.setToolUseTokens(safeToolUse);
            entry.setDurationSecs(safeDur);
            entry.setCostUsdMicro(costMicro);
            entry.setModelId(trimTo(effectiveModel, 100));
            entry.setTokenSource(effectiveTokenSource);
            entry.setMetadataJson(cmd.metadataJson());
            entry.setIdempotencyKey(trimTo(cmd.idempotencyKey(), 120));

            return aiUsageLogRepository.save(entry);
        } catch (Exception ex) {
            log.warn("Failed to record AI usage log (feature={}, userId={}): {}",
                    cmd.featureKey(), cmd.userId(), ex.getMessage());
            return null;
        }
    }

    /**
     * Legacy signature kept for internal unit tests / backwards-compatible callers.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public AiUsageLog recordUsage(
            UUID userId,
            String featureKey,
            String sessionRef,
            int inputTokens,
            int outputTokens,
            int durationSecs,
            Long overrideCostUsdMicro,
            String modelId
    ) {
        return recordUsage(new RecordUsageCommand(
                userId, null, null, null, featureKey, sessionRef,
                inputTokens, outputTokens, 0, 0, 0, 0, 0,
                durationSecs, overrideCostUsdMicro, modelId, "EXACT", null
        ));
    }

    /**
     * Tính chi phí chính xác theo micro-USD dựa trên cấu hình ai_model_pricing và breakdown modality.
     * - Text/Non-cached input = max(0, inputTokens - cachedTokens - audioInputTokens) + toolUseTokens
     * - Cached input = min(cachedTokens, inputTokens)
     * - Audio input = audioInputTokens (hoặc ước lượng 25 tokens/giây nếu audioInputTokens == 0 nhưng durationSecs > 0 trên model live/stt)
     * - Text output + thoughts = max(0, outputTokens - audioOutputTokens) + thoughtsTokens
     * - Audio output = audioOutputTokens
     */
    public long calculateModalityCostUsdMicro(
            String modelId,
            int inputTokens,
            int outputTokens,
            int cachedTokens,
            int thoughtsTokens,
            int audioInputTokens,
            int audioOutputTokens,
            int toolUseTokens,
            int durationSecs
    ) {
        return calculateModalityCostUsdMicro(
                modelId, inputTokens, outputTokens, cachedTokens, thoughtsTokens,
                audioInputTokens, audioOutputTokens, toolUseTokens, durationSecs, "EXACT"
        );
    }

    public long calculateModalityCostUsdMicro(
            String modelId,
            int inputTokens,
            int outputTokens,
            int cachedTokens,
            int thoughtsTokens,
            int audioInputTokens,
            int audioOutputTokens,
            int toolUseTokens,
            int durationSecs,
            String tokenSource
    ) {
        PricingRates rates = resolvePricingRates(modelId);
        String normalized = modelId != null ? modelId.toLowerCase(Locale.ROOT) : DEFAULT_CHAT_MODEL;

        int effectiveCached = Math.min(cachedTokens, Math.max(0, inputTokens));
        int effectiveAudioIn = audioInputTokens;
        boolean allowAudioDurationFallback = !"EXACT".equalsIgnoreCase(tokenSource) && inputTokens == 0;
        if (allowAudioDurationFallback && effectiveAudioIn == 0 && durationSecs > 0
                && (normalized.contains("live") || normalized.contains("transcribe"))) {
            effectiveAudioIn = durationSecs * 25;
        }

        int textInputTokens = Math.max(0, inputTokens - effectiveCached - audioInputTokens) + Math.max(0, toolUseTokens);
        int textOutputTokens = Math.max(0, outputTokens - audioOutputTokens) + Math.max(0, thoughtsTokens);

        long audioInRate = rates.audioInputMicroPer1M() > 0 ? rates.audioInputMicroPer1M() : rates.inputMicroPer1M();
        long audioOutRate = rates.audioOutputMicroPer1M() > 0 ? rates.audioOutputMicroPer1M() : rates.outputMicroPer1M();

        double totalMicro =
                (textInputTokens * (double) rates.inputMicroPer1M()
                        + effectiveCached * (double) rates.cachedInputMicroPer1M()
                        + effectiveAudioIn * (double) audioInRate
                        + textOutputTokens * (double) rates.outputMicroPer1M()
                        + audioOutputTokens * (double) audioOutRate) / 1_000_000.0;

        long rounded = Math.round(totalMicro);
        boolean hasUsage = inputTokens > 0 || outputTokens > 0 || thoughtsTokens > 0
                || effectiveAudioIn > 0 || audioOutputTokens > 0 || durationSecs > 0;
        return hasUsage ? Math.max(1L, rounded) : 0L;
    }

    public long calculateCostUsdMicro(String modelId, int inputTokens, int outputTokens, int durationSecs) {
        return calculateModalityCostUsdMicro(modelId, inputTokens, outputTokens, 0, 0, 0, 0, 0, durationSecs);
    }

    /**
     * Load toàn bộ bảng giá từ DB 1 lần cho một batch ingestion để tránh N+1 query.
     */
    public Map<String, PricingRates> loadPricingRatesMap() {
        Map<String, PricingRates> map = new HashMap<>(DEFAULT_RATES);
        if (pricingRepository != null) {
            for (AiModelPricing p : pricingRepository.findAll()) {
                if (p.getModelId() != null) {
                    map.put(p.getModelId().trim().toLowerCase(Locale.ROOT), new PricingRates(
                            p.getInputMicroPer1m(),
                            p.getOutputMicroPer1m(),
                            p.getAudioInputMicroPer1m(),
                            p.getAudioOutputMicroPer1m(),
                            p.getCachedInputMicroPer1m()
                    ));
                }
            }
        }
        return map;
    }

    public long calculateModalityCostUsdMicroWithCache(
            Map<String, PricingRates> cache,
            String modelId,
            int inputTokens,
            int outputTokens,
            int cachedTokens,
            int thoughtsTokens,
            int audioInputTokens,
            int audioOutputTokens,
            int toolUseTokens,
            int durationSecs,
            String tokenSource
    ) {
        PricingRates rates = resolvePricingRatesFromMap(cache, modelId);
        return computeCostFromRates(rates, modelId, inputTokens, outputTokens, cachedTokens,
                thoughtsTokens, audioInputTokens, audioOutputTokens, toolUseTokens, durationSecs, tokenSource);
    }

    private PricingRates resolvePricingRatesFromMap(Map<String, PricingRates> cache, String modelId) {
        String key = modelId != null ? modelId.trim().toLowerCase(Locale.ROOT) : DEFAULT_CHAT_MODEL;
        PricingRates exact = cache.get(key);
        if (exact != null) return exact;
        if (key.contains("transcribe")) return cache.getOrDefault(DEFAULT_STT_MODEL, DEFAULT_RATES.get(DEFAULT_STT_MODEL));
        if (key.contains("live")) return cache.getOrDefault(DEFAULT_LIVE_MODEL, DEFAULT_RATES.get(DEFAULT_LIVE_MODEL));
        if (key.contains("embedding")) return cache.getOrDefault(DEFAULT_EMBEDDING_MODEL, DEFAULT_RATES.get(DEFAULT_EMBEDDING_MODEL));
        if (key.contains("3.8-flash") || key.contains("3.6-flash")) {
            return cache.getOrDefault("gemini-3.8-flash", DEFAULT_RATES.get("gemini-3.8-flash"));
        }
        if (key.contains("pro")) return new PricingRates(1_250_000L, 5_000_000L, 1_250_000L, 0L, 312_500L);
        return cache.getOrDefault(DEFAULT_CHAT_MODEL, DEFAULT_RATES.get(DEFAULT_CHAT_MODEL));
    }

    private long computeCostFromRates(
            PricingRates rates,
            String modelId,
            int inputTokens,
            int outputTokens,
            int cachedTokens,
            int thoughtsTokens,
            int audioInputTokens,
            int audioOutputTokens,
            int toolUseTokens,
            int durationSecs,
            String tokenSource
    ) {
        String normalized = modelId != null ? modelId.toLowerCase(Locale.ROOT) : DEFAULT_CHAT_MODEL;
        int effectiveCached = Math.min(cachedTokens, Math.max(0, inputTokens));
        int effectiveAudioIn = audioInputTokens;
        boolean allowAudioDurationFallback = !"EXACT".equalsIgnoreCase(tokenSource) && inputTokens == 0;
        if (allowAudioDurationFallback && effectiveAudioIn == 0 && durationSecs > 0
                && (normalized.contains("live") || normalized.contains("transcribe"))) {
            effectiveAudioIn = durationSecs * 25;
        }

        int textInputTokens = Math.max(0, inputTokens - effectiveCached - audioInputTokens) + Math.max(0, toolUseTokens);
        int textOutputTokens = Math.max(0, outputTokens - audioOutputTokens) + Math.max(0, thoughtsTokens);

        long audioInRate = rates.audioInputMicroPer1M() > 0 ? rates.audioInputMicroPer1M() : rates.inputMicroPer1M();
        long audioOutRate = rates.audioOutputMicroPer1M() > 0 ? rates.audioOutputMicroPer1M() : rates.outputMicroPer1M();

        double totalMicro =
                (textInputTokens * (double) rates.inputMicroPer1M()
                        + effectiveCached * (double) rates.cachedInputMicroPer1M()
                        + effectiveAudioIn * (double) audioInRate
                        + textOutputTokens * (double) rates.outputMicroPer1M()
                        + audioOutputTokens * (double) audioOutRate) / 1_000_000.0;

        long rounded = Math.round(totalMicro);
        boolean hasUsage = inputTokens > 0 || outputTokens > 0 || thoughtsTokens > 0
                || effectiveAudioIn > 0 || audioOutputTokens > 0 || durationSecs > 0;
        return hasUsage ? Math.max(1L, rounded) : 0L;
    }

    private PricingRates resolvePricingRates(String modelId) {
        String key = modelId != null ? modelId.trim().toLowerCase(Locale.ROOT) : DEFAULT_CHAT_MODEL;
        if (pricingRepository != null) {
            Optional<AiModelPricing> dbOpt = pricingRepository.findById(key);
            if (dbOpt.isPresent()) {
                AiModelPricing p = dbOpt.get();
                return new PricingRates(
                        p.getInputMicroPer1m(),
                        p.getOutputMicroPer1m(),
                        p.getAudioInputMicroPer1m(),
                        p.getAudioOutputMicroPer1m(),
                        p.getCachedInputMicroPer1m()
                );
            }
        }
        PricingRates exact = DEFAULT_RATES.get(key);
        if (exact != null) return exact;

        if (key.contains("transcribe")) return DEFAULT_RATES.get(DEFAULT_STT_MODEL);
        if (key.contains("live")) return DEFAULT_RATES.get(DEFAULT_LIVE_MODEL);
        if (key.contains("embedding")) return DEFAULT_RATES.get(DEFAULT_EMBEDDING_MODEL);
        if (key.contains("3.8-flash") || key.contains("3.6-flash")) return DEFAULT_RATES.get("gemini-3.8-flash");
        if (key.contains("pro")) return new PricingRates(1_250_000L, 5_000_000L, 1_250_000L, 0L, 312_500L);
        return DEFAULT_RATES.get(DEFAULT_CHAT_MODEL);
    }

    private UUID resolveUserId(UUID userId, UUID candidateId, UUID jobId, UUID recruiterId, String sessionRef) {
        if (userId != null) {
            return userId;
        }
        if (recruiterId != null) {
            if (userRepository != null && userRepository.existsById(recruiterId)) {
                return recruiterId;
            }
            if (recruiterProfileRepository != null) {
                Optional<UUID> resolved = recruiterProfileRepository.findById(recruiterId)
                        .map(rp -> rp.getUser() != null ? rp.getUser().getId() : null);
                if (resolved.isPresent()) return resolved.get();
            }
        }
        if (candidateId != null && candidateProfileRepository != null) {
            Optional<UUID> resolved = candidateProfileRepository.findById(candidateId)
                    .map(c -> c.getUser() != null ? c.getUser().getId() : null);
            if (resolved.isPresent()) return resolved.get();
        }
        if (sessionRef != null && !sessionRef.isBlank() && reservationRepository != null) {
            String baseSessionRef = sessionRef.contains(":") ? sessionRef.substring(0, sessionRef.indexOf(':')) : sessionRef;
            Optional<UUID> resolved = reservationRepository.findBySessionRef(baseSessionRef)
                    .map(QuotaReservation::getUserId);
            if (resolved.isPresent()) return resolved.get();
        }
        if (jobId != null && jobRepository != null) {
            Optional<UUID> resolved = jobRepository.findById(jobId)
                    .map(j -> j.getCreatedBy() != null ? j.getCreatedBy().getId() : null);
            if (resolved.isPresent()) return resolved.get();
        }
        return null;
    }

    public long getUsdToVndRate() {
        return usdToVndRate > 0 ? usdToVndRate : 25_400L;
    }

    public long usdMicroToVnd(long costUsdMicro) {
        return Math.round((costUsdMicro / 1_000_000.0) * getUsdToVndRate());
    }

    private String trimTo(String s, int maxLen) {
        if (s == null) return null;
        return s.length() > maxLen ? s.substring(0, maxLen) : s;
    }
}
