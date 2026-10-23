package com.jobmatch.core.client.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * Represents extracted data from a CV, passed to Python AI for interview generation.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CvAiData {
    private String candidateName;
    private String summary;
    private List<String> skills;
    private List<ExperienceData> experiences;
    private List<EducationData> educations;
    private List<String> certificates;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ExperienceData {
        private String title;
        private String company;
        private Integer durationMonths;
        private String description;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class EducationData {
        private String degree;
        private String institution;
        private Integer graduationYear;
    }
}
