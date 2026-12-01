package com.jobmatch.core.client;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.jobmatch.core.client.dto.*;
import com.jobmatch.module.application.dto.MatchResultResponse;
import com.jobmatch.module.recruitment.dto.JobResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

/**
 * J5-1: Central HTTP client for communicating with the Python AI Service.
 *
 * Architecture Principles:
 *  - REST (Synchronous) for low-latency queries required immediately by frontend:
 *      * getFastMatch: Vector similarity + logic rules (<100ms)
 *      * computeDeepMatch: LLM detailed analysis + skill gap extraction (~seconds)
 *      * AI Interview Engine: Real-time turn-based interview Q&A and evaluation
 *  - Event-Driven / Kafka (Phase 5 J5-2/J5-3) for background data ingestion:
 *      * CV upload/update, Job publish/update trigger recommendations asynchronously
 *  - Graceful degradation:
 *      * Sync methods return null or empty lists on AI service unavailability/timeout
 *        allowing Java services to fail safely without crashing the main application.
 *  - Structured request/response DTOs to decouple Java from Python internal structures.
 *  - X-Internal-Key header authentication for all internal endpoints.
 */
@Slf4j
@Component
public class AiServiceClient {

    private final RestClient restClient;
    private final String internalKey;

    @Autowired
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

    /**
     * Testing constructor allowing injection of a pre-configured RestClient.
     */
    public AiServiceClient(RestClient restClient, String internalKey) {
        this.restClient = restClient;
        this.internalKey = internalKey;
    }

    // =========================================================================
    // CORE MATCHING — Sync with graceful degradation
    // =========================================================================

    /**
     * J5-1: getFastMatch — Ask Python AI for a lightweight vector match score.
     * Computes similarity using pgvector + deterministic scoring (Exp, Edu, Skills).
     * Does NOT invoke LLM (Gemini). Target latency: <100ms.
     *
     * Used for displaying match percentages on Job List and Job Detail pages.
     *
     * @param candidateId UUID of the CandidateProfile
     * @param jobId       UUID of the Job
     * @return FastMatchResult or null on failure (graceful degradation)
     */
    public FastMatchResult getFastMatch(UUID candidateId, UUID jobId) {
        return getFastMatch(candidateId, jobId, (UUID) null, "vi");
    }

    public FastMatchResult getFastMatch(UUID candidateId, UUID jobId, String locale) {
        return getFastMatch(candidateId, jobId, (UUID) null, locale);
    }

    public FastMatchResult getFastMatch(UUID candidateId, UUID jobId, UUID cvId) {
        return getFastMatch(candidateId, jobId, cvId, "vi");
    }

    public FastMatchResult getFastMatch(UUID candidateId, UUID jobId, UUID cvId, String locale) {
        try {
            String effectiveLocale = (locale != null && !locale.isBlank()) ? locale : "vi";
            log.info("[AI] Requesting fast match: candidateId={}, jobId={}, cvId={}, locale={}", candidateId, jobId, cvId, effectiveLocale);
            String uri = cvId != null
                    ? "/internal/matching/fast-match?candidate_id={candidateId}&job_id={jobId}&cv_id={cvId}"
                    : "/internal/matching/fast-match?candidate_id={candidateId}&job_id={jobId}";
            var request = restClient.get();
            if (cvId != null) {
                request.uri(uri, candidateId, jobId, cvId);
            } else {
                request.uri(uri, candidateId, jobId);
            }
            return request
                    .header("X-Internal-Key", internalKey)
                    .header(HttpHeaders.ACCEPT_LANGUAGE, effectiveLocale)
                    .retrieve()
                    .body(FastMatchResult.class);
        } catch (RestClientException ex) {
            log.warn("[AI] getFastMatch failed: candidateId={}, jobId={}, cvId={}. Reason: {}",
                    candidateId, jobId, cvId, ex.getMessage());
            return null;
        }
    }

    /**
     * Compute B2C Career Coaching Deep Match for Candidate.
     * Hits /internal/matching/deep-match/candidate.
     *
     * @param candidateId   UUID of the CandidateProfile
     * @param cvId          Optional UUID of specific CV (or null to use default profile)
     * @param jobId         UUID of the Job
     * @param forceRefresh  Whether to bypass cache
     * @return CandidateDeepMatchResult or null on failure (graceful degradation)
     */
    public CandidateDeepMatchResult computeCandidateDeepMatch(UUID candidateId, UUID cvId, UUID jobId, boolean forceRefresh) {
        return computeCandidateDeepMatch(candidateId, cvId, jobId, forceRefresh, "vi");
    }

