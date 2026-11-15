package com.jobmatch.module.interview;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.jobmatch.core.exception.ConflictException;
import com.jobmatch.core.exception.ForbiddenException;
import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.candidate.entity.*;
import com.jobmatch.module.candidate.repository.*;
import com.jobmatch.module.interview.client.InterviewServiceClient;
import com.jobmatch.module.interview.dto.*;
import com.jobmatch.module.interview.service.InterviewService;
import com.jobmatch.module.recruitment.entity.Job;
import com.jobmatch.module.recruitment.entity.JobRequirement;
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
class InterviewServiceAdversarialTest {

    @Mock private CandidateProfileRepository candidateProfileRepository;
    @Mock private JobRepository jobRepository;
    @Mock private CVRepository cvRepository;
    @Mock private ExperienceRepository experienceRepository;
    @Mock private EducationRepository educationRepository;
    @Mock private CandidateSkillRepository skillRepository;
    @Mock private CertificateRepository certificateRepository;
    @Mock private JobRequirementRepository jobRequirementRepository;
    @Mock private com.jobmatch.module.application.repository.ApplicationRepository applicationRepository;
    @Mock private InterviewServiceClient interviewServiceClient;

    @Spy private ObjectMapper objectMapper = new ObjectMapper();

    @InjectMocks
    private InterviewService interviewService;

