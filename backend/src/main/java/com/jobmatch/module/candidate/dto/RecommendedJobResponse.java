package com.jobmatch.module.candidate.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RecommendedJobResponse {

    private UUID id;
    private UUID companyId;
    private String companyName;
    private UUID createdById;
    private String title;
    private String description;
    private String location;
    private String jobStatus;
    private String jobType;
    private String jobLevel;
    private Integer experienceMin;
    private Integer experienceMax;
    private Integer salaryMin;
    private Integer salaryMax;
    private String salaryCurrency;
    private Boolean isActive;
    private LocalDate closesOn;
    private Instant createdAt;
    private Instant updatedAt;
    private Double score;
    private List<String> matchedSkills;
}
