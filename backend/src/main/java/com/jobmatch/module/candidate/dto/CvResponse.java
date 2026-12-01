package com.jobmatch.module.candidate.dto;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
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

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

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
    private Long fileSize;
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
                .fileSize(extractFileSize(cv.getMetadata()))
                .createdAt(cv.getCreatedAt())
                .updatedAt(cv.getUpdatedAt())
                .build();
    }

    private static Long extractFileSize(String metadata) {
        if (metadata == null || metadata.isBlank()) {
            return null;
        }
        try {
            JsonNode node = OBJECT_MAPPER.readTree(metadata);
            if (node != null && node.has("file_size") && node.get("file_size").isNumber()) {
                return node.get("file_size").asLong();
            }
        } catch (Exception ignored) {
            // Best-effort extraction
        }
        return null;
    }
}
