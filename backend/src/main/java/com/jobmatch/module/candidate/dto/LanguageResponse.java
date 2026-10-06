package com.jobmatch.module.candidate.dto;

import com.jobmatch.module.candidate.entity.Language;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class LanguageResponse {

    private UUID id;
    private String name;
    private String proficiency;

    public static LanguageResponse fromEntity(Language lang) {
        return LanguageResponse.builder()
                .id(lang.getId())
                .name(lang.getName())
                .proficiency(lang.getProficiency())
                .build();
    }
}
