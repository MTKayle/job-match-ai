package com.jobmatch.module.interview.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.util.UUID;

/**
 * Request DTO for creating a new interview session.
 * POST /api/v1/interviews/session
 */
public record CreateInterviewSessionRequest(
        @NotNull(message = "jobId is required")
        UUID jobId,

        /**
         * Optional CV to use for this interview session.
         * If specified, this CV is validated against candidate ownership.
         * If null and candidate has already applied to this job, the applied CV is used.
         * If null and candidate has not applied, or withoutCv is true, practice is based purely on JD requirements.
         */
        UUID cvId,

        /**
         * If true, candidate explicitly chooses to practice based purely on JD without verifying CV.
         */
        Boolean withoutCv,

        /**
         * Optional client-generated idempotency key to prevent double creation on retries.
         */
        String idempotencyKey,

        /**
         * Interview mode: TEXT (default) or VOICE.
         * TEXT mode is used for logic testing; VOICE mode uses Gemini Live S2S.
         */
        InterviewMode mode,

        /**
         * Interview language: vi, en, or flexible (default).
         */
        InterviewLanguage language,

        /**
         * Maximum number of main questions.
         * Must be between 3 and 10. Default: 5.
         */
        @Min(value = 3, message = "maxQuestions must be at least 3")
        @Max(value = 10, message = "maxQuestions must be at most 10")
        Integer maxQuestions,

        /**
         * Voice provider: LIVE_S2S (default, Gemini Live S2S) or PIPELINE (Cascaded STT -> LLM -> TTS).
         */
        String voiceProvider
) {
    public CreateInterviewSessionRequest {
        if (withoutCv == null) withoutCv = false;
        if (mode == null) mode = InterviewMode.TEXT;
        if (language == null) language = InterviewLanguage.flexible;
        if (maxQuestions == null) maxQuestions = 5;
        if (voiceProvider == null || voiceProvider.isBlank()) voiceProvider = "LIVE_S2S";
    }

    public CreateInterviewSessionRequest(
            UUID jobId,
            UUID cvId,
            Boolean withoutCv,
            String idempotencyKey,
            InterviewMode mode,
            InterviewLanguage language,
            Integer maxQuestions
    ) {
        this(jobId, cvId, withoutCv, idempotencyKey, mode, language, maxQuestions, "LIVE_S2S");
    }

    public CreateInterviewSessionRequest(UUID jobId, UUID cvId, InterviewMode mode, InterviewLanguage language, Integer maxQuestions) {
        this(jobId, cvId, false, null, mode, language, maxQuestions, "LIVE_S2S");
    }
}
