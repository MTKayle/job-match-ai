package com.jobmatch.module.recruitment.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.hibernate.validator.constraints.URL;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CompanyRequest {

    @NotBlank(message = "Company name is required")
    @Size(max = 255, message = "Name must not exceed 255 characters")
    private String name;

    @URL(message = "Website must be a valid URL")
    @Size(max = 1024)
    private String website;

    @Size(max = 5000, message = "Description must not exceed 5000 characters")
    private String description;
}
