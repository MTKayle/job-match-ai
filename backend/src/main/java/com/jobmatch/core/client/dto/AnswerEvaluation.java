package com.jobmatch.core.client.dto;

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
    private UUID questionId;
    private double score;              // 0.0 to 1.0
    private String feedback;           // Short LLM-generated feedback on the answer
    private String strengthNoted;      // What the candidate did well
    private String improvementArea;    // What could be improved
    private boolean isComplete;        // Whether the session should continue
}
