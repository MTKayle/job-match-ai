package com.jobmatch.module.application;

import com.jobmatch.core.client.AiServiceClient;
import com.jobmatch.core.client.dto.RecruiterDeepMatchResult;
import com.jobmatch.core.exception.ConflictException;
import com.jobmatch.core.exception.ForbiddenException;
import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.application.dto.ApplicationRequest;
import com.jobmatch.module.application.dto.ApplicationResponse;
import com.jobmatch.module.application.dto.ApplicationStatusUpdateRequest;
import com.jobmatch.module.application.entity.Application;
import com.jobmatch.module.application.entity.ApplicationStatus;
import com.jobmatch.module.application.repository.ApplicationMatchRepository;
import com.jobmatch.module.application.repository.ApplicationRepository;
import com.jobmatch.module.application.repository.ApplicationStatusHistoryRepository;
import com.jobmatch.module.application.service.ApplicationService;
import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.auth.repository.UserRepository;
import com.jobmatch.module.candidate.entity.CV;
import com.jobmatch.module.candidate.entity.CandidateProfile;
import com.jobmatch.module.candidate.repository.CVRepository;
import com.jobmatch.module.candidate.repository.CandidateProfileRepository;
import com.jobmatch.module.candidate.service.StorageService;
import com.jobmatch.module.recruitment.entity.Company;
import com.jobmatch.module.recruitment.entity.Job;
import com.jobmatch.module.recruitment.entity.JobStatus;
import com.jobmatch.module.recruitment.entity.RecruiterProfile;
import com.jobmatch.module.recruitment.repository.JobRepository;
import com.jobmatch.module.recruitment.repository.RecruiterProfileRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ApplicationServiceTest {

    @Mock private ApplicationRepository applicationRepository;
    @Mock private ApplicationMatchRepository applicationMatchRepository;
    @Mock private ApplicationStatusHistoryRepository historyRepository;
    @Mock private CandidateProfileRepository candidateProfileRepository;
    @Mock private JobRepository jobRepository;
    @Mock private CVRepository cvRepository;
    @Mock private UserRepository userRepository;
    @Mock private RecruiterProfileRepository recruiterProfileRepository;
    @Mock private AiServiceClient aiServiceClient;
    @Mock private StorageService storageService;
    @Mock private com.jobmatch.core.event.EventPublisher eventPublisher;
    @Mock private com.jobmatch.module.billing.service.EntitlementService entitlementService;
    @Mock private com.jobmatch.module.notification.service.OutboxService outboxService;

    @InjectMocks
    private ApplicationService applicationService;

    private UUID candidateUserId, recruiterUserId, jobId, cvId, candidateProfileId;
    private User candidateUser, recruiterUser;
    private CandidateProfile candidate;
    private Job job;
    private CV cv;
    private RecruiterProfile recruiter;
    private Company company;

    @BeforeEach
    void setUp() {
        candidateUserId = UUID.randomUUID();
        recruiterUserId = UUID.randomUUID();
        jobId = UUID.randomUUID();
        cvId = UUID.randomUUID();
        candidateProfileId = UUID.randomUUID();

        candidateUser = User.builder().id(candidateUserId).fullName("Candidate").build();
        recruiterUser = User.builder().id(recruiterUserId).fullName("Recruiter").build();

        candidate = CandidateProfile.builder().id(candidateProfileId).user(candidateUser).build();

        company = Company.builder().id(UUID.randomUUID()).build();
        recruiter = RecruiterProfile.builder().id(UUID.randomUUID()).user(recruiterUser).company(company).build();

        job = Job.builder().id(jobId).jobStatus(JobStatus.PUBLISHED).company(company).build();

        cv = CV.builder().id(cvId).candidate(candidate).build();
    }

    @Test
    @DisplayName("apply: success")
    void apply_Success() {
        ApplicationRequest request = ApplicationRequest.builder().jobId(jobId).cvId(cvId).build();

        when(candidateProfileRepository.findByUserId(candidateUserId)).thenReturn(Optional.of(candidate));
        when(jobRepository.findById(jobId)).thenReturn(Optional.of(job));
        when(applicationRepository.existsByCandidateIdAndJobId(candidateProfileId, jobId)).thenReturn(false);
        when(cvRepository.findById(cvId)).thenReturn(Optional.of(cv));
        when(userRepository.findById(candidateUserId)).thenReturn(Optional.of(candidateUser));
        when(applicationRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        ApplicationResponse response = applicationService.apply(candidateUserId, request);

        assertThat(response).isNotNull();
        assertThat(response.getStatus()).isEqualTo(ApplicationStatus.APPLIED);
        verify(historyRepository).save(any());
        // Async calls won't be easily verified without thread sync, but we check repository saves
    }

    @Test
    @DisplayName("apply: duplicate application throws ConflictException")
    void apply_Duplicate_ThrowsConflict() {
        ApplicationRequest request = ApplicationRequest.builder().jobId(jobId).cvId(cvId).build();

        when(candidateProfileRepository.findByUserId(candidateUserId)).thenReturn(Optional.of(candidate));
        when(jobRepository.findById(jobId)).thenReturn(Optional.of(job));
        when(applicationRepository.existsByCandidateIdAndJobId(candidateProfileId, jobId)).thenReturn(true);

        assertThatThrownBy(() -> applicationService.apply(candidateUserId, request))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    @DisplayName("apply: job not published throws ConflictException")
    void apply_JobNotPublished_ThrowsConflict() {
        job.setJobStatus(JobStatus.DRAFT);
        ApplicationRequest request = ApplicationRequest.builder().jobId(jobId).cvId(cvId).build();

        when(candidateProfileRepository.findByUserId(candidateUserId)).thenReturn(Optional.of(candidate));
        when(jobRepository.findById(jobId)).thenReturn(Optional.of(job));

        assertThatThrownBy(() -> applicationService.apply(candidateUserId, request))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    @DisplayName("updateStatus: valid transition (APPLIED -> SCREENING)")
    void updateStatus_ValidTransition_Success() {
        UUID appId = UUID.randomUUID();
        Application application = Application.builder()
                .id(appId).candidate(candidate).job(job).cv(cv).status(ApplicationStatus.APPLIED).build();

        ApplicationStatusUpdateRequest request = ApplicationStatusUpdateRequest.builder()
                .status(ApplicationStatus.SCREENING).build();

        when(applicationRepository.findById(appId)).thenReturn(Optional.of(application));
        when(recruiterProfileRepository.findByUserId(recruiterUserId)).thenReturn(Optional.of(recruiter));
        when(userRepository.findById(recruiterUserId)).thenReturn(Optional.of(recruiterUser));
        when(applicationRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        ApplicationResponse response = applicationService.updateStatus(recruiterUserId, appId, request);

        assertThat(response.getStatus()).isEqualTo(ApplicationStatus.SCREENING);
    }

    @Test
    @DisplayName("updateStatus: same-status transition (APPLIED -> APPLIED) throws ConflictException")
    void updateStatus_InvalidTransition_ThrowsConflict() {
        UUID appId = UUID.randomUUID();
        Application application = Application.builder()
                .id(appId).candidate(candidate).job(job).cv(cv).status(ApplicationStatus.APPLIED).build();

        ApplicationStatusUpdateRequest request = ApplicationStatusUpdateRequest.builder()
                .status(ApplicationStatus.APPLIED).build();

        when(applicationRepository.findById(appId)).thenReturn(Optional.of(application));
        when(recruiterProfileRepository.findByUserId(recruiterUserId)).thenReturn(Optional.of(recruiter));

        assertThatThrownBy(() -> applicationService.updateStatus(recruiterUserId, appId, request))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    @DisplayName("updateStatus: fluid transition (APPLIED -> ACCEPTED) succeeds and locks application")
    void updateStatus_FluidTransition_Success() {
        UUID appId = UUID.randomUUID();
        Application application = Application.builder()
                .id(appId).candidate(candidate).job(job).cv(cv).status(ApplicationStatus.APPLIED).build();

        ApplicationStatusUpdateRequest request = ApplicationStatusUpdateRequest.builder()
                .status(ApplicationStatus.ACCEPTED).build();

        when(applicationRepository.findById(appId)).thenReturn(Optional.of(application));
        when(recruiterProfileRepository.findByUserId(recruiterUserId)).thenReturn(Optional.of(recruiter));
        when(userRepository.findById(recruiterUserId)).thenReturn(Optional.of(recruiterUser));
        when(applicationRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        ApplicationResponse response = applicationService.updateStatus(recruiterUserId, appId, request);

        assertThat(response.getStatus()).isEqualTo(ApplicationStatus.ACCEPTED);
        assertThat(response.getIsLocked()).isTrue();
    }

    @Test
    @DisplayName("updateStatus: wrong recruiter throws ForbiddenException")
    void updateStatus_WrongRecruiter_ThrowsForbidden() {
        UUID appId = UUID.randomUUID();
        Job otherJob = Job.builder().company(Company.builder().id(UUID.randomUUID()).build()).build();
        Application application = Application.builder()
                .id(appId).candidate(candidate).job(otherJob).cv(cv).status(ApplicationStatus.APPLIED).build();

        ApplicationStatusUpdateRequest request = ApplicationStatusUpdateRequest.builder()
                .status(ApplicationStatus.SCREENING).build();

        when(applicationRepository.findById(appId)).thenReturn(Optional.of(application));
        when(recruiterProfileRepository.findByUserId(recruiterUserId)).thenReturn(Optional.of(recruiter));

        assertThatThrownBy(() -> applicationService.updateStatus(recruiterUserId, appId, request))
                .isInstanceOf(ForbiddenException.class);
    }

    @Test
    @DisplayName("getApplicationScreening: success")
    void getApplicationScreening_Success() {
        UUID appId = UUID.randomUUID();
        Application application = Application.builder()
                .id(appId).candidate(candidate).job(job).cv(cv).status(ApplicationStatus.APPLIED).build();

        RecruiterDeepMatchResult mockResult = RecruiterDeepMatchResult.builder()
                .applicationId(appId)
                .jobId(jobId)
                .cvId(cvId)
                .hiringRecommendation("YES")
                .build();

        when(recruiterProfileRepository.findByUserId(recruiterUserId)).thenReturn(Optional.of(recruiter));
        when(applicationRepository.findById(appId)).thenReturn(Optional.of(application));
        when(aiServiceClient.computeRecruiterDeepMatch(recruiterUserId, appId, jobId, cvId, false, "vi"))
                .thenReturn(mockResult);

        RecruiterDeepMatchResult result = applicationService.getApplicationScreening(recruiterUserId, appId, false);

        assertThat(result).isNotNull();
        assertThat(result.getHiringRecommendation()).isEqualTo("YES");
    }

    @Test
    @DisplayName("getApplicationScreening: with English locale propagates to AI client")
    void getApplicationScreening_withLocale_Success() {
        UUID appId = UUID.randomUUID();
        Application application = Application.builder()
                .id(appId).candidate(candidate).job(job).cv(cv).status(ApplicationStatus.APPLIED).build();

        RecruiterDeepMatchResult mockResult = RecruiterDeepMatchResult.builder()
                .applicationId(appId)
                .jobId(jobId)
                .cvId(cvId)
                .hiringRecommendation("YES")
                .build();

        when(recruiterProfileRepository.findByUserId(recruiterUserId)).thenReturn(Optional.of(recruiter));
        when(applicationRepository.findById(appId)).thenReturn(Optional.of(application));
        when(aiServiceClient.computeRecruiterDeepMatch(recruiterUserId, appId, jobId, cvId, false, "en"))
                .thenReturn(mockResult);

        RecruiterDeepMatchResult result = applicationService.getApplicationScreening(recruiterUserId, appId, false, "en");

        assertThat(result).isNotNull();
        assertThat(result.getHiringRecommendation()).isEqualTo("YES");
    }

    @Test
    @DisplayName("getApplicationScreening: wrong company throws ForbiddenException")
    void getApplicationScreening_WrongCompany_ThrowsForbidden() {
        UUID appId = UUID.randomUUID();
        Job otherJob = Job.builder().id(jobId).company(Company.builder().id(UUID.randomUUID()).build()).build();
        Application application = Application.builder()
                .id(appId).candidate(candidate).job(otherJob).cv(cv).status(ApplicationStatus.APPLIED).build();

        when(recruiterProfileRepository.findByUserId(recruiterUserId)).thenReturn(Optional.of(recruiter));
        when(applicationRepository.findById(appId)).thenReturn(Optional.of(application));

        assertThatThrownBy(() -> applicationService.getApplicationScreening(recruiterUserId, appId, false))
                .isInstanceOf(ForbiddenException.class);
    }
}
