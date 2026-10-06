package com.jobmatch.module.candidate.dto;

import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CandidateProfileRequest {

    @Size(max = 255, message = "Headline must not exceed 255 characters")
    private String headline;

    @Size(max = 255, message = "Location must not exceed 255 characters")
    private String location;

    private String summary;
}
