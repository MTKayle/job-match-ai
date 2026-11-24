package com.jobmatch.module.interview.dto;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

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
        JsonNode finalReport,
        ZonedDateTime completedAt,
        ZonedDateTime createdAt
) {
    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    public InterviewReportResponse(
            UUID sessionId,
            UUID candidateId,
            UUID jobId,
            String jobTitle,
            InterviewSessionStatus status,
            BigDecimal overallScore,
            String finalReportJson,
            ZonedDateTime completedAt,
            ZonedDateTime createdAt
    ) {
        this(
                sessionId,
                candidateId,
                jobId,
                jobTitle,
                status,
                overallScore,
                parseJson(finalReportJson),
                completedAt,
                createdAt
        );
    }

    private static JsonNode parseJson(String json) {
        if (json == null || json.isBlank()) return null;
        try {
            return OBJECT_MAPPER.readTree(json);
        } catch (Exception e) {
            return null;
        }
    }
}
