package com.jobmatch.module.recruitment.dto;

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
public class RecruiterProfileRequest {

    private UUID companyId;

    @Size(max = 255, message = "Title must not exceed 255 characters")
    private String title;
}
