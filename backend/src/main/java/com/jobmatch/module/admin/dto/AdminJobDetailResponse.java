package com.jobmatch.module.admin.dto;

import com.jobmatch.module.recruitment.entity.JobStatus;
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
public class AdminJobDetailResponse {
    private UUID id;
    private String title;
    private String description;
    private UUID companyId;
    private String companyName;
    private String companyWebsite;
    private String createdByName;
    private String createdByEmail;
    private String location;
    private String jobType;
    private String jobLevel;
    private Integer experienceMin;
    private Integer experienceMax;
    private Integer salaryMin;
    private Integer salaryMax;
    private String salaryCurrency;
    private JobStatus status;
    private boolean isActive;
    private String aiProcessingStatus;
    private LocalDate closesOn;
    private long applicantCount;
    private List<JobRequirementItem> requirements;
    private Instant createdAt;
    private Instant updatedAt;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class JobRequirementItem {
        private String name;
        private String category;
        private boolean isRequired;
        private Integer minimumYears;
    }
}
