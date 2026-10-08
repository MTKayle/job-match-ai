package com.jobmatch.core.client.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * Request body sent to Python AI for generating the opening interview question.
 * Includes full CV and JD context + skill gap identified from match computation.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OpeningQuestionRequest {
    private CvAiData cvData;
    private JdAiData jdData;
    private List<String> skillGap;     // Skills required by JD but missing in CV
    private String sessionId;
}
