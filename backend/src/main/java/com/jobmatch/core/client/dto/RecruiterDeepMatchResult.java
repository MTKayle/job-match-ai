package com.jobmatch.core.client.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Result of B2B Recruiter Vetting & Risk Assessment Deep Match.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RecruiterDeepMatchResult {

    private UUID id;

    @JsonProperty("recruiter_id")
    @JsonAlias({"recruiterId", "recruiter_id"})
    private UUID recruiterId;

    @JsonProperty("application_id")
    @JsonAlias({"applicationId", "application_id"})
    private UUID applicationId;

    @JsonProperty("job_id")
    @JsonAlias({"jobId", "job_id"})
    private UUID jobId;

    @JsonProperty("cv_id")
    @JsonAlias({"cvId", "cv_id"})
    private UUID cvId;

    @JsonProperty("jd_version")
    @JsonAlias({"jdVersion", "jd_version"})
    private Integer jdVersion;

    @JsonProperty("hiring_recommendation")
    @JsonAlias({"hiringRecommendation", "hiring_recommendation"})
    private String hiringRecommendation;

    @JsonProperty("risk_analysis")
    @JsonAlias({"riskAnalysis", "risk_analysis"})
    private Map<String, Object> riskAnalysis;

    @JsonProperty("technical_fit_summary")
    @JsonAlias({"technicalFitSummary", "technical_fit_summary"})
    private String technicalFitSummary;

    @JsonProperty("suggested_interview_questions")
    @JsonAlias({"suggestedInterviewQuestions", "suggested_interview_questions"})
    private List<Map<String, Object>> suggestedInterviewQuestions;

    @JsonProperty("is_stale")
    @JsonAlias({"isStale", "is_stale"})
    private Boolean isStale;

    private Boolean cached;
}
