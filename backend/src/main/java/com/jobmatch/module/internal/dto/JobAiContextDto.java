package com.jobmatch.module.internal.dto;

import lombok.Builder;
import lombok.Data;

import java.util.List;
import java.util.UUID;

@Data
@Builder
public class JobAiContextDto {
    private UUID jobId;
    private String title;
    private String description;
    private String location;
    private List<Requirement> requirements;

    @Data
    @Builder
    public static class Requirement {
        private String category;
        private String name;
        private Integer minimumYears;
        private String minimumProficiency;
        private Boolean isRequired;
    }
}
