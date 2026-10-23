package com.jobmatch.core.client.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

/**
 * Evaluation result from Python AI after assessing a candidate's answer.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AnswerEvaluation {

    @JsonProperty("question_id")
    @JsonAlias({"questionId", "question_id"})
    private UUID questionId;

    @JsonProperty("score")
    @JsonAlias({"score"})
    private double score;              // 0.0 to 1.0

    @JsonProperty("feedback")
    @JsonAlias({"feedback"})
    private String feedback;           // Short LLM-generated feedback on the answer

    @JsonProperty("strength_noted")
    @JsonAlias({"strengthNoted", "strength_noted"})
    private String strengthNoted;      // What the candidate did well

    @JsonProperty("improvement_area")
    @JsonAlias({"improvementArea", "improvement_area"})
    private String improvementArea;    // What could be improved

    @JsonProperty("is_complete")
    @JsonAlias({"isComplete", "is_complete"})
    private boolean isComplete;        // Whether the session should continue
}