    public CandidateDeepMatchResult computeCandidateDeepMatch(UUID candidateId, UUID cvId, UUID jobId, boolean forceRefresh, String locale) {
        try {
            String effectiveLocale = (locale != null && !locale.isBlank()) ? locale : "vi";
            log.info("[AI] Requesting candidate deep match: candidateId={}, cvId={}, jobId={}, locale={}", candidateId, cvId, jobId, effectiveLocale);
            return restClient.post()
                    .uri("/internal/matching/deep-match/candidate")
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("X-Internal-Key", internalKey)
                    .header(HttpHeaders.ACCEPT_LANGUAGE, effectiveLocale)
                    .body(new CandidateDeepMatchRequest(
                            candidateId != null ? candidateId.toString() : null,
                            cvId != null ? cvId.toString() : null,
                            jobId != null ? jobId.toString() : null,
                            forceRefresh,
                            effectiveLocale
                    ))
                    .retrieve()
                    .body(CandidateDeepMatchResult.class);
        } catch (RestClientException ex) {
            log.warn("[AI] computeCandidateDeepMatch failed: candidateId={}, jobId={}. Reason: {}",
                    candidateId, jobId, ex.getMessage());
            return null;
        }
    }

    /**
     * Compute B2B Recruiter Vetting & Risk Assessment Deep Match.
     * Hits /internal/matching/deep-match/recruiter.
     *
     * @param recruiterId   UUID of the Recruiter
     * @param applicationId UUID of the Application
     * @param jobId         UUID of the Job
     * @param cvId          Optional UUID of specific CV
     * @param forceRefresh  Whether to bypass cache
     * @return RecruiterDeepMatchResult or null on failure (graceful degradation)
     */
    public RecruiterDeepMatchResult computeRecruiterDeepMatch(UUID recruiterId, UUID applicationId, UUID jobId, UUID cvId, boolean forceRefresh) {
        return computeRecruiterDeepMatch(recruiterId, applicationId, jobId, cvId, forceRefresh, "vi");
    }

    public RecruiterDeepMatchResult computeRecruiterDeepMatch(UUID recruiterId, UUID applicationId, UUID jobId, UUID cvId, boolean forceRefresh, String locale) {
        try {
            String effectiveLocale = (locale != null && !locale.isBlank()) ? locale : "vi";
            log.info("[AI] Requesting recruiter deep match: recruiterId={}, appId={}, jobId={}, locale={}", recruiterId, applicationId, jobId, effectiveLocale);
            return restClient.post()
                    .uri("/internal/matching/deep-match/recruiter")
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("X-Internal-Key", internalKey)
                    .header(HttpHeaders.ACCEPT_LANGUAGE, effectiveLocale)
                    .body(new RecruiterDeepMatchRequest(
                            recruiterId != null ? recruiterId.toString() : null,
                            applicationId != null ? applicationId.toString() : null,
                            jobId != null ? jobId.toString() : null,
                            cvId != null ? cvId.toString() : null,
                            forceRefresh,
                            effectiveLocale
                    ))
                    .retrieve()
                    .body(RecruiterDeepMatchResult.class);
        } catch (RestClientException ex) {
            log.warn("[AI] computeRecruiterDeepMatch failed: appId={}, jobId={}. Reason: {}",
                    applicationId, jobId, ex.getMessage());
            return null;
        }
    }

    /**
     * computeDeepMatch delegates to computeCandidateDeepMatch for backward compatibility.
     */
    public DeepMatchResult computeDeepMatch(UUID candidateId, UUID jobId) {
        CandidateDeepMatchResult candidateRes = computeCandidateDeepMatch(candidateId, null, jobId, false);
        if (candidateRes == null) {
            return null;
        }
        return DeepMatchResult.builder()
                .candidateId(candidateRes.getCandidateId())
                .jobId(candidateRes.getJobId())
                .overallScore(candidateRes.getMatchScore())
                .skillScore(candidateRes.getMatchScore())
                .experienceScore(candidateRes.getMatchScore())
                .educationScore(candidateRes.getMatchScore())
                .explanation(!candidateRes.getStrengths().isEmpty() ? candidateRes.getStrengths().get(0) : "Career coaching analysis complete.")
                .skillGap(candidateRes.getSkillGaps())
                .strengths(candidateRes.getStrengths())
                .build();
    }

