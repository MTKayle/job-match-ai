package com.jobmatch.module.application.dto;

import com.jobmatch.module.application.entity.ApplicationStatus;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.ZonedDateTime;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ApplicationResponse {
    private UUID id;
    private UUID candidateId;
    private String candidateName;
    private String candidateEmail;
    private String candidateHeadline;
    private String candidateLocation;
    private String candidateSummary;
    private java.util.List<String> candidateSkills;
    private UUID jobId;
    private String jobTitle;
    private UUID cvId;
    private String cvOriginalFilename;
    private ApplicationStatus status;
    private Boolean isLocked;
    private ZonedDateTime createdAt;
    private ZonedDateTime updatedAt;
}
