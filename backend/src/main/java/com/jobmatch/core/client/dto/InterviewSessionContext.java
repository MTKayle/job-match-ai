package com.jobmatch.core.client.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.UUID;

/**
 * Session context passed to Python AI for stateful interview question generation.
 * Contains the full conversation history and identified skill gaps so AI can
 * progressively transition from CV/Project verification to technical deep-dive and skill gap probing.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class InterviewSessionContext {

    @JsonProperty("session_id")
    @JsonAlias({"sessionId", "session_id"})
    private UUID sessionId;

    @JsonProperty("candidate_id")
    @JsonAlias({"candidateId", "candidate_id"})
    private UUID candidateId;

    @JsonProperty("job_id")
    @JsonAlias({"jobId", "job_id"})
    private UUID jobId;

    @JsonProperty("current_question_number")
    @JsonAlias({"currentQuestionNumber", "current_question_number"})
    private int currentQuestionNumber;

    @JsonProperty("max_questions")
    @JsonAlias({"maxQuestions", "max_questions"})
    private Integer maxQuestions;

    @JsonProperty("skill_gap")
    @JsonAlias({"skillGap", "skill_gap"})
    private List<String> skillGap; // Skills required by JD but missing/weak in CV

    @JsonProperty("history")
    @JsonAlias({"history"})
    private List<QaExchange> history; // Full conversation history

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class QaExchange {
        @JsonProperty("question")
        @JsonAlias({"question"})
        private String question;

        @JsonProperty("answer")
        @JsonAlias({"answer"})
        private String answer;

        @JsonProperty("score")
        @JsonAlias({"score"})
        private double score;

        @JsonProperty("question_type")
        @JsonAlias({"questionType", "question_type"})
        private String questionType;
    }
}
