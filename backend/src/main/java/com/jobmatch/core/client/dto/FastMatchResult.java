package com.jobmatch.core.client.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/**
 * Result of a Fast Match computation (Vector Similarity + Business Rules, no LLM).
 * Provides rapid matching scores (<100ms) for Job List / Job Detail displays.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class FastMatchResult {

    @JsonProperty("candidate_id")
    @JsonAlias({"candidateId", "candidate_id"})
    private UUID candidateId;

    @JsonProperty("job_id")
    @JsonAlias({"jobId", "job_id"})
    private UUID jobId;

    @JsonProperty("overall_score")
    @JsonAlias({"overallScore", "overall_score"})
    private BigDecimal overallScore;

    @JsonProperty("skill_score")
    @JsonAlias({"skillScore", "skill_score"})
    private BigDecimal skillScore;

    @JsonProperty("experience_score")
    @JsonAlias({"experienceScore", "experience_score"})
    private BigDecimal experienceScore;

    @JsonProperty("education_score")
    @JsonAlias({"educationScore", "education_score"})
    private BigDecimal educationScore;

    @JsonProperty("education_status")
    @JsonAlias({"educationStatus", "education_status"})
    private String educationStatus;

    @JsonProperty("explanation")
    private String explanation;

    @JsonProperty("matched_skills")
    @JsonAlias({"matchedSkills", "matched_skills"})
    private List<String> matchedSkills;

    @JsonProperty("missing_skills")
    @JsonAlias({"missingSkills", "missing_skills"})
    private List<String> missingSkills;
}
