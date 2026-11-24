package com.jobmatch.module.recruitment.dto;

import com.jobmatch.module.recruitment.entity.Job;
import com.jobmatch.module.recruitment.entity.JobLevel;
import com.jobmatch.module.recruitment.entity.JobStatus;
import com.jobmatch.module.recruitment.entity.JobType;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class JobResponse {

    private UUID id;
    private UUID companyId;
    private String companyName;
    private UUID createdById;
    private String title;
    private String description;
    private String location;
    private JobStatus jobStatus;
    private JobType jobType;
    private JobLevel jobLevel;
    private Integer experienceMin;
    private Integer experienceMax;
    private Integer salaryMin;
    private Integer salaryMax;
    private String salaryCurrency;
    private Boolean isActive;
    private LocalDate closesOn;
    private String aiProcessingStatus;
    private Long applicantCount;
    private Instant createdAt;
    private Instant updatedAt;

    public static JobResponse fromEntity(Job job) {
        return JobResponse.builder()
                .id(job.getId())
                .companyId(job.getCompany() != null ? job.getCompany().getId() : null)
                .companyName(job.getCompany() != null ? job.getCompany().getName() : null)
                .createdById(job.getCreatedBy() != null ? job.getCreatedBy().getId() : null)
                .title(job.getTitle())
                .description(job.getDescription())
                .location(job.getLocation())
                .jobStatus(job.getJobStatus())
                .jobType(job.getJobType())
                .jobLevel(job.getJobLevel())
                .experienceMin(job.getExperienceMin())
                .experienceMax(job.getExperienceMax())
                .salaryMin(job.getSalaryMin())
                .salaryMax(job.getSalaryMax())
                .salaryCurrency(job.getSalaryCurrency())
                .isActive(job.getIsActive())
                .closesOn(job.getClosesOn())
                .aiProcessingStatus(job.getAiProcessingStatus())
                .createdAt(job.getCreatedAt())
                .updatedAt(job.getUpdatedAt())
                .build();
    }
}
