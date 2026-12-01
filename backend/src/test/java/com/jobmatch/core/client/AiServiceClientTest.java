package com.jobmatch.core.client;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.jobmatch.core.client.dto.*;
import com.jobmatch.module.recruitment.dto.JobResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

class AiServiceClientTest {

    private static final String BASE_URL = "http://localhost:8001";
    private static final String INTERNAL_KEY = "test-internal-key-123";

    private MockRestServiceServer mockServer;
    private AiServiceClient client;
    private ObjectMapper objectMapper;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        RestClient.Builder builder = RestClient.builder().baseUrl(BASE_URL);
        mockServer = MockRestServiceServer.bindTo(builder).build();
        client = new AiServiceClient(builder.build(), INTERNAL_KEY);
    }

    @Nested
    @DisplayName("Fast Match Tests")
    class FastMatchTests {

        @Test
        @DisplayName("getFastMatch success returns FastMatchResult")
        void getFastMatch_success() throws Exception {
            UUID candidateId = UUID.randomUUID();
            UUID jobId = UUID.randomUUID();

            FastMatchResult responseDto = FastMatchResult.builder()
                    .candidateId(candidateId)
                    .jobId(jobId)
                    .overallScore(new BigDecimal("0.8500"))
                    .skillScore(new BigDecimal("0.9000"))
                    .experienceScore(new BigDecimal("0.8000"))
                    .educationScore(new BigDecimal("0.8500"))
                    .build();

            mockServer.expect(requestTo(BASE_URL + "/internal/matching/fast-match?candidate_id=" + candidateId + "&job_id=" + jobId))
                    .andExpect(method(HttpMethod.GET))
                    .andExpect(header("X-Internal-Key", INTERNAL_KEY))
                    .andRespond(withSuccess(objectMapper.writeValueAsString(responseDto), MediaType.APPLICATION_JSON));

            FastMatchResult result = client.getFastMatch(candidateId, jobId);

            mockServer.verify();
            assertThat(result).isNotNull();
            assertThat(result.getCandidateId()).isEqualTo(candidateId);
            assertThat(result.getJobId()).isEqualTo(jobId);
            assertThat(result.getOverallScore()).isEqualTo(new BigDecimal("0.8500"));
            assertThat(result.getSkillScore()).isEqualTo(new BigDecimal("0.9000"));
        }

        @Test
        @DisplayName("getFastMatch fails gracefully by returning null")
        void getFastMatch_serverError_returnsNull() {
            UUID candidateId = UUID.randomUUID();
            UUID jobId = UUID.randomUUID();

            mockServer.expect(requestTo(BASE_URL + "/internal/matching/fast-match?candidate_id=" + candidateId + "&job_id=" + jobId))
                    .andExpect(method(HttpMethod.GET))
                    .andExpect(header("X-Internal-Key", INTERNAL_KEY))
                    .andRespond(withServerError());

            FastMatchResult result = client.getFastMatch(candidateId, jobId);

            mockServer.verify();
            assertThat(result).isNull();
        }

        @Test
        @DisplayName("getFastMatch with locale sends Accept-Language header")
        void getFastMatch_withLocale_sendsAcceptLanguageHeader() throws Exception {
            UUID candidateId = UUID.randomUUID();
            UUID jobId = UUID.randomUUID();
            UUID cvId = UUID.randomUUID();

            FastMatchResult responseDto = FastMatchResult.builder()
                    .candidateId(candidateId)
                    .jobId(jobId)
                    .overallScore(new BigDecimal("0.8500"))
                    .explanation("Fast match evaluated in English")
                    .build();

            mockServer.expect(requestTo(BASE_URL + "/internal/matching/fast-match?candidate_id=" + candidateId + "&job_id=" + jobId + "&cv_id=" + cvId))
                    .andExpect(method(HttpMethod.GET))
                    .andExpect(header("X-Internal-Key", INTERNAL_KEY))
                    .andExpect(header(HttpHeaders.ACCEPT_LANGUAGE, "en"))
                    .andRespond(withSuccess(objectMapper.writeValueAsString(responseDto), MediaType.APPLICATION_JSON));

            FastMatchResult result = client.getFastMatch(candidateId, jobId, cvId, "en");

            mockServer.verify();
            assertThat(result).isNotNull();
            assertThat(result.getExplanation()).isEqualTo("Fast match evaluated in English");
        }
    }

    @Nested
    @DisplayName("Deep Match Tests")
    class DeepMatchTests {

        @Test
        @DisplayName("computeCandidateDeepMatch success returns CandidateDeepMatchResult")
        void computeCandidateDeepMatch_success() throws Exception {
            UUID candidateId = UUID.randomUUID();
            UUID cvId = UUID.randomUUID();
            UUID jobId = UUID.randomUUID();

            CandidateDeepMatchResult responseDto = CandidateDeepMatchResult.builder()
                    .candidateId(candidateId)
                    .cvId(cvId)
                    .jobId(jobId)
                    .jdVersion(1)
                    .matchScore(new BigDecimal("0.8750"))
                    .strengths(List.of("Clean code architecture", "Fast learner"))
                    .skillGaps(List.of("Kubernetes", "Kafka"))
                    .cvCustomizationTips(List.of("Highlight Spring Boot microservices"))
                    .interviewTalkingPoints(List.of("Explain design patterns used in projects"))
                    .cached(false)
                    .build();

            mockServer.expect(requestTo(BASE_URL + "/internal/matching/deep-match/candidate"))
                    .andExpect(method(HttpMethod.POST))
                    .andExpect(header("X-Internal-Key", INTERNAL_KEY))
                    .andExpect(header("Content-Type", MediaType.APPLICATION_JSON_VALUE))
                    .andExpect(jsonPath("$.candidate_id").value(candidateId.toString()))
                    .andExpect(jsonPath("$.cv_id").value(cvId.toString()))
                    .andExpect(jsonPath("$.job_id").value(jobId.toString()))
                    .andRespond(withSuccess(objectMapper.writeValueAsString(responseDto), MediaType.APPLICATION_JSON));

            CandidateDeepMatchResult result = client.computeCandidateDeepMatch(candidateId, cvId, jobId, false);

            mockServer.verify();
            assertThat(result).isNotNull();
            assertThat(result.getCandidateId()).isEqualTo(candidateId);
            assertThat(result.getMatchScore()).isEqualTo(new BigDecimal("0.8750"));
            assertThat(result.getSkillGaps()).containsExactly("Kubernetes", "Kafka");
            assertThat(result.getStrengths()).containsExactly("Clean code architecture", "Fast learner");
        }

        @Test
        @DisplayName("computeCandidateDeepMatch fails gracefully by returning null")
        void computeCandidateDeepMatch_failure_returnsNull() {
            UUID candidateId = UUID.randomUUID();
            UUID jobId = UUID.randomUUID();

            mockServer.expect(requestTo(BASE_URL + "/internal/matching/deep-match/candidate"))
                    .andExpect(method(HttpMethod.POST))
                    .andExpect(header("X-Internal-Key", INTERNAL_KEY))
                    .andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE));

            CandidateDeepMatchResult result = client.computeCandidateDeepMatch(candidateId, null, jobId, false);

            mockServer.verify();
            assertThat(result).isNull();
        }

        @Test
        @DisplayName("computeRecruiterDeepMatch success returns RecruiterDeepMatchResult")
        void computeRecruiterDeepMatch_success() throws Exception {
            UUID recruiterId = UUID.randomUUID();
            UUID applicationId = UUID.randomUUID();
            UUID jobId = UUID.randomUUID();
            UUID cvId = UUID.randomUUID();

            RecruiterDeepMatchResult responseDto = RecruiterDeepMatchResult.builder()
                    .recruiterId(recruiterId)
                    .applicationId(applicationId)
                    .jobId(jobId)
                    .cvId(cvId)
                    .jdVersion(1)
                    .hiringRecommendation("STRONG_HIRE")
                    .technicalFitSummary("Solid experience in backend engineering.")
                    .isStale(false)
                    .cached(false)
                    .build();

            mockServer.expect(requestTo(BASE_URL + "/internal/matching/deep-match/recruiter"))
                    .andExpect(method(HttpMethod.POST))
                    .andExpect(header("X-Internal-Key", INTERNAL_KEY))
                    .andExpect(header("Content-Type", MediaType.APPLICATION_JSON_VALUE))
                    .andExpect(jsonPath("$.recruiter_id").value(recruiterId.toString()))
                    .andExpect(jsonPath("$.application_id").value(applicationId.toString()))
                    .andExpect(jsonPath("$.job_id").value(jobId.toString()))
                    .andRespond(withSuccess(objectMapper.writeValueAsString(responseDto), MediaType.APPLICATION_JSON));

            RecruiterDeepMatchResult result = client.computeRecruiterDeepMatch(recruiterId, applicationId, jobId, cvId, false);

            mockServer.verify();
            assertThat(result).isNotNull();
            assertThat(result.getRecruiterId()).isEqualTo(recruiterId);
            assertThat(result.getHiringRecommendation()).isEqualTo("STRONG_HIRE");
        }

        @Test
        @DisplayName("computeCandidateDeepMatch with locale propagates Accept-Language header and body locale")
        void computeCandidateDeepMatch_withLocale_propagatesLocaleAndHeader() throws Exception {
            UUID candidateId = UUID.randomUUID();
            UUID cvId = UUID.randomUUID();
            UUID jobId = UUID.randomUUID();

            CandidateDeepMatchResult responseDto = CandidateDeepMatchResult.builder()
                    .candidateId(candidateId)
                    .cvId(cvId)
                    .jobId(jobId)
                    .jdVersion(1)
                    .matchScore(new BigDecimal("0.9000"))
                    .strengths(List.of("Strong Java background"))
                    .skillGaps(List.of("Kubernetes"))
                    .build();

            mockServer.expect(requestTo(BASE_URL + "/internal/matching/deep-match/candidate"))
                    .andExpect(method(HttpMethod.POST))
                    .andExpect(header("X-Internal-Key", INTERNAL_KEY))
                    .andExpect(header("Accept-Language", "en"))
                    .andExpect(jsonPath("$.candidate_id").value(candidateId.toString()))
                    .andExpect(jsonPath("$.locale").value("en"))
                    .andRespond(withSuccess(objectMapper.writeValueAsString(responseDto), MediaType.APPLICATION_JSON));

            CandidateDeepMatchResult result = client.computeCandidateDeepMatch(candidateId, cvId, jobId, false, "en");

            mockServer.verify();
            assertThat(result).isNotNull();
            assertThat(result.getStrengths()).containsExactly("Strong Java background");
        }

        @Test
        @DisplayName("computeRecruiterDeepMatch with locale propagates Accept-Language header and body locale")
        void computeRecruiterDeepMatch_withLocale_propagatesLocaleAndHeader() throws Exception {
            UUID recruiterId = UUID.randomUUID();
            UUID applicationId = UUID.randomUUID();
            UUID jobId = UUID.randomUUID();
            UUID cvId = UUID.randomUUID();

            RecruiterDeepMatchResult responseDto = RecruiterDeepMatchResult.builder()
                    .recruiterId(recruiterId)
                    .applicationId(applicationId)
                    .jobId(jobId)
                    .cvId(cvId)
                    .jdVersion(1)
                    .hiringRecommendation("YES")
                    .build();

            mockServer.expect(requestTo(BASE_URL + "/internal/matching/deep-match/recruiter"))
                    .andExpect(method(HttpMethod.POST))
                    .andExpect(header("X-Internal-Key", INTERNAL_KEY))
                    .andExpect(header("Accept-Language", "en"))
                    .andExpect(jsonPath("$.recruiter_id").value(recruiterId.toString()))
                    .andExpect(jsonPath("$.locale").value("en"))
                    .andRespond(withSuccess(objectMapper.writeValueAsString(responseDto), MediaType.APPLICATION_JSON));

            RecruiterDeepMatchResult result = client.computeRecruiterDeepMatch(recruiterId, applicationId, jobId, cvId, false, "en");

            mockServer.verify();
            assertThat(result).isNotNull();
            assertThat(result.getHiringRecommendation()).isEqualTo("YES");
        }
    }

    @Nested
    @DisplayName("Recommendations Tests")
    class RecommendationsTests {

        @Test
        @DisplayName("getRecommendations returns list of jobs")
        void getRecommendations_success() throws Exception {
            UUID candidateId = UUID.randomUUID();
            JobResponse job1 = JobResponse.builder().id(UUID.randomUUID()).title("Senior Java Engineer").build();
            JobResponse job2 = JobResponse.builder().id(UUID.randomUUID()).title("Backend Architect").build();

            mockServer.expect(requestTo(BASE_URL + "/internal/matching/recommendations?candidate_id=" + candidateId + "&limit=5"))
                    .andExpect(method(HttpMethod.GET))
                    .andExpect(header("X-Internal-Key", INTERNAL_KEY))
                    .andRespond(withSuccess(objectMapper.writeValueAsString(List.of(job1, job2)), MediaType.APPLICATION_JSON));

            List<JobResponse> recommendations = client.getRecommendations(candidateId, 5);

            mockServer.verify();
            assertThat(recommendations).hasSize(2);
            assertThat(recommendations.get(0).getTitle()).isEqualTo("Senior Java Engineer");
        }

        @Test
        @DisplayName("getRecommendations fails gracefully by returning empty list")
        void getRecommendations_failure_returnsEmptyList() {
            UUID candidateId = UUID.randomUUID();

            mockServer.expect(requestTo(BASE_URL + "/internal/matching/recommendations?candidate_id=" + candidateId + "&limit=5"))
                    .andExpect(method(HttpMethod.GET))
                    .andRespond(withServerError());

            List<JobResponse> recommendations = client.getRecommendations(candidateId, 5);

            mockServer.verify();
            assertThat(recommendations).isEmpty();
        }
    }

    @Nested
    @DisplayName("AI Interview Tests")
    class InterviewTests {

        @Test
        @DisplayName("generateOpeningQuestion success without sessionId")
        void generateOpeningQuestion_withoutSessionId_success() throws Exception {
            CvAiData cvData = CvAiData.builder().candidateName("John Doe").skills(List.of("Java", "Spring")).build();
            JdAiData jdData = JdAiData.builder().jobTitle("Java Backend Engineer").build();
            List<String> skillGap = List.of("Docker");

            InterviewQuestion question = InterviewQuestion.builder()
                    .questionId(UUID.randomUUID())
                    .content("Can you explain how you use Docker in CI/CD pipelines?")
                    .type("TECHNICAL")
                    .relatedSkill("Docker")
                    .sequenceNumber(1)
                    .build();

            mockServer.expect(requestTo(BASE_URL + "/internal/interview/opening-question"))
                    .andExpect(method(HttpMethod.POST))
                    .andExpect(header("X-Internal-Key", INTERNAL_KEY))
                    .andExpect(jsonPath("$.skill_gap[0]").value("Docker"))
                    .andRespond(withSuccess(objectMapper.writeValueAsString(question), MediaType.APPLICATION_JSON));

            InterviewQuestion result = client.generateOpeningQuestion(cvData, jdData, skillGap);

            mockServer.verify();
            assertThat(result).isNotNull();
            assertThat(result.getContent()).contains("Docker");
            assertThat(result.getType()).isEqualTo("TECHNICAL");
        }

        @Test
        @DisplayName("generateOpeningQuestion success for CV and project verification (no skill gap)")
        void generateOpeningQuestion_cvVerification_success() throws Exception {
            CvAiData cvData = CvAiData.builder().candidateName("Alex").summary("Fullstack Dev with 4 years building fintech apps").build();
            JdAiData jdData = JdAiData.builder().jobTitle("Senior Backend Engineer").build();

            InterviewQuestion question = InterviewQuestion.builder()
                    .questionId(UUID.randomUUID())
                    .content("Can you share details about the payment gateway project mentioned in your CV?")
                    .type("PROJECT_VERIFICATION")
                    .sequenceNumber(1)
                    .build();

            mockServer.expect(requestTo(BASE_URL + "/internal/interview/opening-question"))
                    .andExpect(method(HttpMethod.POST))
                    .andExpect(header("X-Internal-Key", INTERNAL_KEY))
                    .andRespond(withSuccess(objectMapper.writeValueAsString(question), MediaType.APPLICATION_JSON));

            InterviewQuestion result = client.generateOpeningQuestion(cvData, jdData);

            mockServer.verify();
            assertThat(result).isNotNull();
            assertThat(result.getContent()).contains("payment gateway");
        }

        @Test
        @DisplayName("generateOpeningQuestion success with sessionId")
        void generateOpeningQuestion_withSessionId_success() throws Exception {
            UUID sessionId = UUID.randomUUID();
            CvAiData cvData = CvAiData.builder().candidateName("Jane Doe").skills(List.of("Python")).build();
            JdAiData jdData = JdAiData.builder().jobTitle("AI Engineer").build();
            List<String> skillGap = List.of("FastAPI");

            InterviewQuestion question = InterviewQuestion.builder()
                    .questionId(UUID.randomUUID())
                    .content("How do you handle dependency injection in FastAPI?")
                    .type("TECHNICAL")
                    .sequenceNumber(1)
                    .build();

            mockServer.expect(requestTo(BASE_URL + "/internal/interview/opening-question"))
                    .andExpect(method(HttpMethod.POST))
                    .andExpect(jsonPath("$.session_id").value(sessionId.toString()))
                    .andRespond(withSuccess(objectMapper.writeValueAsString(question), MediaType.APPLICATION_JSON));

            InterviewQuestion result = client.generateOpeningQuestion(cvData, jdData, skillGap, sessionId);

            mockServer.verify();
            assertThat(result).isNotNull();
            assertThat(result.getContent()).contains("FastAPI");
        }

        @Test
        @DisplayName("evaluateAnswer success")
        void evaluateAnswer_success() throws Exception {
            InterviewQuestion question = InterviewQuestion.builder()
                    .questionId(UUID.randomUUID())
                    .content("What is CAP theorem?")
                    .type("TECHNICAL")
                    .sequenceNumber(1)
                    .build();

            InterviewSessionContext context = InterviewSessionContext.builder()
                    .sessionId(UUID.randomUUID())
                    .currentQuestionNumber(1)
                    .maxQuestions(5)
                    .build();

            AnswerEvaluation evaluation = AnswerEvaluation.builder()
                    .questionId(question.getQuestionId())
                    .score(0.9)
                    .feedback("Accurate explanation of consistency vs availability trade-offs.")
                    .strengthNoted("Clear distinction between CP and AP systems.")
                    .improvementArea("Could provide practical database examples.")
                    .isComplete(false)
                    .build();

            mockServer.expect(requestTo(BASE_URL + "/internal/interview/evaluate-answer"))
                    .andExpect(method(HttpMethod.POST))
                    .andExpect(header("X-Internal-Key", INTERNAL_KEY))
                    .andExpect(jsonPath("$.answer").value("Consistency, Availability, Partition tolerance..."))
                    .andRespond(withSuccess(objectMapper.writeValueAsString(evaluation), MediaType.APPLICATION_JSON));

            AnswerEvaluation result = client.evaluateAnswer(question, "Consistency, Availability, Partition tolerance...", context);

            mockServer.verify();
            assertThat(result).isNotNull();
            assertThat(result.getScore()).isEqualTo(0.9);
            assertThat(result.getFeedback()).contains("Accurate explanation");
        }

        @Test
        @DisplayName("generateNextQuestion success")
        void generateNextQuestion_success() throws Exception {
            InterviewSessionContext context = InterviewSessionContext.builder()
                    .sessionId(UUID.randomUUID())
                    .currentQuestionNumber(2)
                    .maxQuestions(5)
                    .build();

            InterviewQuestion nextQ = InterviewQuestion.builder()
                    .questionId(UUID.randomUUID())
                    .content("How do you handle database migration rollbacks in production?")
                    .type("TECHNICAL")
                    .sequenceNumber(3)
                    .build();

            mockServer.expect(requestTo(BASE_URL + "/internal/interview/next-question"))
                    .andExpect(method(HttpMethod.POST))
                    .andExpect(header("X-Internal-Key", INTERNAL_KEY))
                    .andRespond(withSuccess(objectMapper.writeValueAsString(nextQ), MediaType.APPLICATION_JSON));

            InterviewQuestion result = client.generateNextQuestion(context);

            mockServer.verify();
            assertThat(result).isNotNull();
            assertThat(result.getSequenceNumber()).isEqualTo(3);
        }

        @Test
        @DisplayName("generateSummary success")
        void generateSummary_success() throws Exception {
            UUID sessionId = UUID.randomUUID();

            InterviewSummary summary = InterviewSummary.builder()
                    .sessionId(sessionId)
                    .overallScore(0.88)
                    .overallAssessment("The candidate demonstrates strong software architecture skills.")
                    .strengths(List.of("System design", "Problem solving"))
                    .weaknesses(List.of("Cloud security details"))
                    .skillGaps(List.of())
                    .recommendation("RECOMMEND")
                    .recruiterNote("Proceed to final interview with team lead.")
                    .build();

            mockServer.expect(requestTo(BASE_URL + "/internal/interview/summary"))
                    .andExpect(method(HttpMethod.POST))
                    .andExpect(header("X-Internal-Key", INTERNAL_KEY))
                    .andExpect(jsonPath("$.session_id").value(sessionId.toString()))
                    .andRespond(withSuccess(objectMapper.writeValueAsString(summary), MediaType.APPLICATION_JSON));

            InterviewSummary result = client.generateSummary(sessionId);

            mockServer.verify();
            assertThat(result).isNotNull();
            assertThat(result.getOverallScore()).isEqualTo(0.88);
            assertThat(result.getRecommendation()).isEqualTo("RECOMMEND");
        }
    }

    @Nested
    @DisplayName("CV & JD Process Async Tests")
    class AsyncProcessTests {

        @Test
        @DisplayName("processCv fires async POST request")
        void processCv_asyncRequest() {
            UUID cvId = UUID.randomUUID();
            UUID candidateId = UUID.randomUUID();
            String objectKey = "cvs/resume.pdf";

            mockServer.expect(requestTo(BASE_URL + "/internal/cv/process"))
                    .andExpect(method(HttpMethod.POST))
                    .andExpect(header("X-Internal-Key", INTERNAL_KEY))
                    .andExpect(jsonPath("$.cvId").value(cvId.toString()))
                    .andRespond(withSuccess());

            CompletableFuture<Void> future = client.processCv(cvId, objectKey, candidateId);
            future.join();

            mockServer.verify();
        }

        @Test
        @DisplayName("processJd fires async POST request")
        void processJd_asyncRequest() {
            UUID jobId = UUID.randomUUID();
            String desc = "Java Developer Job Description";

            mockServer.expect(requestTo(BASE_URL + "/internal/jd/process"))
                    .andExpect(method(HttpMethod.POST))
                    .andExpect(header("X-Internal-Key", INTERNAL_KEY))
                    .andExpect(jsonPath("$.jobId").value(jobId.toString()))
                    .andRespond(withSuccess());

            CompletableFuture<Void> future = client.processJd(jobId, desc);
            future.join();

            mockServer.verify();
        }
    }
}