    /**
     * Legacy computeMatch method for backward compatibility.
     * Delegates to computeCandidateDeepMatch and maps to MatchResultResponse.
     *
     * @deprecated Use {@link #computeCandidateDeepMatch(UUID, UUID, UUID, boolean)} instead.
     * @param candidateId UUID of the CandidateProfile
     * @param jobId       UUID of the Job
     * @return MatchResultResponse or null on failure
     */
    @Deprecated
    public MatchResultResponse computeMatch(UUID candidateId, UUID jobId) {
        CandidateDeepMatchResult deepMatch = computeCandidateDeepMatch(candidateId, null, jobId, false);
        if (deepMatch == null) {
            return null;
        }
        return MatchResultResponse.builder()
                .candidateId(deepMatch.getCandidateId())
                .jobId(deepMatch.getJobId())
                .overallScore(deepMatch.getMatchScore())
                .skillScore(deepMatch.getMatchScore())
                .experienceScore(deepMatch.getMatchScore())
                .educationScore(deepMatch.getMatchScore())
                .explanation(!deepMatch.getStrengths().isEmpty() ? deepMatch.getStrengths().get(0) : "Career coaching match analysis.")
                .build();
    }

    /**
     * J5-1: getRecommendations — Get top-K recommended jobs for a candidate.
     * Python ranks jobs by vector similarity using candidate CV embeddings.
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
     * Realistic Interview Flow (Stage 1 — CV & Project Verification):
     * The opening question verifies candidate's actual projects and experience in the CV
     * relevant to the JD, checking credibility before probing skill gaps.
     *
     * @param cvData Extracted CV data (projects, experiences, skills)
     * @param jdData Extracted JD data
     * @return InterviewQuestion or null if AI is unavailable
     */
    public InterviewQuestion generateOpeningQuestion(CvAiData cvData, JdAiData jdData) {
        return generateOpeningQuestion(cvData, jdData, null, null);
    }

    /**
     * J5-1: generateOpeningQuestion (with sessionId).
     *
     * @param cvData    Extracted CV data
     * @param jdData    Extracted JD data
     * @param sessionId UUID of the interview session
     * @return InterviewQuestion or null if AI is unavailable
     */
    public InterviewQuestion generateOpeningQuestion(CvAiData cvData, JdAiData jdData, UUID sessionId) {
        return generateOpeningQuestion(cvData, jdData, null, sessionId);
    }

    /**
     * J5-1: generateOpeningQuestion (with optional skillGap background context).
     *
     * @param cvData   Extracted CV data
     * @param jdData   Extracted JD data
     * @param skillGap List of skills missing or needing verification (optional)
     * @return InterviewQuestion or null if AI is unavailable
     */
    public InterviewQuestion generateOpeningQuestion(CvAiData cvData, JdAiData jdData, List<String> skillGap) {
        return generateOpeningQuestion(cvData, jdData, skillGap, null);
    }

