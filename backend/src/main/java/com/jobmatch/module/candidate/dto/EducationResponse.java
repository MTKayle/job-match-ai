package com.jobmatch.module.candidate.dto;

import com.jobmatch.module.candidate.entity.Education;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class EducationResponse {

    private UUID id;
    private String institution;
    private String degree;
    private String fieldOfStudy;
    private LocalDate startedOn;
    private LocalDate endedOn;

    public static EducationResponse fromEntity(Education edu) {
        return EducationResponse.builder()
                .id(edu.getId())
                .institution(edu.getInstitution())
                .degree(edu.getDegree())
                .fieldOfStudy(edu.getFieldOfStudy())
                .startedOn(edu.getStartedOn())
                .endedOn(edu.getEndedOn())
                .build();
    }
}
