package com.jobmatch.module.application;

import com.jobmatch.core.client.AiServiceClient;
import com.jobmatch.core.client.dto.FastMatchResult;
import com.jobmatch.module.application.dto.MatchResultResponse;
import com.jobmatch.module.application.entity.Application;
import com.jobmatch.module.application.entity.ApplicationMatch;
import com.jobmatch.module.application.entity.ApplicationStatus;
import com.jobmatch.module.application.entity.MatchResult;
import com.jobmatch.module.application.repository.ApplicationMatchRepository;
import com.jobmatch.module.application.repository.ApplicationRepository;
import com.jobmatch.module.application.repository.MatchResultRepository;
import com.jobmatch.module.application.service.MatchService;
import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.auth.repository.UserRepository;
import com.jobmatch.module.candidate.entity.CV;
import com.jobmatch.module.candidate.entity.CandidateProfile;
import com.jobmatch.module.candidate.repository.CVRepository;
import com.jobmatch.module.candidate.repository.CandidateProfileRepository;
import com.jobmatch.module.recruitment.entity.Job;
import com.jobmatch.module.recruitment.repository.JobRepository;
import com.jobmatch.module.recruitment.repository.RecruiterProfileRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class MatchServiceTest {

    @Mock private MatchResultRepository matchResultRepository;
    @Mock private ApplicationRepository applicationRepository;
    @Mock private ApplicationMatchRepository applicationMatchRepository;
    @Mock private CandidateProfileRepository candidateProfileRepository;
    @Mock private JobRepository jobRepository;
    @Mock private RecruiterProfileRepository recruiterProfileRepository;
    @Mock private CVRepository cvRepository;
    @Mock private UserRepository userRepository;
    @Mock private AiServiceClient aiServiceClient;

    @InjectMocks
    private MatchService matchService;

    private UUID userId;
    private UUID candidateId;
    private UUID jobId;
    private UUID appliedCvId;
    private UUID previewCvId;
    private CandidateProfile candidate;
    private Job job;
    private CV appliedCv;
    private CV previewCv;
    private Application application;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        candidateId = UUID.randomUUID();
        jobId = UUID.randomUUID();
        appliedCvId = UUID.randomUUID();
        previewCvId = UUID.randomUUID();

        User user = User.builder().id(userId).email("candidate@jobmatch.vn").build();
        candidate = CandidateProfile.builder().id(candidateId).user(user).build();
        job = Job.builder().id(jobId).title("Backend Engineer").build();

        appliedCv = CV.builder()
                .id(appliedCvId)
                .candidate(candidate)
                .originalFilename("Applied_Java_CV.pdf")
                .build();

        previewCv = CV.builder()
                .id(previewCvId)
                .candidate(candidate)
                .originalFilename("Preview_React_CV.pdf")
                .build();

        application = Application.builder()
                .id(UUID.randomUUID())
                .candidate(candidate)
                .job(job)
                .cv(appliedCv)
                .status(ApplicationStatus.APPLIED)
                .createdAt(ZonedDateTime.now())
                .build();
    }

    @Test
    @DisplayName("Applied Job: Returns match score and breakdown of applied CV from application_matches, NEVER falls through to candidate profile")
    void getMatchResult_WhenJobAlreadyApplied_ReturnsAppliedCvMatch() {
        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.of(candidate));
        when(jobRepository.findById(jobId)).thenReturn(Optional.of(job));
        when(applicationRepository.findByCandidateIdAndJobId(candidateId, jobId)).thenReturn(Optional.of(application));

        ApplicationMatch appMatch = ApplicationMatch.builder()
                .id(UUID.randomUUID())
                .application(application)
                .cv(appliedCv)
                .overallScore(new BigDecimal("0.8500"))
                .skillScore(new BigDecimal("0.9000"))
                .experienceScore(new BigDecimal("0.8000"))
                .educationScore(new BigDecimal("0.7500"))
                .createdAt(ZonedDateTime.now())
                .build();
        when(applicationMatchRepository.findByApplicationId(application.getId())).thenReturn(Optional.of(appMatch));

        FastMatchResult fastResult = FastMatchResult.builder()
                .candidateId(candidateId)
                .jobId(jobId)
                .overallScore(new BigDecimal("0.8500"))
                .skillScore(new BigDecimal("0.9000"))
                .experienceScore(new BigDecimal("0.8000"))
                .educationScore(new BigDecimal("0.7500"))
                .educationStatus("SCORED")
                .explanation("Đánh giá từ bản CV ứng tuyển Applied_Java_CV.pdf")
                .matchedSkills(List.of("Java", "Spring Boot"))
                .missingSkills(List.of("Docker"))
                .build();
        when(aiServiceClient.getFastMatch(candidateId, jobId, appliedCvId)).thenReturn(fastResult);

        MatchResultResponse response = matchService.getMatchResult(userId, jobId, null, false);

        assertThat(response).isNotNull();
        assertThat(response.getOverallScore()).isEqualTo(new BigDecimal("0.8500"));
        assertThat(response.getExplanation()).contains("Applied_Java_CV.pdf");
        assertThat(response.getMatchedSkills()).containsExactly("Java", "Spring Boot");

        // Verify matchResultRepository (Profile Match) was NEVER touched
        verify(matchResultRepository, never()).findByCandidateIdAndJobId(any(), any());
    }

    @Test
    @DisplayName("Non-Applied Job with cvId: Returns preview score computed for that specific CV")
    void getMatchResult_WhenNotAppliedAndCvIdProvided_ReturnsCvPreviewMatch() {
        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.of(candidate));
        when(jobRepository.findById(jobId)).thenReturn(Optional.of(job));
        when(applicationRepository.findByCandidateIdAndJobId(candidateId, jobId)).thenReturn(Optional.empty());
        when(cvRepository.findByIdAndCandidateId(previewCvId, candidateId)).thenReturn(Optional.of(previewCv));

        FastMatchResult previewResult = FastMatchResult.builder()
                .candidateId(candidateId)
                .jobId(jobId)
                .overallScore(new BigDecimal("0.6500"))
                .skillScore(new BigDecimal("0.7000"))
                .experienceScore(new BigDecimal("0.6000"))
                .educationScore(new BigDecimal("0.6500"))
                .educationStatus("SCORED")
                .explanation("Điểm xem trước theo CV: Preview_React_CV.pdf")
                .matchedSkills(List.of("React"))
                .missingSkills(List.of("Java", "Spring Boot"))
                .build();
        when(aiServiceClient.getFastMatch(candidateId, jobId, previewCvId)).thenReturn(previewResult);

        MatchResultResponse response = matchService.getMatchResult(userId, jobId, previewCvId, false);

        assertThat(response).isNotNull();
        assertThat(response.getOverallScore()).isEqualTo(new BigDecimal("0.6500"));
        assertThat(response.getExplanation()).contains("Preview_React_CV.pdf");
        assertThat(response.getMatchedSkills()).containsExactly("React");

        verify(matchResultRepository, never()).findByCandidateIdAndJobId(any(), any());
    }

    @Test
    @DisplayName("Non-Applied Job without cvId: Returns candidate profile match from matchResultRepository")
    void getMatchResult_WhenNotAppliedAndNoCvId_ReturnsCandidateProfileMatch() {
        when(candidateProfileRepository.findByUserId(userId)).thenReturn(Optional.of(candidate));
        when(jobRepository.findById(jobId)).thenReturn(Optional.of(job));
        when(applicationRepository.findByCandidateIdAndJobId(candidateId, jobId)).thenReturn(Optional.empty());

        MatchResult profileMatch = MatchResult.builder()
                .id(UUID.randomUUID())
                .candidate(candidate)
                .job(job)
                .overallScore(new BigDecimal("0.7800"))
                .skillScore(new BigDecimal("0.8000"))
                .experienceScore(new BigDecimal("0.7500"))
                .educationScore(new BigDecimal("0.8000"))
                .explanation("Khớp sơ bộ theo hồ sơ ứng viên.")
                .matchedSkills(List.of("Java", "Spring Boot", "PostgreSQL"))
                .missingSkills(List.of())
                .build();
        when(matchResultRepository.findByCandidateIdAndJobId(candidateId, jobId)).thenReturn(Optional.of(profileMatch));

        MatchResultResponse response = matchService.getMatchResult(userId, jobId, null, false);

        assertThat(response).isNotNull();
        assertThat(response.getOverallScore()).isEqualTo(new BigDecimal("0.7800"));
        assertThat(response.getExplanation()).contains("Khớp sơ bộ");
        assertThat(response.getMatchedSkills()).contains("PostgreSQL");

        verify(matchResultRepository).findByCandidateIdAndJobId(candidateId, jobId);
    }
}