    /**
     * J5-1: generateOpeningQuestion (full parameter signature).
     *
     * @param cvData    Extracted CV data
     * @param jdData    Extracted JD data
     * @param skillGap  List of skills missing or needing verification (optional)
     * @param sessionId UUID of the interview session (optional)
     * @return InterviewQuestion or null if AI is unavailable
     */
    public InterviewQuestion generateOpeningQuestion(CvAiData cvData, JdAiData jdData,
                                                      List<String> skillGap, UUID sessionId) {
        try {
            OpeningQuestionRequest body = OpeningQuestionRequest.builder()
                    .cvData(cvData)
                    .jdData(jdData)
                    .skillGap(skillGap)
                    .sessionId(sessionId != null ? sessionId.toString() : null)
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
     * Evaluates correctness, depth, and relevance; generates score and constructive feedback.
     *
     * @param question       The interview question that was asked
     * @param answer         The candidate's text answer
     * @param sessionContext Full session history and Q&A context
     * @return AnswerEvaluation or null if AI is unavailable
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
                    sessionContext != null ? sessionContext.getSessionId() : null,
                    question != null ? question.getQuestionId() : null);
            return restClient.post()
                    .uri("/internal/interview/evaluate-answer")
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("X-Internal-Key", internalKey)
                    .body(body)
                    .retrieve()
                    .body(AnswerEvaluation.class);
        } catch (RestClientException ex) {
            log.warn("[AI] evaluateAnswer failed. Reason: {}", ex.getMessage());
            return null;
        }
    }

    /**
     * J5-1: generateNextQuestion — Ask Python AI for the next adaptive interview question.
     * Adapts dynamically based on previous responses and scores.
     *
     * @param sessionContext Full session context with previous questions and scores
     * @return Next InterviewQuestion or null if AI is unavailable
     */
    public InterviewQuestion generateNextQuestion(InterviewSessionContext sessionContext) {
        try {
            log.info("[AI] Generating next question: sessionId={}, questionNumber={}",
                    sessionContext != null ? sessionContext.getSessionId() : null,
                    sessionContext != null ? sessionContext.getCurrentQuestionNumber() + 1 : 1);
            return restClient.post()
                    .uri("/internal/interview/next-question")
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("X-Internal-Key", internalKey)
                    .body(sessionContext)
                    .retrieve()
                    .body(InterviewQuestion.class);
        } catch (RestClientException ex) {
            log.warn("[AI] generateNextQuestion failed. Reason: {}", ex.getMessage());
            return null;
        }
    }

    /**
     * J5-1: generateSummary — Ask Python AI to generate final interview summary and assessment.
     * Aggregates all Q&A scores, highlights strengths, weaknesses, and recruiter recommendation.
     *
     * @param sessionId UUID of the interview session
     * @return InterviewSummary or null if AI is unavailable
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
    // CV & JD PROCESSING (Legacy HTTP trigger — will transition to Kafka in J5-2/J5-3)
    // =========================================================================

    /**
     * Trigger Python AI to download, extract, and embed a CV asynchronously.
     * Note: In J5-2/J5-3, this will be handled via Kafka event CV_UPLOADED.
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
                log.warn("[AI] Failed to trigger CV processing: cvId={}. Reason: {}", cvId, ex.getMessage());
            }
        });
    }

    /**
     * Trigger Python AI to parse and embed a Job Description asynchronously.
     * Note: In J5-2/J5-3, this will be handled via Kafka event JOB_PUBLISHED.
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
    // AI ASSISTANT (Real Gemini Chat, JD Generation & CV Summary Optimization)
    // =========================================================================

    public Map<String, Object> assistantChat(Map<String, Object> payload) {
        try {
            return restClient.post()
                    .uri("/internal/assistant/chat")
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("X-Internal-Key", internalKey)
                    .body(payload)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
        } catch (RestClientException ex) {
            log.warn("[AI] assistantChat failed. Reason: {}", ex.getMessage());
            return null;
        }
    }

    public Map<String, Object> generateJd(Map<String, Object> payload) {
        try {
            return restClient.post()
                    .uri("/internal/assistant/generate-jd")
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("X-Internal-Key", internalKey)
                    .body(payload)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
        } catch (RestClientException ex) {
            log.warn("[AI] generateJd failed. Reason: {}", ex.getMessage());
            return null;
        }
    }

    public Map<String, Object> optimizeCvSummary(Map<String, Object> payload) {
        try {
            return restClient.post()
                    .uri("/internal/assistant/optimize-cv-summary")
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("X-Internal-Key", internalKey)
                    .body(payload)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
        } catch (RestClientException ex) {
            log.warn("[AI] optimizeCvSummary failed. Reason: {}", ex.getMessage());
            return null;
        }
    }

    // =========================================================================
    // Internal request records
    // =========================================================================

    private record CandidateDeepMatchRequest(
            @JsonProperty("candidate_id") String candidateId,
            @JsonProperty("cv_id") String cvId,
            @JsonProperty("job_id") String jobId,
            @JsonProperty("force_refresh") boolean forceRefresh,
            @JsonProperty("locale") String locale
    ) {}

    private record RecruiterDeepMatchRequest(
            @JsonProperty("recruiter_id") String recruiterId,
            @JsonProperty("application_id") String applicationId,
            @JsonProperty("job_id") String jobId,
            @JsonProperty("cv_id") String cvId,
            @JsonProperty("force_refresh") boolean forceRefresh,
            @JsonProperty("locale") String locale
    ) {}

    private record SessionSummaryRequest(
            @JsonProperty("session_id") String sessionId
    ) {}
}
