package com.jobmatch.module.interview.client;

import com.jobmatch.core.exception.ConflictException;
import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.interview.dto.CreateInternalSessionRequest;
import com.jobmatch.module.interview.dto.InterviewReportResponse;
import com.jobmatch.module.interview.dto.InterviewSessionResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.List;
import java.util.UUID;

/**
 * HTTP Client communicating with python interview-service.
 * Communicates with POST/GET /internal/sessions endpoints with X-Internal-Key authentication.
 */
@Slf4j
@Component
public class InterviewServiceClient {

    private final RestClient restClient;
    private final String internalKey;

    @Autowired
    public InterviewServiceClient(
            @Value("${app.interview-service.base-url:http://localhost:8202}") String baseUrl,
            @Value("${app.interview-service.internal-key:${app.ai-service.internal-key:dev-internal-key-change-in-prod}}") String internalKey,
            @Value("${app.interview-service.connect-timeout-ms:5000}") int connectTimeoutMs,
            @Value("${app.interview-service.read-timeout-ms:30000}") int readTimeoutMs
    ) {
        this.internalKey = internalKey;
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(connectTimeoutMs);
        factory.setReadTimeout(readTimeoutMs);

        this.restClient = RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(factory)
                .build();
    }

    public InterviewServiceClient(RestClient restClient, String internalKey) {
        this.restClient = restClient;
        this.internalKey = internalKey;
    }

    /**
     * Create interview session in python interview-service.
     */
    public InterviewSessionResponse createSession(CreateInternalSessionRequest request) {
        log.info("[InterviewClient] Creating session: candidateId={}, jobId={}", request.candidateId(), request.jobId());
        try {
            var spec = restClient.post()
                    .uri("/internal/sessions")
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("X-Internal-Key", internalKey);

            if (request.idempotencyKey() != null && !request.idempotencyKey().isBlank()) {
                spec = spec.header("Idempotency-Key", request.idempotencyKey());
            }

            return spec.body(request)
                    .retrieve()
                    .onStatus(HttpStatusCode::is4xxClientError, (req, resp) -> {
                        if (resp.getStatusCode().value() == 409) {
                            throw new ConflictException("An active or pending interview session already exists for this job");
                        }
                        throw new HttpClientErrorException(resp.getStatusCode(), resp.getStatusText());
                    })
                    .body(InterviewSessionResponse.class);
        } catch (ConflictException e) {
            throw e;
        } catch (RestClientException e) {
            log.error("[InterviewClient] Failed to create session via interview-service: {}", e.getMessage());
            throw new RuntimeException("Failed to initiate interview session with interview-service", e);
        }
    }

    /**
     * Fetch an interview session by sessionId from interview-service.
     */
    public InterviewSessionResponse getSession(UUID sessionId) {
        log.info("[InterviewClient] Fetching session: sessionId={}", sessionId);
        try {
            return restClient.get()
                    .uri("/internal/sessions/{sessionId}?includeToken=true", sessionId)
                    .header("X-Internal-Key", internalKey)
                    .retrieve()
                    .onStatus(status -> status.value() == 404, (req, resp) -> {
                        throw new ResourceNotFoundException("InterviewSession", "id", sessionId);
                    })
                    .body(InterviewSessionResponse.class);
        } catch (ResourceNotFoundException e) {
            throw e;
        } catch (RestClientException e) {
            log.error("[InterviewClient] Failed to get session {}: {}", sessionId, e.getMessage());
            return null;
        }
    }

    /**
     * List interview sessions for candidate from interview-service.
     * Reads optional X-Total-Count response header (fallback to list size) for accurate Page metadata.
     */
    public Page<InterviewSessionResponse> getCandidateSessions(UUID candidateId, Pageable pageable) {
        log.info("[InterviewClient] Listing sessions for candidateId={}", candidateId);
        try {
            ResponseEntity<List<InterviewSessionResponse>> response = restClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/internal/sessions")
                            .queryParam("candidateId", candidateId)
                            .queryParam("page", pageable.getPageNumber())
                            .queryParam("size", pageable.getPageSize())
                            .build())
                    .header("X-Internal-Key", internalKey)
                    .retrieve()
                    .toEntity(new ParameterizedTypeReference<List<InterviewSessionResponse>>() {});

            List<InterviewSessionResponse> list = response.getBody() != null ? response.getBody() : List.of();
            long total = list.size();
            String totalHeader = response.getHeaders().getFirst("X-Total-Count");
            if (totalHeader != null && !totalHeader.isBlank()) {
                try {
                    long parsed = Long.parseLong(totalHeader.trim());
                    if (parsed >= 0) {
                        total = parsed;
                    }
                } catch (NumberFormatException ex) {
                    log.warn("[InterviewClient] Invalid X-Total-Count header '{}', falling back to list size", totalHeader);
                }
            }
            return new PageImpl<>(list, pageable, total);
        } catch (RestClientException e) {
            log.warn("[InterviewClient] Failed to list sessions for candidate {}: {}", candidateId, e.getMessage());
            return Page.empty(pageable);
        }
    }

    /**
     * Fetch interview report from interview-service.
     */
    public InterviewReportResponse getReport(UUID sessionId) {
        log.info("[InterviewClient] Fetching report: sessionId={}", sessionId);
        try {
            return restClient.get()
                    .uri("/internal/sessions/{sessionId}/report", sessionId)
                    .header("X-Internal-Key", internalKey)
                    .retrieve()
                    .onStatus(status -> status.value() == 404, (req, resp) -> {
                        throw new ResourceNotFoundException("InterviewReport", "sessionId", sessionId);
                    })
                    .body(InterviewReportResponse.class);
        } catch (ResourceNotFoundException e) {
            throw e;
        } catch (RestClientException e) {
            log.warn("[InterviewClient] Failed to get report for session {}: {}", sessionId, e.getMessage());
            return null;
        }
    }
}
