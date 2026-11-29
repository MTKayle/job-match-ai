package com.jobmatch.module.admin.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminStatsResponse {
    private long totalUsers;
    private long totalCandidates;
    private long totalRecruiters;
    private long totalAdmins;
    private long activeUsers;
    private long lockedUsers;

    private long totalJobs;
    private long activeJobs;
    private long publishedJobs;
    private long draftJobs;
    private long closedJobs;
    private long archivedJobs;

    private long totalApplications;
    private long totalCompanies;
    private long totalCvs;
    private long aiCompletedCvs;
    private BigDecimal averageMatchScore;
    private Map<String, Long> applicationStatusBreakdown;

    private List<AdminRecentActivityDto> recentActivities;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AdminRecentActivityDto {
        private String id;
        private String type; // APPLICATION, JOB, USER
        private String title;
        private String description;
        private String timestamp;
    }
}

