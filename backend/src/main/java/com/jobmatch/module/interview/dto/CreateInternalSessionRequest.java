package com.jobmatch.module.interview.dto;

import com.fasterxml.jackson.annotation.JsonRawValue;
import java.util.UUID;

/**
 * Payload sent to python interview-service POST /internal/sessions.
 */
public record CreateInternalSessionRequest(
        UUID candidateId,
        UUID jobId,
        UUID cvId,
        UUID applicationId,
        String interviewType,
        String idempotencyKey,
        String mode,
        String language,
        Integer maxQuestions,
        @JsonRawValue String snapshotData,
        String voiceProvider
) {
    public CreateInternalSessionRequest(
            UUID candidateId,
            UUID jobId,
            UUID cvId,
            UUID applicationId,
            String interviewType,
            String idempotencyKey,
            String mode,
            String language,
            Integer maxQuestions,
            String snapshotData
    ) {
        this(candidateId, jobId, cvId, applicationId, interviewType, idempotencyKey, mode, language, maxQuestions, snapshotData, "PIPELINE");
    }

    public CreateInternalSessionRequest(
            UUID candidateId,
            UUID jobId,
            UUID cvId,
            String mode,
            String language,
            Integer maxQuestions,
            String snapshotData
    ) {
        this(candidateId, jobId, cvId, null, "PRACTICE", null, mode, language, maxQuestions, snapshotData, "PIPELINE");
    }
}
