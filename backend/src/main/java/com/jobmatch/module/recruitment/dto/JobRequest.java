package com.jobmatch.module.recruitment.dto;

import com.jobmatch.module.recruitment.entity.JobLevel;
import com.jobmatch.module.recruitment.entity.JobType;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class JobRequest {

    @NotBlank(message = "Job title is required")
    @Size(max = 255, message = "Title must not exceed 255 characters")
    private String title;

    @NotBlank(message = "Job description is required")
    private String description;

    @Size(max = 255)
    private String location;

    private JobType jobType;
    private JobLevel jobLevel;

    @Min(value = 0, message = "Minimum experience must be non-negative")
    private Integer experienceMin;

    @Min(value = 0, message = "Maximum experience must be non-negative")
    private Integer experienceMax;

    @Min(value = 0, message = "Salary min must be non-negative")
    private Integer salaryMin;

    @Min(value = 0, message = "Salary max must be non-negative")
    private Integer salaryMax;

    @Size(max = 10)
    private String salaryCurrency;

    private LocalDate closesOn;
}
