package com.jobmatch.core.client;

import com.jobmatch.core.client.dto.*;
import com.jobmatch.module.application.dto.MatchResultResponse;
import com.jobmatch.module.recruitment.dto.JobResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

/**
 * J5-1: Central HTTP client for communicating with the Python AI Service.
 *
 * Design principles:
 *  - Fire-and-forget (async) for processing tasks: processCv, processJd
 *  - Synchronous with graceful degradation for query tasks: computeMatch, getRecommendations
 *  - Structured request/response DTOs to avoid coupling with Python's internal schema
 *  - X-Internal-Key header for all calls (Python rejects anything without it)
 *  - Timeouts: 5s connect, 30s read for sync calls; relaxed for async fire-and-forget
 *
 * Endpoint contract (to be implemented on Python side in Phase 8):
 *  POST /internal/cv/process
 *  POST /internal/jd/process
 *  POST /internal/matching/compute
 *  GET  /internal/matching/recommendations?candidate_id=&limit=
 *  POST /internal/interview/opening-question
 *  POST /internal/interview/evaluate-answer
 *  POST /internal/interview/next-question
 *  POST /internal/interview/summary
 */
@Slf4j
@Component
public class AiServiceClient {

    private final RestClient restClient;
    private final String internalKey;

    public AiServiceClient(
            @Value("${app.ai-service.base-url}") String baseUrl,
            @Value("${app.ai-service.internal-key}") String internalKey,
            @Value("${app.ai-service.connect-timeout-ms:5000}") int connectTimeoutMs,
            @Value("${app.ai-service.read-timeout-ms:30000}") int readTimeoutMs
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

    // =========================================================================
    // CV & JD PROCESSING — Async fire-and-forget
    // =========================================================================

    /**
     * J5-1: processCv — Trigger Python AI to download, extract, and embed a CV.
     * Called immediately after a candidate uploads a new CV file.
     *
     * Flow: Java stores PDF → calls this async → Python downloads PDF → extracts text
     *       via PyMuPDF → parses with Gemini → generates embeddings → saves to
     *       candidate_embeddings → notifies Java via callback (Phase 8) or Java polls cv.ai_processing_status.
     *
     * @param cvId        UUID of the CV record in PostgreSQL
     * @param objectKey   Storage path of the PDF (e.g., "cvs/{candidateId}/{uuid}_resume.pdf")
     * @param candidateId UUID of the owning CandidateProfile
     * @return CompletableFuture<Void> — caller does not block
     */
    @Async
    public CompletableFuture<Void> processCv(UUID cvId, String objectKey, UUID candidateId) {
        return CompletableFuture.runAsync(() -> {
            try {
                CvProcessingRequest body = CvProcessingRequest.builder()
                        .cvId(cvId.toString())
                        .objectKey(objectKey)
                        .candidateId(candidateId.toString())
                        .build();

                restClient.post()
                        .uri("/internal/cv/process")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Internal-Key", internalKey)
                        .body(body)
                        .retrieve()
                        .toBodilessEntity();

                log.info("[AI] Triggered CV processing: cvId={}, candidateId={}", cvId, candidateId);
            } catch (RestClientException ex) {
                // Python AI is unavailable or busy — Java should detect this via cv.ai_processing_status
                // remaining as PENDING and potentially retry via a scheduler in Phase 10.
                log.warn("[AI] Failed to trigger CV processing: cvId={}. Reason: {}", cvId, ex.getMessage());
            }
        });
    }

    /**
     * J5-1: processJd — Trigger Python AI to parse and embed a Job Description.
     * Called automatically when a recruiter publishes a job (DRAFT → PUBLISHED).
     *
     * Flow: Java publishes Job → calls this async → Python parses JD text with Gemini
     *       → generates embeddings → saves to job_embeddings → ready for match computation.
     *
     * @param jobId       UUID of the Job record
     * @param description Full JD text
     * @return CompletableFuture<Void> — caller does not block
     */
    @Async
    public CompletableFuture<Void> processJd(UUID jobId, String description) {
        return CompletableFuture.runAsync(() -> {
            try {
                JdProcessingRequest body = JdProcessingRequest.builder()
                        .jobId(jobId.toString())
                        .description(description)
                        .build();

                restClient.post()
                        .uri("/internal/jd/process")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Internal-Key", internalKey)
                        .body(body)
                        .retrieve()
                        .toBodilessEntity();

                log.info("[AI] Triggered JD processing: jobId={}", jobId);
            } catch (RestClientException ex) {
                log.warn("[AI] Failed to trigger JD processing: jobId={}. Reason: {}", jobId, ex.getMessage());
            }
        });
    }

    // =========================================================================
    // MATCHING — Sync with graceful degradation
    // =========================================================================

    /**
     * J5-1: computeMatch — Ask Python AI to compute a match score for a Candidate vs Job.
     * Called by MatchService when the result is not already cached in match_results.
     *
     * Graceful degradation: If Python is down, returns null. Java (MatchService) will
     * handle null by returning a 503 or an empty placeholder result to the user.
     *
     * @param candidateId UUID of the CandidateProfile
     * @param jobId       UUID of the Job
     * @return MatchResultResponse or null on failure
     */
    public MatchResultResponse computeMatch(UUID candidateId, UUID jobId) {
        try {
            log.info("[AI] Requesting match computation: candidateId={}, jobId={}", candidateId, jobId);
            return restClient.post()
                    .uri("/internal/matching/compute")
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("X-Internal-Key", internalKey)
                    .body(new MatchComputeRequest(candidateId.toString(), jobId.toString()))
                    .retrieve()
                    .body(MatchResultResponse.class);
        } catch (RestClientException ex) {
            log.warn("[AI] computeMatch failed: candidateId={}, jobId={}. Reason: {}", candidateId, jobId, ex.getMessage());
            return null;
        }
    }

    /**
     * J5-1: getRecommendations — Get top-K recommended jobs for a candidate.
     * Python ranks jobs by vector similarity using candidate's CV embeddings.
     *
     * Graceful degradation: Returns empty list if Python is unavailable.
     *
     * @param candidateId UUID of the CandidateProfile
     * @param limit       Maximum number of recommendations to return
     * @return List of recommended JobResponse, or empty list on failure
     */
    public List<JobResponse> getRecommendations(UUID candidateId, int limit) {
        try {
            log.info("[AI] Fetching recommendations: candidateId={}, limit={}", candidateId, limit);
            return restClient.get()
                    .uri("/internal/matching/recommendations?candidate_id={candidateId}&limit={limit}",
                            candidateId, limit)
                    .header("X-Internal-Key", internalKey)
                    .retrieve()
                    .body(new ParameterizedTypeReference<List<JobResponse>>() {});
        } catch (RestClientException ex) {
            log.warn("[AI] getRecommendations failed: candidateId={}. Reason: {}", candidateId, ex.getMessage());
            return Collections.emptyList();
        }
    }

    // =========================================================================
    // INTERVIEW ENGINE — Sync with graceful degradation
    // =========================================================================

    /**
     * J5-1: generateOpeningQuestion — Ask Python AI to generate the first interview question.
     * Called by InterviewService.startSession() after loading the match result and skill gap.
     *
     * The opening question is crafted using full CV + JD context and the identified skill gaps,
     * so it's personalized and immediately relevant to the candidate's profile.
     *
     * @param cvData    Extracted CV data from CandidateProfile
     * @param jdData    Extracted JD data from Job
     * @param skillGap  List of skill names required by JD but missing from CV
     * @param sessionId UUID of the interview session being started
     * @return InterviewQuestion or null if Python is unavailable
     */
    public InterviewQuestion generateOpeningQuestion(CvAiData cvData, JdAiData jdData,
                                                      List<String> skillGap, UUID sessionId) {
        try {
            OpeningQuestionRequest body = OpeningQuestionRequest.builder()
                    .cvData(cvData)
                    .jdData(jdData)
                    .skillGap(skillGap)
                    .sessionId(sessionId.toString())
                    .build();

            log.info("[AI] Generating opening question: sessionId={}", sessionId);
            return restClient.post()
                    .uri("/internal/interview/opening-question")
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("X-Internal-Key", internalKey)
                    .body(body)
                    .retrieve()
                    .body(InterviewQuestion.class);
        } catch (RestClientException ex) {
            log.warn("[AI] generateOpeningQuestion failed: sessionId={}. Reason: {}", sessionId, ex.getMessage());
            return null;
        }
    }

    /**
     * J5-1: evaluateAnswer — Ask Python AI to evaluate a candidate's answer.
     * Called by InterviewService.submitAnswer() after each candidate response.
     *
     * Python evaluates correctness, depth, and relevance, then returns a score
     * and structured feedback. Java saves this evaluation to interview_answers.
     *
     * @param question       The question that was asked
     * @param answer         The candidate's text response
     * @param sessionContext Full session context including history of prior Q&A
     * @return AnswerEvaluation or null if Python is unavailable
     */
    public AnswerEvaluation evaluateAnswer(InterviewQuestion question, String answer,
                                            InterviewSessionContext sessionContext) {
        try {
            EvaluateAnswerRequest body = EvaluateAnswerRequest.builder()
                    .question(question)
                    .answer(answer)
                    .sessionContext(sessionContext)
                    .build();

            log.info("[AI] Evaluating answer: sessionId={}, questionId={}", 
                    sessionContext.getSessionId(), question.getQuestionId());
            return restClient.post()
                    .uri("/internal/interview/evaluate-answer")
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("X-Internal-Key", internalKey)
                    .body(body)
                    .retrieve()
                    .body(AnswerEvaluation.class);
        } catch (RestClientException ex) {
            log.warn("[AI] evaluateAnswer failed: sessionId={}, questionId={}. Reason: {}",
                    sessionContext.getSessionId(), question.getQuestionId(), ex.getMessage());
            return null;
        }
    }

    /**
     * J5-1: generateNextQuestion — Ask Python AI for the next adaptive interview question.
     * Called immediately after evaluateAnswer() to get the next question.
     *
     * Python uses the full session history (all previous Q&A + scores) to adaptively
     * select the topic for the next question: probing weak areas or confirming strengths.
     *
     * @param sessionContext Full session context including prior Q&A history
     * @return Next InterviewQuestion or null if Python is unavailable
     */
    public InterviewQuestion generateNextQuestion(InterviewSessionContext sessionContext) {
        try {
            log.info("[AI] Generating next question: sessionId={}, questionNumber={}",
                    sessionContext.getSessionId(), sessionContext.getCurrentQuestionNumber() + 1);
            return restClient.post()
                    .uri("/internal/interview/next-question")
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("X-Internal-Key", internalKey)
                    .body(sessionContext)
                    .retrieve()
                    .body(InterviewQuestion.class);
        } catch (RestClientException ex) {
            log.warn("[AI] generateNextQuestion failed: sessionId={}. Reason: {}",
                    sessionContext.getSessionId(), ex.getMessage());
            return null;
        }
    }

    /**
     * J5-1: generateSummary — Ask Python AI to produce a full interview summary.
     * Called by InterviewService.endSession() when the session reaches max questions
     * or the candidate/recruiter explicitly ends the session.
     *
     * Python aggregates all Q&A scores, identifies strengths/weaknesses, and
     * generates a structured recommendation for the recruiter.
     *
     * @param sessionId UUID of the completed interview session
     * @return InterviewSummary or null if Python is unavailable
     */
    public InterviewSummary generateSummary(UUID sessionId) {
        try {
            log.info("[AI] Generating session summary: sessionId={}", sessionId);
            return restClient.post()
                    .uri("/internal/interview/summary")
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("X-Internal-Key", internalKey)
                    .body(new SessionSummaryRequest(sessionId.toString()))
                    .retrieve()
                    .body(InterviewSummary.class);
        } catch (RestClientException ex) {
            log.warn("[AI] generateSummary failed: sessionId={}. Reason: {}", sessionId, ex.getMessage());
            return null;
        }
    }

    // =========================================================================
    // Internal request records (lightweight, no extra files needed)
    // =========================================================================

    private record MatchComputeRequest(String candidateId, String jobId) {}
    private record SessionSummaryRequest(String sessionId) {}
}
