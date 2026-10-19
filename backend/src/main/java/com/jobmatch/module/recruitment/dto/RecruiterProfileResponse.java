package com.jobmatch.module.recruitment.dto;

import com.jobmatch.module.recruitment.entity.RecruiterProfile;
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
public class RecruiterProfileResponse {

    private UUID id;
    private UUID userId;
    private String email;
    private String fullName;
    private UUID companyId;
    private String companyName;
    private String title;
    private Instant createdAt;
    private Instant updatedAt;

    public static RecruiterProfileResponse fromEntity(RecruiterProfile profile) {
        return RecruiterProfileResponse.builder()
                .id(profile.getId())
                .userId(profile.getUser() != null ? profile.getUser().getId() : null)
                .email(profile.getUser() != null ? profile.getUser().getEmail() : null)
                .fullName(profile.getUser() != null ? profile.getUser().getFullName() : null)
                .companyId(profile.getCompany() != null ? profile.getCompany().getId() : null)
                .companyName(profile.getCompany() != null ? profile.getCompany().getName() : null)
                .title(profile.getTitle())
                .createdAt(profile.getCreatedAt())
                .updatedAt(profile.getUpdatedAt())
                .build();
    }
}
