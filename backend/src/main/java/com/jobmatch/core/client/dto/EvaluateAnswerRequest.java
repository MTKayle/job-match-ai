package com.jobmatch.core.client.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Request body sent to Python AI for evaluating a candidate's answer.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class EvaluateAnswerRequest {
    private InterviewQuestion question;
    private String answer;
    private InterviewSessionContext sessionContext;
}
