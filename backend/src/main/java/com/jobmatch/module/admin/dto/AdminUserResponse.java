package com.jobmatch.module.admin.dto;

import com.jobmatch.module.auth.entity.UserRole;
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
public class AdminUserResponse {
    private UUID id;
    private String email;
    private String fullName;
    private String avatarUrl;
    private UserRole role;
    private boolean isActive;
    private Instant createdAt;
    private Instant updatedAt;
    private String detail; // e.g. headline for Candidate, company name for Recruiter
    private String planId;
    private String planName;
    private String planTier;
}

