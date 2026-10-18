package com.jobmatch.module.recruitment.dto;

import com.jobmatch.module.recruitment.entity.JobRequirement;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class JobRequirementResponse {

    private UUID id;
    private UUID jobId;
    private UUID skillId;
    private String category;
    private String name;
    private Integer minimumYears;
    private String minimumProficiency;
    private Boolean isRequired;

    public static JobRequirementResponse fromEntity(JobRequirement req) {
        return JobRequirementResponse.builder()
                .id(req.getId())
                .jobId(req.getJob() != null ? req.getJob().getId() : null)
                .skillId(req.getSkill() != null ? req.getSkill().getId() : null)
                .category(req.getCategory())
                .name(req.getName())
                .minimumYears(req.getMinimumYears())
                .minimumProficiency(req.getMinimumProficiency())
                .isRequired(req.getIsRequired())
                .build();
    }
}
