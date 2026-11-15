package com.jobmatch.module.interview.dto;

import com.fasterxml.jackson.annotation.JsonRawValue;

import java.math.BigDecimal;
import java.time.ZonedDateTime;
import java.util.UUID;

/**
 * Response DTO for detailed post-interview evaluation report.
 * GET /api/v1/interviews/{sessionId}/report
 */
public record InterviewReportResponse(
        UUID sessionId,
        UUID candidateId,
        UUID jobId,
        String jobTitle,
        InterviewSessionStatus status,
        BigDecimal overallScore,

        @JsonRawValue
        String finalReport,

        ZonedDateTime completedAt,
        ZonedDateTime createdAt
) {}
