package com.jobmatch.core.client.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Request body sent to Python AI when triggering Job Description processing.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class JdProcessingRequest {
    private String jobId;
    private String description;
}
