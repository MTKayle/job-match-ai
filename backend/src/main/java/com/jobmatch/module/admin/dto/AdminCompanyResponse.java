package com.jobmatch.module.admin.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminCompanyResponse {
    private UUID id;
    private String name;
    private String website;
    private String description;
    private long totalJobs;
    private long activeJobs;
    private long draftJobs;
    private long totalApplications;
    private long recruiterCount;
    private Instant createdAt;
    private Instant updatedAt;
}