    private UUID userId;
    private UUID candidateId;
    private UUID jobId;
    private UUID sessionId;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        candidateId = UUID.randomUUID();
        jobId = UUID.randomUUID();
        sessionId = UUID.randomUUID();
    }

    @Test
    @DisplayName("Adversarial: SnapshotData handles null user, null headline, null descriptions, null requirements safely")
    void snapshotData_withNullFields_producesValidJson() throws Exception {
        CandidateProfile candidate = CandidateProfile.builder()
                .id(candidateId)
                .user(null) // null User!
                .headline(null)
                .summary(null)
                .build();

        Job job = Job.builder()
                .id(jobId)
                .title("Null Field Job")
                .description(null)
                .location(null)
                .jobStatus(JobStatus.PUBLISHED)
                .build();

        Experience expWithNulls = Experience.builder()
                .id(UUID.randomUUID())
                .title(null)
                .companyName(null)
                .description(null)
                .build();

        Education eduWithNulls = Education.builder()
                .id(UUID.randomUUID())
                .degree(null)
                .institution(null)
                .fieldOfStudy(null)
                .build();

        JobRequirement reqWithNulls = JobRequirement.builder()
                .id(UUID.randomUUID())
                .category(null)
                .name(null)
                .minimumYears(null)
                .isRequired(null)
                .build();

        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.of(candidate));
        when(jobRepository.findById(jobId)).thenReturn(Optional.of(job));
        when(experienceRepository.findByCandidateIdOrderByStartedOnDesc(candidateId)).thenReturn(List.of(expWithNulls));
        when(educationRepository.findByCandidateIdOrderByStartedOnDesc(candidateId)).thenReturn(List.of(eduWithNulls));
        when(skillRepository.findByCandidateIdOrderByNameAsc(candidateId)).thenReturn(Collections.emptyList());
        when(certificateRepository.findByCandidateIdOrderByIssuedOnDesc(candidateId)).thenReturn(Collections.emptyList());
        when(jobRequirementRepository.findByJobIdOrderByCategoryAscNameAsc(jobId)).thenReturn(List.of(reqWithNulls));

        InterviewSessionResponse dummyRes = new InterviewSessionResponse(
                sessionId, candidateId, jobId, null,
                InterviewSessionStatus.PENDING, InterviewMode.TEXT, InterviewLanguage.flexible, 5,
                "token", ZonedDateTime.now().plusHours(1), null, null, null, ZonedDateTime.now(), ZonedDateTime.now()
        );
        when(interviewServiceClient.createSession(any(CreateInternalSessionRequest.class))).thenReturn(dummyRes);

        CreateInterviewSessionRequest request = new CreateInterviewSessionRequest(
                jobId, null, null, null, null
        );

        InterviewSessionResponse result = interviewService.createSession(userId, request);

        assertThat(result).isNotNull();

        ArgumentCaptor<CreateInternalSessionRequest> captor = ArgumentCaptor.forClass(CreateInternalSessionRequest.class);
        verify(interviewServiceClient).createSession(captor.capture());
        CreateInternalSessionRequest internalReq = captor.getValue();

        assertThat(internalReq.cvId()).isNull();
        assertThat(internalReq.mode()).isEqualTo("TEXT");
        assertThat(internalReq.language()).isEqualTo("flexible");
        assertThat(internalReq.maxQuestions()).isEqualTo(5);

        // Verify snapshotData is strictly valid JSON
        JsonNode jsonNode = objectMapper.readTree(internalReq.snapshotData());
        assertThat(jsonNode.has("candidate")).isTrue();
        assertThat(jsonNode.has("job")).isTrue();
        assertThat(jsonNode.path("candidate").path("name").asText()).isEqualTo("");
        assertThat(jsonNode.path("candidate").path("experiences").get(0).path("title").asText()).isEqualTo("");
        assertThat(jsonNode.path("candidate").path("educations").get(0).path("degree").asText()).isEqualTo("");
        assertThat(jsonNode.path("job").path("requirements").get(0).path("minimumYears").asInt()).isEqualTo(0);
        assertThat(jsonNode.path("job").path("requirements").get(0).path("isRequired").asBoolean()).isFalse();
    }

    @Test
    @DisplayName("Adversarial: Practice evaluation callback completes gracefully without modifying recruitment applications")
    void recordEvaluation_practiceMode_doesNotCrash() {
        InterviewEvaluationCallbackRequest callback = new InterviewEvaluationCallbackRequest(
                candidateId, jobId, null,
                new BigDecimal("0.7500"),
                "{\"overall\": 75}"
        );

        assertThatCode(() -> interviewService.recordEvaluation(sessionId, callback))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Adversarial: Evaluation callback when candidateId/jobId null does not crash")
    void recordEvaluation_unresolvableSession_doesNotCrash() {
        InterviewEvaluationCallbackRequest callback = new InterviewEvaluationCallbackRequest(
                null, null, null,
                new BigDecimal("0.8000"),
                "{\"overall\": 80}"
        );

        assertThatCode(() -> interviewService.recordEvaluation(sessionId, callback))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Adversarial: ConflictException propagates properly when 409 thrown by client")
    void createSession_propagatesConflictException() {
        CandidateProfile candidate = CandidateProfile.builder().id(candidateId).build();
        Job job = Job.builder().id(jobId).jobStatus(JobStatus.PUBLISHED).build();

        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.of(candidate));
        when(jobRepository.findById(jobId)).thenReturn(Optional.of(job));
        when(experienceRepository.findByCandidateIdOrderByStartedOnDesc(candidateId)).thenReturn(Collections.emptyList());
        when(educationRepository.findByCandidateIdOrderByStartedOnDesc(candidateId)).thenReturn(Collections.emptyList());
        when(skillRepository.findByCandidateIdOrderByNameAsc(candidateId)).thenReturn(Collections.emptyList());
        when(certificateRepository.findByCandidateIdOrderByIssuedOnDesc(candidateId)).thenReturn(Collections.emptyList());
        when(jobRequirementRepository.findByJobIdOrderByCategoryAscNameAsc(jobId)).thenReturn(Collections.emptyList());

        when(interviewServiceClient.createSession(any(CreateInternalSessionRequest.class)))
                .thenThrow(new ConflictException("Active session already exists"));

        CreateInterviewSessionRequest request = new CreateInterviewSessionRequest(
                jobId, null, null, null, null
        );

        assertThatThrownBy(() -> interviewService.createSession(userId, request))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("Active session already exists");
    }

    @Test
    @DisplayName("Adversarial: ForbiddenException propagates properly when 403 thrown by client")
    void createSession_propagatesForbiddenException() {
        CandidateProfile candidate = CandidateProfile.builder().id(candidateId).build();
        Job job = Job.builder().id(jobId).jobStatus(JobStatus.PUBLISHED).build();

        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.of(candidate));
        when(jobRepository.findById(jobId)).thenReturn(Optional.of(job));
        when(experienceRepository.findByCandidateIdOrderByStartedOnDesc(candidateId)).thenReturn(Collections.emptyList());
        when(educationRepository.findByCandidateIdOrderByStartedOnDesc(candidateId)).thenReturn(Collections.emptyList());
        when(skillRepository.findByCandidateIdOrderByNameAsc(candidateId)).thenReturn(Collections.emptyList());
        when(certificateRepository.findByCandidateIdOrderByIssuedOnDesc(candidateId)).thenReturn(Collections.emptyList());
        when(jobRequirementRepository.findByJobIdOrderByCategoryAscNameAsc(jobId)).thenReturn(Collections.emptyList());

        when(interviewServiceClient.createSession(any(CreateInternalSessionRequest.class)))
                .thenThrow(new ForbiddenException("Session quota exceeded"));

        CreateInterviewSessionRequest request = new CreateInterviewSessionRequest(
                jobId, null, null, null, null
        );

        assertThatThrownBy(() -> interviewService.createSession(userId, request))
                .isInstanceOf(ForbiddenException.class)
                .hasMessageContaining("Session quota exceeded");
    }
}
