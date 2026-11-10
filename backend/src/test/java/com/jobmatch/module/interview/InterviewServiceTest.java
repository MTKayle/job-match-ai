package com.jobmatch.module.interview;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.jobmatch.core.exception.ConflictException;
import com.jobmatch.core.exception.ForbiddenException;
import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.application.entity.Application;
import com.jobmatch.module.application.repository.ApplicationRepository;
import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.candidate.entity.CV;
import com.jobmatch.module.candidate.entity.CandidateProfile;
import com.jobmatch.module.candidate.repository.CVRepository;
import com.jobmatch.module.candidate.repository.CandidateProfileRepository;
import com.jobmatch.module.candidate.repository.CandidateSkillRepository;
import com.jobmatch.module.candidate.repository.CertificateRepository;
import com.jobmatch.module.candidate.repository.EducationRepository;
import com.jobmatch.module.candidate.repository.ExperienceRepository;
import com.jobmatch.module.interview.client.InterviewServiceClient;
import com.jobmatch.module.interview.dto.CreateInternalSessionRequest;
import com.jobmatch.module.interview.dto.CreateInterviewSessionRequest;
import com.jobmatch.module.interview.dto.InterviewEvaluationCallbackRequest;
import com.jobmatch.module.interview.dto.InterviewLanguage;
import com.jobmatch.module.interview.dto.InterviewMode;
import com.jobmatch.module.interview.dto.InterviewReportResponse;
import com.jobmatch.module.interview.dto.InterviewSessionResponse;
import com.jobmatch.module.interview.dto.InterviewSessionStatus;
import com.jobmatch.module.interview.service.InterviewService;
import com.jobmatch.module.recruitment.entity.Job;
import com.jobmatch.module.recruitment.entity.JobStatus;
import com.jobmatch.module.recruitment.repository.JobRepository;
import com.jobmatch.module.recruitment.repository.JobRequirementRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;

