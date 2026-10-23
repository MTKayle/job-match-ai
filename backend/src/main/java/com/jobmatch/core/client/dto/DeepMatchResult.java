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
 * Result of a Deep Match computation (Vector Similarity + Gemini LLM analysis).
 * Contains deep scores, detailed explanation, identified skill gaps, and strengths.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DeepMatchResult {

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

    @JsonProperty("explanation")
    @JsonAlias({"explanation"})
    private String explanation;

    @JsonProperty("skill_gap")
    @JsonAlias({"skillGap", "skill_gap"})
    private List<String> skillGap;

    @JsonProperty("strengths")
    @JsonAlias({"strengths"})
    private List<String> strengths;
}
