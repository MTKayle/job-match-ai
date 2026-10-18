package com.jobmatch.core.client;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.UUID;

/**
 * Client for communicating with the Python AI Service via internal REST API.
 * Authentication is done using the X-Internal-Key header.
 */
@Slf4j
@Component
public class AiServiceClient {

    private final RestClient restClient;
    private final String internalKey;

    public AiServiceClient(
            @Value("${app.ai-service.base-url}") String baseUrl,
            @Value("${app.ai-service.internal-key}") String internalKey
    ) {
        this.internalKey = internalKey;
        this.restClient = RestClient.builder()
                .baseUrl(baseUrl)
                .build();
    }

    /**
     * Trigger AI to process a job description.
     * Called when a job transitions to PUBLISHED status.
     *
     * @param jobId the job ID to process
     */
    public void triggerJdProcessing(UUID jobId) {
        try {
            restClient.post()
                    .uri("/api/v1/ai/jobs/{jobId}/process", jobId)
                    .header("X-Internal-Key", internalKey)
                    .retrieve()
                    .toBodilessEntity();
            log.info("Triggered AI JD processing for job: {}", jobId);
        } catch (RestClientException ex) {
            // Log and continue — AI processing failure should not block the publish flow.
            log.warn("Failed to trigger AI JD processing for job: {}. Reason: {}", jobId, ex.getMessage());
        }
    }

    /**
     * Trigger AI to process a CV.
     *
     * @param cvId the CV ID to process
     */
    public void triggerCvProcessing(UUID cvId) {
        try {
            restClient.post()
                    .uri("/api/v1/ai/cvs/{cvId}/process", cvId)
                    .header("X-Internal-Key", internalKey)
                    .retrieve()
                    .toBodilessEntity();
            log.info("Triggered AI CV processing for cv: {}", cvId);
        } catch (RestClientException ex) {
            log.warn("Failed to trigger AI CV processing for cv: {}. Reason: {}", cvId, ex.getMessage());
        }
    }
}