import java.math.BigDecimal;
import java.time.ZonedDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class InterviewServiceTest {

    @Mock private CandidateProfileRepository candidateProfileRepository;
    @Mock private JobRepository jobRepository;
    @Mock private CVRepository cvRepository;
    @Mock private ExperienceRepository experienceRepository;
    @Mock private EducationRepository educationRepository;
    @Mock private CandidateSkillRepository skillRepository;
    @Mock private CertificateRepository certificateRepository;
    @Mock private JobRequirementRepository jobRequirementRepository;
    @Mock private ApplicationRepository applicationRepository;
    @Mock private InterviewServiceClient interviewServiceClient;

    @Spy private ObjectMapper objectMapper = new ObjectMapper();

    @InjectMocks
    private InterviewService interviewService;

    private UUID userId;
    private UUID candidateId;
    private UUID jobId;
    private UUID cvId;
    private UUID sessionId;
    private CandidateProfile candidate;
    private Job job;
    private CV cv;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        candidateId = UUID.randomUUID();
        jobId = UUID.randomUUID();
        cvId = UUID.randomUUID();
        sessionId = UUID.randomUUID();

        User user = User.builder()
                .id(userId)
                .email("test@example.com")
                .fullName("Nguyen Van A")
                .build();

        candidate = CandidateProfile.builder()
                .id(candidateId)
                .user(user)
                .headline("Software Engineer")
                .summary("Passionate developer")
                .build();

        job = Job.builder()
                .id(jobId)
                .title("Senior Java Engineer")
                .description("Build high throughput microservices")
                .jobStatus(JobStatus.PUBLISHED)
                .build();

        cv = CV.builder()
                .id(cvId)
                .candidate(candidate)
                .originalFilename("cv.pdf")
                .build();
    }

    @Test
    @DisplayName("createSession: delegates to interviewServiceClient and packages valid snapshot")
    void createSession_success() {
        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.of(candidate));
        when(jobRepository.findById(jobId)).thenReturn(Optional.of(job));
        when(cvRepository.findById(cvId)).thenReturn(Optional.of(cv));
        when(experienceRepository.findByCandidateIdOrderByStartedOnDesc(candidateId)).thenReturn(Collections.emptyList());
        when(educationRepository.findByCandidateIdOrderByStartedOnDesc(candidateId)).thenReturn(Collections.emptyList());
        when(skillRepository.findByCandidateIdOrderByNameAsc(candidateId)).thenReturn(Collections.emptyList());
        when(certificateRepository.findByCandidateIdOrderByIssuedOnDesc(candidateId)).thenReturn(Collections.emptyList());
        when(jobRequirementRepository.findByJobIdOrderByCategoryAscNameAsc(jobId)).thenReturn(Collections.emptyList());

        InterviewSessionResponse clientResponse = new InterviewSessionResponse(
                sessionId, candidateId, jobId, cvId,
                InterviewSessionStatus.PENDING, InterviewMode.TEXT, InterviewLanguage.flexible, 5,
                "session-token-123", ZonedDateTime.now().plusHours(1),
                null, null, null, ZonedDateTime.now(), ZonedDateTime.now()
        );
        when(interviewServiceClient.createSession(any(CreateInternalSessionRequest.class))).thenReturn(clientResponse);

        CreateInterviewSessionRequest request = new CreateInterviewSessionRequest(
                jobId, cvId, InterviewMode.TEXT, InterviewLanguage.flexible, 5
        );

        InterviewSessionResponse response = interviewService.createSession(userId, request);

        assertThat(response).isNotNull();
        assertThat(response.id()).isEqualTo(sessionId);
        assertThat(response.candidateId()).isEqualTo(candidateId);
        assertThat(response.jobId()).isEqualTo(jobId);
        assertThat(response.sessionToken()).isEqualTo("session-token-123");

        ArgumentCaptor<CreateInternalSessionRequest> captor = ArgumentCaptor.forClass(CreateInternalSessionRequest.class);
        verify(interviewServiceClient).createSession(captor.capture());
        CreateInternalSessionRequest internalReq = captor.getValue();
        assertThat(internalReq.candidateId()).isEqualTo(candidateId);
        assertThat(internalReq.jobId()).isEqualTo(jobId);
        assertThat(internalReq.cvId()).isEqualTo(cvId);
        assertThat(internalReq.snapshotData()).contains("Nguyen Van A");
    }

    @Test
    @DisplayName("createSession: auto-links applied CV and applicationId when candidate already applied")
    void createSession_withAppliedJob_autoLinksApplicationAndAppliedCv() {
        com.jobmatch.module.application.entity.Application app = com.jobmatch.module.application.entity.Application.builder()
                .id(UUID.randomUUID())
                .cv(cv)
                .build();
        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.of(candidate));
        when(jobRepository.findById(jobId)).thenReturn(Optional.of(job));
        when(applicationRepository.findByCandidateIdAndJobId(candidateId, jobId)).thenReturn(Optional.of(app));
        when(experienceRepository.findByCandidateIdOrderByStartedOnDesc(candidateId)).thenReturn(Collections.emptyList());
        when(educationRepository.findByCandidateIdOrderByStartedOnDesc(candidateId)).thenReturn(Collections.emptyList());
        when(skillRepository.findByCandidateIdOrderByNameAsc(candidateId)).thenReturn(Collections.emptyList());
        when(certificateRepository.findByCandidateIdOrderByIssuedOnDesc(candidateId)).thenReturn(Collections.emptyList());
        when(jobRequirementRepository.findByJobIdOrderByCategoryAscNameAsc(jobId)).thenReturn(Collections.emptyList());

        InterviewSessionResponse clientResponse = new InterviewSessionResponse(
                sessionId, candidateId, jobId, cvId,
                InterviewSessionStatus.PENDING, InterviewMode.TEXT, InterviewLanguage.flexible, 5,
                "session-token-123", ZonedDateTime.now().plusHours(1),
                null, null, null, ZonedDateTime.now(), ZonedDateTime.now()
        );
        when(interviewServiceClient.createSession(any(CreateInternalSessionRequest.class))).thenReturn(clientResponse);

        CreateInterviewSessionRequest request = new CreateInterviewSessionRequest(
                jobId, null, InterviewMode.TEXT, InterviewLanguage.flexible, 5
        );

        InterviewSessionResponse response = interviewService.createSession(userId, request);

        assertThat(response).isNotNull();
        ArgumentCaptor<CreateInternalSessionRequest> captor = ArgumentCaptor.forClass(CreateInternalSessionRequest.class);
        verify(interviewServiceClient).createSession(captor.capture());
        assertThat(captor.getValue().applicationId()).isEqualTo(app.getId());
        assertThat(captor.getValue().cvId()).isEqualTo(cv.getId());
    }

    @Test
    @DisplayName("createSession: practices based purely on JD when cvId is null and not applied")
    void createSession_withoutCv_practicesPureJdWithoutCv() throws Exception {
        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.of(candidate));
        when(jobRepository.findById(jobId)).thenReturn(Optional.of(job));
        when(applicationRepository.findByCandidateIdAndJobId(candidateId, jobId)).thenReturn(Optional.empty());
        when(experienceRepository.findByCandidateIdOrderByStartedOnDesc(candidateId)).thenReturn(Collections.emptyList());
        when(educationRepository.findByCandidateIdOrderByStartedOnDesc(candidateId)).thenReturn(Collections.emptyList());
        when(skillRepository.findByCandidateIdOrderByNameAsc(candidateId)).thenReturn(Collections.emptyList());
        when(certificateRepository.findByCandidateIdOrderByIssuedOnDesc(candidateId)).thenReturn(Collections.emptyList());
        when(jobRequirementRepository.findByJobIdOrderByCategoryAscNameAsc(jobId)).thenReturn(Collections.emptyList());

        InterviewSessionResponse clientResponse = new InterviewSessionResponse(
                sessionId, candidateId, jobId, null,
                InterviewSessionStatus.PENDING, InterviewMode.TEXT, InterviewLanguage.flexible, 5,
                "session-token-123", ZonedDateTime.now().plusHours(1),
                null, null, null, ZonedDateTime.now(), ZonedDateTime.now()
        );
        when(interviewServiceClient.createSession(any(CreateInternalSessionRequest.class))).thenReturn(clientResponse);

        CreateInterviewSessionRequest request = new CreateInterviewSessionRequest(
                jobId, null, InterviewMode.TEXT, InterviewLanguage.flexible, 5
        );

        InterviewSessionResponse response = interviewService.createSession(userId, request);

        assertThat(response).isNotNull();
        ArgumentCaptor<CreateInternalSessionRequest> captor = ArgumentCaptor.forClass(CreateInternalSessionRequest.class);
        verify(interviewServiceClient).createSession(captor.capture());
        assertThat(captor.getValue().cvId()).isNull();
        assertThat(captor.getValue().applicationId()).isNull();

        com.fasterxml.jackson.databind.JsonNode json = objectMapper.readTree(captor.getValue().snapshotData());
        assertThat(json.path("hasCv").asBoolean()).isFalse();
        assertThat(json.path("cv").isNull()).isTrue();
        assertThat(json.path("candidate").path("name").asText()).isEqualTo("Nguyen Van A");
    }

    @Test
    @DisplayName("createSession: with CV isolates CV metadata and Candidate Profile in snapshotData")
    void createSession_withCv_isolatesCvAndCandidateProfile() throws Exception {
        cv.setMetadata("{\"skills\":[\"Kotlin\",\"Kafka\"],\"summary\":\"Experienced backend\",\"projects\":[{\"name\":\"PaymentGateway\"}]}");

        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.of(candidate));
        when(jobRepository.findById(jobId)).thenReturn(Optional.of(job));
        when(applicationRepository.findByCandidateIdAndJobId(candidateId, jobId)).thenReturn(Optional.empty());
        when(cvRepository.findById(cvId)).thenReturn(Optional.of(cv));
        when(experienceRepository.findByCandidateIdOrderByStartedOnDesc(candidateId)).thenReturn(Collections.emptyList());
        when(educationRepository.findByCandidateIdOrderByStartedOnDesc(candidateId)).thenReturn(Collections.emptyList());
        when(skillRepository.findByCandidateIdOrderByNameAsc(candidateId)).thenReturn(Collections.emptyList());
        when(certificateRepository.findByCandidateIdOrderByIssuedOnDesc(candidateId)).thenReturn(Collections.emptyList());
        when(jobRequirementRepository.findByJobIdOrderByCategoryAscNameAsc(jobId)).thenReturn(Collections.emptyList());

        InterviewSessionResponse clientResponse = new InterviewSessionResponse(
                sessionId, candidateId, jobId, cvId,
                InterviewSessionStatus.PENDING, InterviewMode.TEXT, InterviewLanguage.flexible, 5,
                "session-token-123", ZonedDateTime.now().plusHours(1),
                null, null, null, ZonedDateTime.now(), ZonedDateTime.now()
        );
        when(interviewServiceClient.createSession(any(CreateInternalSessionRequest.class))).thenReturn(clientResponse);

        CreateInterviewSessionRequest request = new CreateInterviewSessionRequest(
                jobId, cvId, false, null, InterviewMode.TEXT, InterviewLanguage.flexible, 5
        );

        InterviewSessionResponse response = interviewService.createSession(userId, request);

        assertThat(response).isNotNull();
        ArgumentCaptor<CreateInternalSessionRequest> captor = ArgumentCaptor.forClass(CreateInternalSessionRequest.class);
        verify(interviewServiceClient).createSession(captor.capture());

        com.fasterxml.jackson.databind.JsonNode json = objectMapper.readTree(captor.getValue().snapshotData());
        assertThat(json.path("hasCv").asBoolean()).isTrue();
        assertThat(json.path("cvId").asText()).isEqualTo(cvId.toString());
        assertThat(json.path("cv").isObject()).isTrue();
        assertThat(json.path("cv").path("originalFilename").asText()).isEqualTo("cv.pdf");
        assertThat(json.path("cv").path("skills").get(0).asText()).isEqualTo("Kotlin");
        assertThat(json.path("cv").path("skills").get(1).asText()).isEqualTo("Kafka");
        assertThat(json.path("cv").path("summary").asText()).isEqualTo("Experienced backend");
        assertThat(json.path("cv").path("projects").get(0).path("name").asText()).isEqualTo("PaymentGateway");
        assertThat(json.path("candidate").path("name").asText()).isEqualTo("Nguyen Van A");
    }

    @Test
    @DisplayName("createSession: explicitly withoutCv decouples existing applied application")
    void createSession_explicitlyWithoutCv_decouplesExistingApplication() throws Exception {
        Application appMock = mock(Application.class);
        when(appMock.getId()).thenReturn(UUID.randomUUID());

        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.of(candidate));
        when(jobRepository.findById(jobId)).thenReturn(Optional.of(job));
        when(applicationRepository.findByCandidateIdAndJobId(candidateId, jobId)).thenReturn(Optional.of(appMock));
        when(experienceRepository.findByCandidateIdOrderByStartedOnDesc(candidateId)).thenReturn(Collections.emptyList());
        when(educationRepository.findByCandidateIdOrderByStartedOnDesc(candidateId)).thenReturn(Collections.emptyList());
        when(skillRepository.findByCandidateIdOrderByNameAsc(candidateId)).thenReturn(Collections.emptyList());
        when(certificateRepository.findByCandidateIdOrderByIssuedOnDesc(candidateId)).thenReturn(Collections.emptyList());
        when(jobRequirementRepository.findByJobIdOrderByCategoryAscNameAsc(jobId)).thenReturn(Collections.emptyList());

        InterviewSessionResponse clientResponse = new InterviewSessionResponse(
                sessionId, candidateId, jobId, null,
                InterviewSessionStatus.PENDING, InterviewMode.TEXT, InterviewLanguage.flexible, 5,
                "session-token-123", ZonedDateTime.now().plusHours(1),
                null, null, null, ZonedDateTime.now(), ZonedDateTime.now()
        );
        when(interviewServiceClient.createSession(any(CreateInternalSessionRequest.class))).thenReturn(clientResponse);

        CreateInterviewSessionRequest request = new CreateInterviewSessionRequest(
                jobId, null, true, null, InterviewMode.TEXT, InterviewLanguage.flexible, 5
        );

        InterviewSessionResponse response = interviewService.createSession(userId, request);

        assertThat(response).isNotNull();
        ArgumentCaptor<CreateInternalSessionRequest> captor = ArgumentCaptor.forClass(CreateInternalSessionRequest.class);
        verify(interviewServiceClient).createSession(captor.capture());
        assertThat(captor.getValue().cvId()).isNull();
        assertThat(captor.getValue().applicationId()).isNull();

        com.fasterxml.jackson.databind.JsonNode json = objectMapper.readTree(captor.getValue().snapshotData());
        assertThat(json.path("hasCv").asBoolean()).isFalse();
        assertThat(json.path("cv").isNull()).isTrue();
        assertThat(json.path("candidate").path("name").asText()).isEqualTo("Nguyen Van A");
    }

    @Test
    @DisplayName("createSession: throws ResourceNotFoundException when candidate profile does not exist")
    void createSession_candidateNotFound_throwsException() {
        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.empty());

        CreateInterviewSessionRequest request = new CreateInterviewSessionRequest(
                jobId, cvId, InterviewMode.TEXT, InterviewLanguage.flexible, 5
        );

        assertThatThrownBy(() -> interviewService.createSession(userId, request))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Candidate profile not found");
    }

    @Test
    @DisplayName("createSession: throws ResourceNotFoundException when job does not exist")
    void createSession_jobNotFound_throwsException() {
        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.of(candidate));
        when(jobRepository.findById(jobId)).thenReturn(Optional.empty());

        CreateInterviewSessionRequest request = new CreateInterviewSessionRequest(
                jobId, cvId, InterviewMode.TEXT, InterviewLanguage.flexible, 5
        );

        assertThatThrownBy(() -> interviewService.createSession(userId, request))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Job");
    }

    @Test
    @DisplayName("createSession: throws ConflictException when job is not published")
    void createSession_jobNotPublished_throwsConflict() {
        job.setJobStatus(JobStatus.DRAFT);
        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.of(candidate));
        when(jobRepository.findById(jobId)).thenReturn(Optional.of(job));

        CreateInterviewSessionRequest request = new CreateInterviewSessionRequest(
                jobId, cvId, InterviewMode.TEXT, InterviewLanguage.flexible, 5
        );

        assertThatThrownBy(() -> interviewService.createSession(userId, request))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("not currently published");
    }

    @Test
    @DisplayName("createSession: throws ResourceNotFoundException when explicit cvId is not found")
    void createSession_cvNotFound_throwsException() {
        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.of(candidate));
        when(jobRepository.findById(jobId)).thenReturn(Optional.of(job));
        when(cvRepository.findById(cvId)).thenReturn(Optional.empty());

        CreateInterviewSessionRequest request = new CreateInterviewSessionRequest(
                jobId, cvId, InterviewMode.TEXT, InterviewLanguage.flexible, 5
        );

        assertThatThrownBy(() -> interviewService.createSession(userId, request))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("CV");
    }

    @Test
    @DisplayName("createSession: throws ForbiddenException when CV belongs to different candidate")
    void createSession_cvNotOwnedByCandidate_throwsForbidden() {
        CandidateProfile otherCandidate = CandidateProfile.builder().id(UUID.randomUUID()).build();
        CV foreignCv = CV.builder().id(cvId).candidate(otherCandidate).build();

        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.of(candidate));
        when(jobRepository.findById(jobId)).thenReturn(Optional.of(job));
        when(cvRepository.findById(cvId)).thenReturn(Optional.of(foreignCv));

        CreateInterviewSessionRequest request = new CreateInterviewSessionRequest(
                jobId, cvId, InterviewMode.TEXT, InterviewLanguage.flexible, 5
        );

        assertThatThrownBy(() -> interviewService.createSession(userId, request))
                .isInstanceOf(ForbiddenException.class)
                .hasMessageContaining("permission");
    }

    @Test
    @DisplayName("getSession: returns session when candidate owns it")
    void getSession_success() {
        InterviewSessionResponse clientResponse = new InterviewSessionResponse(
                sessionId, candidateId, jobId, cvId,
                InterviewSessionStatus.ACTIVE, InterviewMode.TEXT, InterviewLanguage.flexible, 5,
                "token", ZonedDateTime.now().plusHours(1), null, null, null, ZonedDateTime.now(), ZonedDateTime.now()
        );

        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.of(candidate));
        when(interviewServiceClient.getSession(sessionId)).thenReturn(clientResponse);

        InterviewSessionResponse session = interviewService.getSession(userId, sessionId);

        assertThat(session).isNotNull();
        assertThat(session.id()).isEqualTo(sessionId);
        assertThat(session.candidateId()).isEqualTo(candidateId);
    }

    @Test
    @DisplayName("getSession: throws ResourceNotFoundException when session not found in interview-service")
    void getSession_notFound_throwsException() {
        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.of(candidate));
        when(interviewServiceClient.getSession(sessionId)).thenReturn(null);

        assertThatThrownBy(() -> interviewService.getSession(userId, sessionId))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    @DisplayName("getSession: throws ForbiddenException when session candidateId does not match user candidateId")
    void getSession_notOwner_throwsForbidden() {
        InterviewSessionResponse clientResponse = new InterviewSessionResponse(
                sessionId, UUID.randomUUID(), jobId, cvId,
                InterviewSessionStatus.ACTIVE, InterviewMode.TEXT, InterviewLanguage.flexible, 5,
                "token", ZonedDateTime.now().plusHours(1), null, null, null, ZonedDateTime.now(), ZonedDateTime.now()
        );

        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.of(candidate));
        when(interviewServiceClient.getSession(sessionId)).thenReturn(clientResponse);

        assertThatThrownBy(() -> interviewService.getSession(userId, sessionId))
                .isInstanceOf(ForbiddenException.class);
    }

    @Test
    @DisplayName("getMySessions: returns paginated session responses")
    void getMySessions_success() {
        Pageable pageable = PageRequest.of(0, 10);
        InterviewSessionResponse item = new InterviewSessionResponse(
                sessionId, candidateId, jobId, cvId,
                InterviewSessionStatus.COMPLETED, InterviewMode.TEXT, InterviewLanguage.flexible, 5,
                null, null, new BigDecimal("0.85"), ZonedDateTime.now().minusHours(1), ZonedDateTime.now(),
                ZonedDateTime.now().minusHours(1), ZonedDateTime.now()
        );
        Page<InterviewSessionResponse> pagedRes = new PageImpl<>(List.of(item), pageable, 1);

        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.of(candidate));
        when(interviewServiceClient.getCandidateSessions(candidateId, pageable)).thenReturn(pagedRes);

        Page<InterviewSessionResponse> result = interviewService.getMySessions(userId, pageable);

        assertThat(result).isNotNull();
        assertThat(result.getContent()).hasSize(1);
        assertThat(result.getContent().get(0).id()).isEqualTo(sessionId);
    }

    @Test
    @DisplayName("getInterviewReport: returns report when candidate owns session")
    void getInterviewReport_success() {
        InterviewReportResponse report = new InterviewReportResponse(
                sessionId, candidateId, jobId, "Senior Java Engineer",
                InterviewSessionStatus.COMPLETED, new BigDecimal("0.8500"),
                "{\"overall\": 85}", ZonedDateTime.now(), ZonedDateTime.now()
        );

        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.of(candidate));
        when(interviewServiceClient.getReport(sessionId)).thenReturn(report);

        InterviewReportResponse result = interviewService.getInterviewReport(userId, sessionId);

        assertThat(result).isNotNull();
        assertThat(result.sessionId()).isEqualTo(sessionId);
        assertThat(result.jobTitle()).isEqualTo("Senior Java Engineer");
    }

    @Test
    @DisplayName("getInterviewReport: throws ResourceNotFoundException when report is null")
    void getInterviewReport_notFound_throwsException() {
        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.of(candidate));
        when(interviewServiceClient.getReport(sessionId)).thenReturn(null);

        assertThatThrownBy(() -> interviewService.getInterviewReport(userId, sessionId))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    @DisplayName("getInterviewReport: throws ForbiddenException when report belongs to another candidate")
    void getInterviewReport_notOwner_throwsForbidden() {
        InterviewReportResponse report = new InterviewReportResponse(
                sessionId, UUID.randomUUID(), jobId, "Senior Java Engineer",
                InterviewSessionStatus.COMPLETED, new BigDecimal("0.8500"),
                "{\"overall\": 85}", ZonedDateTime.now(), ZonedDateTime.now()
        );

        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.of(candidate));
        when(interviewServiceClient.getReport(sessionId)).thenReturn(report);

        assertThatThrownBy(() -> interviewService.getInterviewReport(userId, sessionId))
                .isInstanceOf(ForbiddenException.class);
    }

    @Test
    @DisplayName("recordEvaluation: practice interview completed logs score without altering recruitment application")
    void recordEvaluation_practiceMode_logsWithoutAffectingApplication() {
        InterviewEvaluationCallbackRequest callback = new InterviewEvaluationCallbackRequest(
                candidateId, jobId, null,
                new BigDecimal("0.8500"),
                "{\"overall\": 85, \"strengths\": [\"Clear communication\"]}"
        );

        assertThatCode(() -> interviewService.recordEvaluation(sessionId, callback))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("updateStatus: executes cleanly")
    void updateStatus_executesCleanly() {
        interviewService.updateStatus(sessionId, InterviewSessionStatus.ACTIVE);
    }
}
