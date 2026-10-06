package com.jobmatch.module.internal.dto;

import lombok.Builder;
import lombok.Data;

import java.util.List;
import java.util.UUID;

@Data
@Builder
public class CandidateAiContextDto {
    private UUID candidateId;
    private Profile profile;
    private List<Skill> skills;
    private List<Experience> experiences;
    private List<Education> education;
    private List<Language> languages;
    private List<Certificate> certificates;

    @Data
    @Builder
    public static class Profile {
        private String headline;
        private String location;
        private String summary;
    }

    @Data
    @Builder
    public static class Skill {
        private String name;
        private String proficiency;
        private Integer yearsExperience;
    }

    @Data
    @Builder
    public static class Experience {
        private String position;
        private String company;
        private String description;
    }

    @Data
    @Builder
    public static class Education {
        private String degree;
        private String field;
        private String institution;
    }

    @Data
    @Builder
    public static class Language {
        private String name;
        private String proficiency;
    }

    @Data
    @Builder
    public static class Certificate {
        private String name;
        private String issuer;
    }
}
