package com.jobmatch.module.candidate.dto;

import com.jobmatch.module.candidate.entity.CV;
import com.jobmatch.module.candidate.entity.CvStatus;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CvResponse {

    private UUID id;
    private UUID candidateId;
    private String objectKey;
    private String originalFilename;
    private String contentType;
    private Integer version;
    private CvStatus status;
    private String aiProcessingStatus;
    private String metadata;
    private String fileUrl;
    private Instant createdAt;
    private Instant updatedAt;

    public static CvResponse fromEntity(CV cv) {
        return CvResponse.builder()
                .id(cv.getId())
                .candidateId(cv.getCandidate() != null ? cv.getCandidate().getId() : null)
                .objectKey(cv.getObjectKey())
                .originalFilename(cv.getOriginalFilename())
                .contentType(cv.getContentType())
                .version(cv.getVersion())
                .status(cv.getStatus())
                .aiProcessingStatus(cv.getAiProcessingStatus())
                .metadata(cv.getMetadata())
                .fileUrl("/api/v1/candidates/me/cvs/" + cv.getId() + "/file")
                .createdAt(cv.getCreatedAt())
                .updatedAt(cv.getUpdatedAt())
                .build();
    }
}
