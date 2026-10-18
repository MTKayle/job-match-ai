package com.jobmatch.module.recruitment.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class JobRequirementRequest {

    private UUID skillId;

    @NotBlank(message = "Category is required")
    @Size(max = 50)
    private String category;

    @NotBlank(message = "Name is required")
    @Size(max = 255)
    private String name;

    @Min(value = 0)
    private Integer minimumYears;

    @Size(max = 50)
    private String minimumProficiency;

    private Boolean isRequired;
}
