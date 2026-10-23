package com.jobmatch.core.client.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * Represents extracted data from a Job Description, passed to Python AI for interview generation.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class JdAiData {
    private String jobTitle;
    private String companyName;
    private String description;
    private List<String> requiredSkills;
    private List<String> preferredSkills;
    private String jobLevel;
    private String jobType;
    private Integer minimumYearsExperience;
}
