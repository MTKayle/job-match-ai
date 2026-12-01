package com.jobmatch.core.client.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * Request body sent to Python AI when triggering CV processing.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CvProcessingRequest {
    private String cvId;
    private String objectKey;     // path in storage (e.g., "cvs/uuid/filename.pdf")
    private String candidateId;
}
