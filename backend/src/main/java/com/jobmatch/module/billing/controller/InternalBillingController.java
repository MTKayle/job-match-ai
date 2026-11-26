package com.jobmatch.module.billing.controller;

import com.jobmatch.module.billing.entity.AiUsageLog;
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
 * Internal API cho Python ai-service và interview-service gửi telemetry token thật
 * (usage_metadata + modality details) về Java DB theo cơ chế fire-and-forget bất đồng bộ.
 */
@Tag(name = "Internal Billing", description = "Internal endpoints for exact AI usage telemetry")
@RestController
@RequestMapping("/internal/billing")
@RequiredArgsConstructor
public class InternalBillingController {

    private final AiUsageService aiUsageService;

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
            Map<String, Object> metadataJson
    ) {}

    public record BatchAiUsageReportRequest(
            @NotEmpty List<@Valid AiUsageReportRequest> items
    ) {}

    @Operation(summary = "Record exact AI token/modality usage from internal Python microservices")
    @PostMapping("/ai-usage")
    public ResponseEntity<Map<String, Object>> recordAiUsage(@Valid @RequestBody AiUsageReportRequest request) {
        AiUsageLog saved = aiUsageService.recordUsage(toCommand(request));
        if (saved == null) {
            return ResponseEntity.accepted().body(Map.of("recorded", false));
        }
        return ResponseEntity.ok(Map.of(
                "recorded", true,
                "id", saved.getId(),
                "costUsdMicro", saved.getCostUsdMicro(),
                "costVnd", aiUsageService.usdMicroToVnd(saved.getCostUsdMicro())
        ));
    }

    @Operation(summary = "Record batch AI token/modality usage logs from internal Python microservices")
    @PostMapping("/ai-usage/batch")
    public ResponseEntity<Map<String, Object>> recordAiUsageBatch(@Valid @RequestBody BatchAiUsageReportRequest batch) {
        int recordedCount = 0;
        long totalCostMicro = 0L;
        for (AiUsageReportRequest item : batch.items()) {
            AiUsageLog saved = aiUsageService.recordUsage(toCommand(item));
            if (saved != null) {
                recordedCount++;
                totalCostMicro += saved.getCostUsdMicro();
            }
        }
        return ResponseEntity.ok(Map.of(
                "recordedCount", recordedCount,
                "totalCostUsdMicro", totalCostMicro,
                "totalCostVnd", aiUsageService.usdMicroToVnd(totalCostMicro)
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
                r.metadataJson()
        );
    }
}
