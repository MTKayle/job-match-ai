package com.jobmatch.module.application.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MatchResultResponse {
    private UUID id;
    private UUID candidateId;
    private UUID jobId;
    private BigDecimal overallScore;
    private BigDecimal skillScore;
    private BigDecimal experienceScore;
    private BigDecimal educationScore;
    @JsonProperty("education_status")
    @JsonAlias({"educationStatus", "education_status"})
    private String educationStatus;
    private String explanation;

    @JsonProperty("matched_skills")
    @JsonAlias({"matchedSkills", "matched_skills"})
    private List<String> matchedSkills;

    @JsonProperty("missing_skills")
    @JsonAlias({"missingSkills", "missing_skills"})
    private List<String> missingSkills;

    private ZonedDateTime createdAt;
}
