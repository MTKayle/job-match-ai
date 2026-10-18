package com.jobmatch.core.client;

import com.jobmatch.module.application.dto.MatchResultResponse;
import com.jobmatch.module.recruitment.dto.JobResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.core.ParameterizedTypeReference;

import java.util.List;
import java.util.Collections;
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

    /**
     * Trigger AI to compute match score for an application (synchronously).
     * Called when a candidate or recruiter explicitly requests the match score.
     *
     * @param candidateId the candidate ID
     * @param jobId the job ID
     * @return MatchResultResponse from Python AI, or null if failed
     */
    public MatchResultResponse computeMatchSync(UUID candidateId, UUID jobId) {
        try {
            log.info("Requesting AI match computation for candidate: {}, job: {}", candidateId, jobId);
            return restClient.post()
                    .uri("/api/v1/ai/match?candidateId={candidateId}&jobId={jobId}", candidateId, jobId)
                    .header("X-Internal-Key", internalKey)
                    .retrieve()
                    .body(MatchResultResponse.class);
        } catch (RestClientException ex) {
            log.warn("Failed to trigger AI match computation for candidate: {}, job: {}. Reason: {}", candidateId, jobId, ex.getMessage());
            return null;
        }
    }

    /**
     * Get job recommendations for a candidate.
     *
     * @param candidateId the candidate ID
     * @param limit maximum number of recommendations
     * @return List of JobResponse recommended jobs
     */
    public List<JobResponse> getRecommendations(UUID candidateId, int limit) {
        try {
            return restClient.get()
                    .uri("/api/v1/ai/candidates/{candidateId}/recommendations?limit={limit}", candidateId, limit)
                    .header("X-Internal-Key", internalKey)
                    .retrieve()
                    .body(new ParameterizedTypeReference<List<JobResponse>>() {});
        } catch (RestClientException ex) {
            log.warn("Failed to fetch recommendations for candidate: {}. Reason: {}", candidateId, ex.getMessage());
            return Collections.emptyList();
        }
    }
}
