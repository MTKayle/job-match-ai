package com.jobmatch.module.candidate.dto;

import com.jobmatch.module.candidate.entity.CandidateProfile;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CandidateProfileResponse {

    private UUID id;
    private UUID userId;
    private String email;
    private String fullName;
    private String headline;
    private String location;
    private String summary;
    private List<ExperienceResponse> experiences;
    private List<EducationResponse> educations;
    private List<SkillResponse> skills;
    private List<CertificateResponse> certificates;
    private List<LanguageResponse> languages;
    private Instant createdAt;
    private Instant updatedAt;

    public static CandidateProfileResponse fromEntity(CandidateProfile profile) {
        return CandidateProfileResponse.builder()
                .id(profile.getId())
                .userId(profile.getUser() != null ? profile.getUser().getId() : null)
                .email(profile.getUser() != null ? profile.getUser().getEmail() : null)
                .fullName(profile.getUser() != null ? profile.getUser().getFullName() : null)
                .headline(profile.getHeadline())
                .location(profile.getLocation())
                .summary(profile.getSummary())
                .experiences(profile.getExperiences() != null
                        ? profile.getExperiences().stream().map(ExperienceResponse::fromEntity).toList()
                        : List.of())
                .educations(profile.getEducations() != null
                        ? profile.getEducations().stream().map(EducationResponse::fromEntity).toList()
                        : List.of())
                .skills(profile.getSkills() != null
                        ? profile.getSkills().stream().map(SkillResponse::fromEntity).toList()
                        : List.of())
                .certificates(profile.getCertificates() != null
                        ? profile.getCertificates().stream().map(CertificateResponse::fromEntity).toList()
                        : List.of())
                .languages(profile.getLanguages() != null
                        ? profile.getLanguages().stream().map(LanguageResponse::fromEntity).toList()
                        : List.of())
                .createdAt(profile.getCreatedAt())
                .updatedAt(profile.getUpdatedAt())
                .build();
    }
}
