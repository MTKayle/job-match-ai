package com.jobmatch.core.client.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * Request body sent to Python AI for generating the opening interview question.
 * In a realistic interview workflow, the opening question focuses on verifying
 * the candidate's actual projects, roles, and experience listed in their CV
 * before advancing to technical deep dives and skill gap probing.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OpeningQuestionRequest {

    @JsonProperty("cv_data")
    @JsonAlias({"cvData", "cv_data"})
    private CvAiData cvData;

    @JsonProperty("jd_data")
    @JsonAlias({"jdData", "jd_data"})
    private JdAiData jdData;

    @JsonProperty("skill_gap")
    @JsonAlias({"skillGap", "skill_gap"})
    private List<String> skillGap;     // Optional context: skills lacking in CV vs JD

    @JsonProperty("session_id")
    @JsonAlias({"sessionId", "session_id"})
    private String sessionId;
}
