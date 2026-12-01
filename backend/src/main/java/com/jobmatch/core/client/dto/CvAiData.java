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

    /**
     * Projects extracted from the CV.
     * Required by Python normalize_cv_context() and Stage 1 (VERIFY_CV_PROJECTS) prompt.
     * Without this field, Stage 1 falls back to experiences — losing project-specific questions.
     */
    private List<ProjectData> projects;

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

    /**
     * A project entry from the candidate's CV.
     * Maps to Python cv_ctx["projects"] array consumed by interview_engine.py.
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ProjectData {
        /** Project name / title */
        private String name;

        /** Brief description of the project */
        private String description;

        /** Technologies / tools used in this project */
        private List<String> technologies;

        /** Candidate's role in the project (e.g. "Backend Developer", "Team Lead") */
        private String role;
    }
}
