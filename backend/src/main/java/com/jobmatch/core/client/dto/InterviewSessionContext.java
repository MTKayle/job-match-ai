package com.jobmatch.core.client.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.UUID;

/**
 * Session context passed to Python AI for stateful interview question generation.
 * Contains the full conversation history so AI can generate contextually appropriate questions.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class InterviewSessionContext {
    private UUID sessionId;
    private UUID candidateId;
    private UUID jobId;
    private int currentQuestionNumber;
    private int maxQuestions;
    private List<QaExchange> history; // Full conversation history

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class QaExchange {
        private String question;
        private String answer;
        private double score;
        private String questionType;
    }
}
