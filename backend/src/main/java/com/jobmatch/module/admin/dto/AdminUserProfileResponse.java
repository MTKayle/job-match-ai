package com.jobmatch.module.admin.dto;

import com.jobmatch.module.auth.entity.UserRole;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminUserProfileResponse {
    private UUID userId;
    private String email;
    private String fullName;
    private String avatarUrl;
    private UserRole role;
    private boolean isActive;
    private Instant createdAt;

    // Candidate Profile Info
    private UUID candidateProfileId;
    private String headline;
    private String location;
    private String summary;
    private String phone;
    private List<String> skills;
    private List<Map<String, Object>> experiences;
    private List<Map<String, Object>> educations;
    private List<Map<String, Object>> cvs;

    // Recruiter Profile Info
    private UUID recruiterProfileId;
    private String recruiterTitle;
    private UUID companyId;
    private String companyName;
    private String companyWebsite;
    private String companyDescription;
    private long totalJobsPosted;

    // Billing & Quota Info
    private String planId;
    private String planName;
    private String planTier;
    private Instant planExpiresAt;
    private List<Map<String, Object>> quotas;
}

