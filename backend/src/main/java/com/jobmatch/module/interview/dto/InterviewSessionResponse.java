package com.jobmatch.module.interview.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.time.ZonedDateTime;
import java.util.UUID;

/**
 * Response DTO for an InterviewSession.
 * Returned by POST /api/v1/interviews/session and GET /api/v1/interviews/{sessionId}.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record InterviewSessionResponse(
        UUID id,
        UUID candidateId,
        UUID jobId,
        UUID cvId,
        UUID applicationId,
        String interviewType,
        String idempotencyKey,
        InterviewSessionStatus status,
        InterviewMode mode,
        InterviewLanguage language,
        Integer maxQuestions,

        /**
         * Short-lived token for authenticating the Python WebSocket connection.
         * Only included immediately after session creation (while token is fresh).
         * Null in subsequent GET responses.
         */
        String sessionToken,

        /**
         * When the session_token expires.
         * Frontend must connect to Python WebSocket before this time.
         */
        ZonedDateTime tokenExpiresAt,

        BigDecimal overallScore,
        ZonedDateTime startedAt,
        ZonedDateTime completedAt,
        ZonedDateTime createdAt,
        ZonedDateTime updatedAt,
        @JsonProperty("voiceProvider") String voiceProvider
) {
    public InterviewSessionResponse(
            UUID id,
            UUID candidateId,
            UUID jobId,
            UUID cvId,
            UUID applicationId,
            String interviewType,
            String idempotencyKey,
            InterviewSessionStatus status,
            InterviewMode mode,
            InterviewLanguage language,
            Integer maxQuestions,
            String sessionToken,
            ZonedDateTime tokenExpiresAt,
            BigDecimal overallScore,
            ZonedDateTime startedAt,
            ZonedDateTime completedAt,
            ZonedDateTime createdAt,
            ZonedDateTime updatedAt
    ) {
        this(id, candidateId, jobId, cvId, applicationId, interviewType, idempotencyKey, status, mode, language, maxQuestions, sessionToken, tokenExpiresAt, overallScore, startedAt, completedAt, createdAt, updatedAt, "LIVE_S2S");
    }

    public InterviewSessionResponse(
            UUID id,
            UUID candidateId,
            UUID jobId,
            UUID cvId,
            InterviewSessionStatus status,
            InterviewMode mode,
            InterviewLanguage language,
            Integer maxQuestions,
            String sessionToken,
            ZonedDateTime tokenExpiresAt,
            BigDecimal overallScore,
            ZonedDateTime startedAt,
            ZonedDateTime completedAt,
            ZonedDateTime createdAt,
            ZonedDateTime updatedAt
    ) {
        this(id, candidateId, jobId, cvId, null, "PRACTICE", null, status, mode, language, maxQuestions, sessionToken, tokenExpiresAt, overallScore, startedAt, completedAt, createdAt, updatedAt, "LIVE_S2S");
    }

    @JsonProperty("voice_provider")
    public String getVoiceProviderSnake() {
        return voiceProvider != null ? voiceProvider : "LIVE_S2S";
    }

    /**
     * Helper computed field: full relative WebSocket URL with token.
     */
    @JsonProperty("wsUrl")
    public String getWsUrl() {
        if (sessionToken == null || id == null) {
            return null;
        }
        return "/ws/interview/" + id + "?token=" + sessionToken;
    }
}
