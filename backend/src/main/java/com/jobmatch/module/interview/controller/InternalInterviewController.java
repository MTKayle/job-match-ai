package com.jobmatch.module.interview.controller;

import com.jobmatch.module.interview.dto.InterviewEvaluationCallbackRequest;
import com.jobmatch.module.interview.dto.InterviewSessionStatus;
import com.jobmatch.module.interview.service.InterviewService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

/**
 * Internal REST endpoints for interview orchestration.
 * Protected by X-Internal-Key header (InternalApiAuthenticationFilter).
 * Called by Python interview-service.
 */
@Tag(name = "Internal Interview", description = "Internal interview orchestration endpoints")
@RestController
@RequestMapping("/internal/interview")
@RequiredArgsConstructor
public class InternalInterviewController {

    private final InterviewService interviewService;

    @Operation(summary = "Record post-interview evaluation report from Python AI")
    @PostMapping("/{sessionId}/evaluation")
    public ResponseEntity<Map<String, String>> recordEvaluation(
            @PathVariable UUID sessionId,
            @Valid @RequestBody InterviewEvaluationCallbackRequest request
    ) {
        interviewService.recordEvaluation(sessionId, request);
        return ResponseEntity.ok(Map.of("status", "SUCCESS", "message", "Evaluation recorded successfully"));
    }

    @Operation(summary = "Record interview completion from Python AI")
    @PostMapping("/{sessionId}/completed")
    public ResponseEntity<Map<String, String>> recordCompleted(
            @PathVariable UUID sessionId,
            @Valid @RequestBody InterviewEvaluationCallbackRequest request
    ) {
        interviewService.recordEvaluation(sessionId, request);
        return ResponseEntity.ok(Map.of("status", "SUCCESS", "message", "Completion recorded successfully"));
    }

    @Operation(summary = "Update interview session status from Python AI")
    @PostMapping("/{sessionId}/status")
    public ResponseEntity<Map<String, String>> updateStatus(
            @PathVariable UUID sessionId,
            @RequestParam InterviewSessionStatus status,
            @RequestParam(required = false) Integer turnCount
    ) {
        if (turnCount == null) {
            interviewService.updateStatus(sessionId, status);
        } else {
            interviewService.updateStatus(sessionId, status, turnCount);
        }
        return ResponseEntity.ok(Map.of("status", "SUCCESS", "message", "Status updated to " + status));
    }
}
