package com.jobmatch.module.admin;

import com.jobmatch.core.event.EventPublisher;
import com.jobmatch.core.event.JobPublishedEvent;
import com.jobmatch.core.exception.BadRequestException;
import com.jobmatch.core.exception.ConflictException;
import com.jobmatch.module.admin.dto.AdminCompanyResponse;
import com.jobmatch.module.admin.dto.AdminJobResponse;
import com.jobmatch.module.admin.dto.AdminStatsResponse;
import com.jobmatch.module.admin.dto.AdminSystemHealthResponse;
import com.jobmatch.module.admin.dto.AdminUserResponse;
import com.jobmatch.module.admin.dto.CompanyRequest;
import com.jobmatch.module.admin.service.AdminService;
import com.jobmatch.module.application.entity.ApplicationStatus;
import com.jobmatch.module.application.repository.ApplicationMatchRepository;
import com.jobmatch.module.application.repository.ApplicationRepository;
import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.auth.entity.UserOAuthAccount;
import com.jobmatch.module.auth.entity.UserRole;
import com.jobmatch.module.auth.repository.RefreshTokenRepository;
import com.jobmatch.module.auth.repository.UserOAuthAccountRepository;
import com.jobmatch.module.auth.repository.UserRepository;
import com.jobmatch.module.billing.repository.UserQuotaBalanceRepository;
import com.jobmatch.module.billing.repository.UserSubscriptionRepository;
import com.jobmatch.module.candidate.repository.CVRepository;
import com.jobmatch.module.candidate.repository.CandidateProfileRepository;
import com.jobmatch.module.candidate.repository.CandidateSkillRepository;
import com.jobmatch.module.candidate.repository.EducationRepository;
import com.jobmatch.module.candidate.repository.ExperienceRepository;
import com.jobmatch.module.recruitment.entity.Company;
import com.jobmatch.module.recruitment.entity.Job;
import com.jobmatch.module.recruitment.entity.JobRequirement;
import com.jobmatch.module.recruitment.entity.JobStatus;
import com.jobmatch.module.recruitment.repository.CompanyRepository;
import com.jobmatch.module.recruitment.repository.JobRepository;
import com.jobmatch.module.recruitment.repository.JobRequirementRepository;
import com.jobmatch.module.recruitment.repository.RecruiterProfileRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AdminServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private UserOAuthAccountRepository userOAuthAccountRepository;
    @Mock private RefreshTokenRepository refreshTokenRepository;
    @Mock private JobRepository jobRepository;
    @Mock private ApplicationRepository applicationRepository;
    @Mock private CompanyRepository companyRepository;
    @Mock private CandidateProfileRepository candidateProfileRepository;
    @Mock private RecruiterProfileRepository recruiterProfileRepository;
    @Mock private ApplicationMatchRepository applicationMatchRepository;
    @Mock private CandidateSkillRepository candidateSkillRepository;
    @Mock private ExperienceRepository experienceRepository;
    @Mock private EducationRepository educationRepository;
    @Mock private CVRepository cvRepository;
    @Mock private JobRequirementRepository jobRequirementRepository;
    @Mock private UserSubscriptionRepository userSubscriptionRepository;
    @Mock private UserQuotaBalanceRepository userQuotaBalanceRepository;
    @Mock private EventPublisher eventPublisher;

    @InjectMocks
    private AdminService adminService;

    @Test
    @DisplayName("toggleUserStatus blocks admin from locking their own account")
    void toggleUserStatus_selfLock_throwsBadRequest() {
        UUID adminId = UUID.randomUUID();

        assertThatThrownBy(() -> adminService.toggleUserStatus(adminId, adminId, false))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("own administrator account");

        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("toggleUserStatus blocks locking the last active administrator")
    void toggleUserStatus_lastAdmin_throwsConflict() {
        UUID actorId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        User targetAdmin = User.builder()
                .id(targetId)
                .email("admin@jobmatch.vn")
                .fullName("Last Admin")
                .role(UserRole.ADMIN)
                .isActive(true)
                .build();

        when(userRepository.findById(targetId)).thenReturn(Optional.of(targetAdmin));
        when(userRepository.countByRoleAndIsActiveTrue(UserRole.ADMIN)).thenReturn(1L);

        assertThatThrownBy(() -> adminService.toggleUserStatus(actorId, targetId, false))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("last active administrator");

        verify(refreshTokenRepository, never()).revokeAllByUserId(any(), any());
    }

    @Test
    @DisplayName("toggleUserStatus revokes all refresh tokens when locking a user")
    void toggleUserStatus_lockUser_revokesTokens() {
        UUID actorId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        User targetUser = User.builder()
                .id(targetId)
                .email("cand@jobmatch.vn")
                .fullName("Candidate")
                .role(UserRole.CANDIDATE)
                .isActive(true)
                .build();

        when(userRepository.findById(targetId)).thenReturn(Optional.of(targetUser));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userSubscriptionRepository.findActiveByUserId(targetId)).thenReturn(Optional.empty());

        AdminUserResponse resp = adminService.toggleUserStatus(actorId, targetId, false);

        assertThat(resp.isActive()).isFalse();
        verify(refreshTokenRepository).revokeAllByUserId(eq(targetId), any(Instant.class));
    }

    @Test
    @DisplayName("updateUserRole blocks admin from demoting themselves")
    void updateUserRole_selfDemote_throwsBadRequest() {
        UUID adminId = UUID.randomUUID();

        assertThatThrownBy(() -> adminService.updateUserRole(adminId, adminId, UserRole.CANDIDATE))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("demote your own");
    }

    @Test
    @DisplayName("updateJobStatus DRAFT -> PUBLISHED activates job, resets AI status, and publishes Kafka event")
    void updateJobStatus_publish_triggersKafkaEvent() {
        UUID jobId = UUID.randomUUID();
        UUID companyId = UUID.randomUUID();
        Company company = Company.builder().id(companyId).name("Acme").build();
        Job job = Job.builder()
                .id(jobId)
                .company(company)
                .title("Backend Engineer")
                .description("Java Spring Boot")
                .jobStatus(JobStatus.DRAFT)
                .isActive(false)
                .aiProcessingStatus("COMPLETED")
                .experienceMin(2)
                .location("HCMC")
                .build();

        when(jobRepository.findById(jobId)).thenReturn(Optional.of(job));
        when(jobRepository.save(any(Job.class))).thenAnswer(inv -> inv.getArgument(0));
        when(jobRequirementRepository.findByJobIdOrderByCategoryAscNameAsc(jobId))
                .thenReturn(List.of(JobRequirement.builder().name("Java").category("SKILL").build()));

        AdminJobResponse resp = adminService.updateJobStatus(jobId, JobStatus.PUBLISHED);

        assertThat(resp.getStatus()).isEqualTo(JobStatus.PUBLISHED);
        assertThat(resp.isActive()).isTrue();
        assertThat(resp.getAiProcessingStatus()).isEqualTo("PENDING");

        ArgumentCaptor<JobPublishedEvent> eventCaptor = ArgumentCaptor.forClass(JobPublishedEvent.class);
        verify(eventPublisher).publishJobPublished(eventCaptor.capture());
        assertThat(eventCaptor.getValue().getJobId()).isEqualTo(jobId);
        assertThat(eventCaptor.getValue().getRequiredSkills()).containsExactly("Java");
    }

    @Test
    @DisplayName("updateJobStatus to ARCHIVED sets isActive to false")
    void updateJobStatus_archived_deactivatesJob() {
        UUID jobId = UUID.randomUUID();
        Job job = Job.builder()
                .id(jobId)
                .title("Old Job")
                .description("Desc")
                .jobStatus(JobStatus.PUBLISHED)
                .isActive(true)
                .build();

        when(jobRepository.findById(jobId)).thenReturn(Optional.of(job));
        when(jobRepository.save(any(Job.class))).thenAnswer(inv -> inv.getArgument(0));

        AdminJobResponse resp = adminService.updateJobStatus(jobId, JobStatus.ARCHIVED);

        assertThat(resp.getStatus()).isEqualTo(JobStatus.ARCHIVED);
        assertThat(resp.isActive()).isFalse();
        verify(eventPublisher, never()).publishJobPublished(any());
    }

    @Test
    @DisplayName("createCompany rejects duplicate company names with ConflictException")
    void createCompany_duplicateName_throwsConflict() {
        CompanyRequest req = CompanyRequest.builder().name("  TechNova  ").build();
        when(companyRepository.existsByNameIgnoreCase("TechNova")).thenReturn(true);

        assertThatThrownBy(() -> adminService.createCompany(req))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("already exists");
    }

    @Test
    @DisplayName("deleteCompany rejects deletion when recruiters or jobs are linked")
    void deleteCompany_inUse_throwsConflict() {
        UUID companyId = UUID.randomUUID();
        Company company = Company.builder().id(companyId).name("TechNova").build();

        when(companyRepository.findById(companyId)).thenReturn(Optional.of(company));
        when(recruiterProfileRepository.countByCompanyId(companyId)).thenReturn(2L);
        when(jobRepository.countByCompanyId(companyId)).thenReturn(0L);

        assertThatThrownBy(() -> adminService.deleteCompany(companyId))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("linked recruiter");

        verify(companyRepository, never()).delete(any());
    }

    @Test
    @DisplayName("createCompany trims fields and normalizes blank website")
    void createCompany_success() {
        CompanyRequest req = CompanyRequest.builder()
                .name("  Nova Labs ")
                .website("   ")
                .description("AI company")
                .build();
        when(companyRepository.existsByNameIgnoreCase("Nova Labs")).thenReturn(false);
        when(companyRepository.save(any(Company.class))).thenAnswer(inv -> {
            Company c = inv.getArgument(0);
            c.setId(UUID.randomUUID());
            return c;
        });

        AdminCompanyResponse resp = adminService.createCompany(req);

        assertThat(resp.getName()).isEqualTo("Nova Labs");
        assertThat(resp.getWebsite()).isNull();
        assertThat(resp.getRecruiterCount()).isZero();
    }

    @Test
    @DisplayName("getSystemHealth probes all 6 infrastructure services including redis")
    void getSystemHealth_includesRedis() {
        AdminSystemHealthResponse health = adminService.getSystemHealth();

        assertThat(health.getServices())
                .extracting(AdminSystemHealthResponse.ServiceHealthItem::getKey)
                .containsExactly("backend", "postgres", "redis", "kafka", "ai-service", "interview-service");
    }

    @Test
    @DisplayName("listUsers populates OAuth avatarUrl from UserOAuthAccountRepository")
    void listUsers_includesOAuthAvatarUrl() {
        UUID userId = UUID.randomUUID();
        User user = User.builder()
                .id(userId)
                .email("oauth@jobmatch.vn")
                .fullName("OAuth User")
                .role(UserRole.CANDIDATE)
                .isActive(true)
                .build();
        UserOAuthAccount oauthAccount = UserOAuthAccount.builder()
                .user(user)
                .provider("google")
                .providerUserId("g-123")
                .avatarUrl("https://lh3.googleusercontent.com/a/test-avatar")
                .build();

        Pageable pageable = PageRequest.of(0, 15);
        when(userRepository.findAdminUsersAllRoles(null, pageable))
                .thenReturn(new PageImpl<>(List.of(user), pageable, 1));
        when(userOAuthAccountRepository.findByUserIdIn(List.of(userId)))
                .thenReturn(List.of(oauthAccount));

        Page<AdminUserResponse> result = adminService.listUsers(null, null, null, pageable);

        assertThat(result.getContent()).hasSize(1);
        assertThat(result.getContent().get(0).getAvatarUrl())
                .isEqualTo("https://lh3.googleusercontent.com/a/test-avatar");
    }

    @Test
    @DisplayName("getDashboardStats populates CV totals and application status breakdown")
    void getDashboardStats_includesCvAndApplicationBreakdown() {
        when(cvRepository.count()).thenReturn(24L);
        when(cvRepository.countByAiProcessingStatus("COMPLETED")).thenReturn(19L);
        when(applicationRepository.countByStatus(ApplicationStatus.APPLIED)).thenReturn(7L);
        when(applicationRepository.countByStatus(ApplicationStatus.INTERVIEW)).thenReturn(3L);

        AdminStatsResponse stats = adminService.getDashboardStats();

        assertThat(stats.getTotalCvs()).isEqualTo(24L);
        assertThat(stats.getAiCompletedCvs()).isEqualTo(19L);
        assertThat(stats.getApplicationStatusBreakdown())
                .containsEntry("APPLIED", 7L)
                .containsEntry("INTERVIEW", 3L);
    }
}
