package com.jobmatch.module.admin.dto;

import com.jobmatch.module.application.entity.ApplicationStatus;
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
public class AdminApplicationResponse {
    private UUID id;
    private UUID candidateId;
    private String candidateName;
    private String candidateEmail;
    private UUID jobId;
    private String jobTitle;
    private UUID companyId;
    private String companyName;
    private ApplicationStatus status;
    private Boolean isLocked;
    private BigDecimal matchScore;
    private List<String> matchedSkills;
    private List<String> missingSkills;
    private String cvOriginalName;
    private UUID cvId;
    private ZonedDateTime createdAt;
    private ZonedDateTime updatedAt;
}

