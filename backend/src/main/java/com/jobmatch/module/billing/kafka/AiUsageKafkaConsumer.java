package com.jobmatch.module.billing.kafka;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.jobmatch.core.event.KafkaTopics;
import com.jobmatch.module.billing.service.AiUsageBatchIngestionService;
import com.jobmatch.module.billing.service.AiUsageService.RecordUsageCommand;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.support.Acknowledgment;
import org.springframework.stereotype.Component;

import java.util.*;

@Component
@RequiredArgsConstructor
@Slf4j
public class AiUsageKafkaConsumer {

    private final AiUsageBatchIngestionService ingestionService;
    private final ObjectMapper objectMapper;

    public record KafkaAiUsageItem(
            @JsonAlias("user_id") UUID userId,
            @JsonAlias("candidate_id") UUID candidateId,
            @JsonAlias("job_id") UUID jobId,
            @JsonAlias("recruiter_id") UUID recruiterId,
            @JsonAlias("feature_key") String featureKey,
            @JsonAlias("session_ref") String sessionRef,
            @JsonAlias("input_tokens") Integer inputTokens,
            @JsonAlias("output_tokens") Integer outputTokens,
            @JsonAlias("cached_tokens") Integer cachedTokens,
            @JsonAlias("thoughts_tokens") Integer thoughtsTokens,
            @JsonAlias("audio_input_tokens") Integer audioInputTokens,
            @JsonAlias("audio_output_tokens") Integer audioOutputTokens,
            @JsonAlias("tool_use_tokens") Integer toolUseTokens,
            @JsonAlias("duration_secs") Integer durationSecs,
            @JsonAlias("cost_usd_micro") Long costUsdMicro,
            @JsonAlias("model_id") String modelId,
            @JsonAlias("token_source") String tokenSource,
            @JsonAlias("metadata_json") Map<String, Object> metadataJson,
            @JsonAlias("idempotency_key") String idempotencyKey
    ) {}

    @KafkaListener(
            topics = KafkaTopics.AI_USAGE_EVENTS,
            groupId = "jobmatch-ai-usage-batch-consumer",
            containerFactory = "aiUsageBatchListenerFactory"
    )
    public void onAiUsageBatch(List<String> messages, Acknowledgment ack) {
        if (messages == null || messages.isEmpty()) {
            ack.acknowledge();
            return;
        }

        List<RecordUsageCommand> commands = new ArrayList<>(messages.size());
        for (String raw : messages) {
            if (raw == null || raw.isBlank()) continue;
            try {
                JsonNode root = objectMapper.readTree(raw);
                JsonNode itemsNode = root.get("items");
                if (itemsNode != null && itemsNode.isArray()) {
                    for (JsonNode itemNode : itemsNode) {
                        KafkaAiUsageItem item = objectMapper.treeToValue(itemNode, KafkaAiUsageItem.class);
                        if (item != null && item.featureKey() != null && !item.featureKey().isBlank()) {
                            commands.add(toCommand(item));
                        }
                    }
                } else {
                    KafkaAiUsageItem item = objectMapper.treeToValue(root, KafkaAiUsageItem.class);
                    if (item != null && item.featureKey() != null && !item.featureKey().isBlank()) {
                        commands.add(toCommand(item));
                    }
                }
            } catch (Exception parseEx) {
                log.warn("[AI-USAGE-KAFKA] Skipping malformed telemetry payload: {}", parseEx.getMessage());
            }
        }

        if (!commands.isEmpty()) {
            ingestionService.ingestBatch(commands);
        }
        ack.acknowledge();
    }

    private RecordUsageCommand toCommand(KafkaAiUsageItem r) {
        return new RecordUsageCommand(
                r.userId(),
                r.candidateId(),
                r.jobId(),
                r.recruiterId(),
                r.featureKey(),
                r.sessionRef(),
                r.inputTokens() != null ? r.inputTokens() : 0,
                r.outputTokens() != null ? r.outputTokens() : 0,
                r.cachedTokens() != null ? r.cachedTokens() : 0,
                r.thoughtsTokens() != null ? r.thoughtsTokens() : 0,
                r.audioInputTokens() != null ? r.audioInputTokens() : 0,
                r.audioOutputTokens() != null ? r.audioOutputTokens() : 0,
                r.toolUseTokens() != null ? r.toolUseTokens() : 0,
                r.durationSecs() != null ? r.durationSecs() : 0,
                r.costUsdMicro(),
                r.modelId(),
                r.tokenSource(),
                r.metadataJson(),
                r.idempotencyKey()
        );
    }
}
