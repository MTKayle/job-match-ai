package com.jobmatch.module.admin.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminSkillMarketResponse {
    private String skillName;
    private String category;
    private long demandJobCount;
    private long supplyCandidateCount;
}

