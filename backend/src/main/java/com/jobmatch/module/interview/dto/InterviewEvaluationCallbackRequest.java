package com.jobmatch.module.interview.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Request DTO sent by Python AI Service to Java to record the final
 * evaluation result of a completed interview session.
 *
 * Endpoint: POST /internal/interview/{sessionId}/evaluation
 *       and POST /internal/interview/{sessionId}/completed
 */
public record InterviewEvaluationCallbackRequest(
        UUID candidateId,
        UUID jobId,
        UUID applicationId,

        @NotNull(message = "overallScore is required")
        @DecimalMin(value = "0.0", message = "overallScore must be >= 0.0")
        @DecimalMax(value = "1.0", message = "overallScore must be <= 1.0")
        BigDecimal overallScore,

        @NotNull(message = "finalReport is required")
        String finalReport
) {
    public InterviewEvaluationCallbackRequest(BigDecimal overallScore, String finalReport) {
        this(null, null, null, overallScore, finalReport);
    }
}
