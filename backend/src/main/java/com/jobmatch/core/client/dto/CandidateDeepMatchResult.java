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
 * Result of B2C Candidate Career Coaching Deep Match.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CandidateDeepMatchResult {

    private UUID id;

    @JsonProperty("candidate_id")
    @JsonAlias({"candidateId", "candidate_id"})
    private UUID candidateId;

    @JsonProperty("cv_id")
    @JsonAlias({"cvId", "cv_id"})
    private UUID cvId;

    @JsonProperty("job_id")
    @JsonAlias({"jobId", "job_id"})
    private UUID jobId;

    @JsonProperty("jd_version")
    @JsonAlias({"jdVersion", "jd_version"})
    private Integer jdVersion;

    @JsonProperty("match_score")
    @JsonAlias({"matchScore", "match_score"})
    private BigDecimal matchScore;

    @JsonProperty("strengths")
    private List<String> strengths;

    @JsonProperty("skill_gaps")
    @JsonAlias({"skillGaps", "skill_gaps"})
    private List<String> skillGaps;

    @JsonProperty("cv_customization_tips")
    @JsonAlias({"cvCustomizationTips", "cv_customization_tips"})
    private List<String> cvCustomizationTips;

    @JsonProperty("interview_talking_points")
    @JsonAlias({"interviewTalkingPoints", "interview_talking_points"})
    private List<String> interviewTalkingPoints;

    private Boolean cached;

    // Dual camelCase getters for seamless frontend consumption
    @JsonProperty("skillGaps")
    public List<String> getSkillGapsCamelCase() {
        return skillGaps;
    }

    @JsonProperty("matchScore")
    public BigDecimal getMatchScoreCamelCase() {
        return matchScore;
    }

    @JsonProperty("candidateId")
    public UUID getCandidateIdCamelCase() {
        return candidateId;
    }

    @JsonProperty("cvId")
    public UUID getCvIdCamelCase() {
        return cvId;
    }

    @JsonProperty("jobId")
    public UUID getJobIdCamelCase() {
        return jobId;
    }

    @JsonProperty("jdVersion")
    public Integer getJdVersionCamelCase() {
        return jdVersion;
    }

    @JsonProperty("cvCustomizationTips")
    public List<String> getCvCustomizationTipsCamelCase() {
        return cvCustomizationTips;
    }

    @JsonProperty("interviewTalkingPoints")
    public List<String> getInterviewTalkingPointsCamelCase() {
        return interviewTalkingPoints;
    }

    @JsonProperty("interviewTips")
    public List<String> getInterviewTipsCamelCase() {
        return interviewTalkingPoints;
    }
}
