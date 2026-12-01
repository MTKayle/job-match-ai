package com.jobmatch.module.billing.controller;

import com.jobmatch.module.billing.service.AiUsageBatchIngestionService;
import com.jobmatch.module.billing.service.AiUsageBatchIngestionService.BatchIngestResult;
import com.jobmatch.module.billing.service.AiUsageService;
import com.jobmatch.module.billing.service.AiUsageService.RecordUsageCommand;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Fallback Internal HTTP Endpoint cho trường hợp Kafka broker offline ở môi trường dev.
 * Cả HTTP fallback lẫn Kafka Consumer đều đi qua AiUsageBatchIngestionService để cập nhật
 * đồng bộ cả ai_usage_logs lẫn 2 bảng Daily Rollup.
 */
@Tag(name = "Internal Billing", description = "Internal endpoints for exact AI usage telemetry")
@RestController
@RequestMapping("/internal/billing")
@RequiredArgsConstructor
public class InternalBillingController {

    private final AiUsageService aiUsageService;
    private final AiUsageBatchIngestionService batchIngestionService;

    public record AiUsageReportRequest(
            UUID userId,
            UUID candidateId,
            UUID jobId,
            UUID recruiterId,
            @NotBlank String featureKey,
            String sessionRef,
            @Min(0) int inputTokens,
            @Min(0) int outputTokens,
            @Min(0) Integer cachedTokens,
            @Min(0) Integer thoughtsTokens,
            @Min(0) Integer audioInputTokens,
            @Min(0) Integer audioOutputTokens,
            @Min(0) Integer toolUseTokens,
            @Min(0) int durationSecs,
            Long costUsdMicro,
            String modelId,
            String tokenSource,
            Map<String, Object> metadataJson,
            String idempotencyKey
    ) {}

    public record BatchAiUsageReportRequest(
            @NotEmpty List<@Valid AiUsageReportRequest> items
    ) {}

    @Operation(summary = "Fallback HTTP ingestion for single AI usage record")
    @PostMapping("/ai-usage")
    public ResponseEntity<Map<String, Object>> recordAiUsage(@Valid @RequestBody AiUsageReportRequest request) {
        BatchIngestResult res = batchIngestionService.ingestBatch(List.of(toCommand(request)));
        if (res.insertedCount() == 0) {
            return ResponseEntity.accepted().body(Map.of("recorded", false));
        }
        return ResponseEntity.ok(Map.of(
                "recorded", true,
                "costUsdMicro", res.totalCostUsdMicro(),
                "costVnd", aiUsageService.usdMicroToVnd(res.totalCostUsdMicro())
        ));
    }

    @Operation(summary = "Fallback HTTP batch ingestion for AI usage telemetry")
    @PostMapping("/ai-usage/batch")
    public ResponseEntity<Map<String, Object>> recordAiUsageBatch(@Valid @RequestBody BatchAiUsageReportRequest batch) {
        List<RecordUsageCommand> commands = batch.items().stream().map(this::toCommand).toList();
        BatchIngestResult res = batchIngestionService.ingestBatch(commands);
        return ResponseEntity.ok(Map.of(
                "recordedCount", res.insertedCount(),
                "totalCostUsdMicro", res.totalCostUsdMicro(),
                "totalCostVnd", aiUsageService.usdMicroToVnd(res.totalCostUsdMicro())
        ));
    }

    private RecordUsageCommand toCommand(AiUsageReportRequest r) {
        return new RecordUsageCommand(
                r.userId(),
                r.candidateId(),
                r.jobId(),
                r.recruiterId(),
                r.featureKey(),
                r.sessionRef(),
                r.inputTokens(),
                r.outputTokens(),
                r.cachedTokens() != null ? r.cachedTokens() : 0,
                r.thoughtsTokens() != null ? r.thoughtsTokens() : 0,
                r.audioInputTokens() != null ? r.audioInputTokens() : 0,
                r.audioOutputTokens() != null ? r.audioOutputTokens() : 0,
                r.toolUseTokens() != null ? r.toolUseTokens() : 0,
                r.durationSecs(),
                r.costUsdMicro(),
                r.modelId(),
                r.tokenSource(),
                r.metadataJson(),
                r.idempotencyKey()
        );
    }
}
