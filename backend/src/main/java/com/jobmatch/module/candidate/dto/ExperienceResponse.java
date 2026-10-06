package com.jobmatch.module.candidate.dto;

import com.jobmatch.module.candidate.entity.Experience;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.Period;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ExperienceResponse {

    private UUID id;
    private String companyName;
    private String title;
    private LocalDate startedOn;
    private LocalDate endedOn;
    private String description;
    private double years;

    public static ExperienceResponse fromEntity(Experience exp) {
        LocalDate end = exp.getEndedOn() != null ? exp.getEndedOn() : LocalDate.now();
        Period period = Period.between(exp.getStartedOn(), end);
        double calculatedYears = Math.max(0, period.getYears() + (period.getMonths() / 12.0));

        return ExperienceResponse.builder()
                .id(exp.getId())
                .companyName(exp.getCompanyName())
                .title(exp.getTitle())
                .startedOn(exp.getStartedOn())
                .endedOn(exp.getEndedOn())
                .description(exp.getDescription())
                .years(Math.round(calculatedYears * 10.0) / 10.0)
                .build();
    }
}
