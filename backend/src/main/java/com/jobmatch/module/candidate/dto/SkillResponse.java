package com.jobmatch.module.candidate.dto;

import com.jobmatch.module.candidate.entity.CandidateSkill;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SkillResponse {

    private UUID id;
    private String name;
    private String proficiency;
    private Integer yearsExperience;

    public static SkillResponse fromEntity(CandidateSkill skill) {
        return SkillResponse.builder()
                .id(skill.getId())
                .name(skill.getName())
                .proficiency(skill.getProficiency())
                .yearsExperience(skill.getYearsExperience())
                .build();
    }
}
