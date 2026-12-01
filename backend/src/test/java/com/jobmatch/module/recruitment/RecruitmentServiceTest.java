package com.jobmatch.module.recruitment;

import com.jobmatch.core.client.AiServiceClient;
import com.jobmatch.core.exception.ConflictException;
import com.jobmatch.core.exception.ForbiddenException;
import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.auth.entity.UserRole;
import com.jobmatch.module.auth.repository.UserRepository;
import com.jobmatch.module.recruitment.dto.CompanyRequest;
import com.jobmatch.module.recruitment.dto.CompanyResponse;
import com.jobmatch.module.recruitment.dto.JobRequest;
import com.jobmatch.module.recruitment.dto.JobRequirementRequest;
import com.jobmatch.module.recruitment.dto.JobRequirementResponse;
import com.jobmatch.module.recruitment.dto.JobResponse;
import com.jobmatch.module.recruitment.entity.Company;
import com.jobmatch.module.recruitment.entity.Job;
import com.jobmatch.module.recruitment.entity.JobRequirement;
import com.jobmatch.module.recruitment.entity.JobStatus;
import com.jobmatch.module.recruitment.entity.RecruiterProfile;
import com.jobmatch.module.recruitment.repository.CompanyRepository;
import com.jobmatch.module.recruitment.repository.JobRepository;
import com.jobmatch.module.recruitment.repository.JobRequirementRepository;
import com.jobmatch.module.recruitment.repository.RecruiterProfileRepository;
import com.jobmatch.module.recruitment.service.RecruitmentService;
import com.jobmatch.module.shared.repository.SkillRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RecruitmentServiceTest {

    @Mock private CompanyRepository companyRepository;
    @Mock private RecruiterProfileRepository recruiterProfileRepository;
    @Mock private JobRepository jobRepository;
    @Mock private JobRequirementRepository jobRequirementRepository;
    @Mock private SkillRepository skillRepository;
    @Mock private UserRepository userRepository;
    @Mock private AiServiceClient aiServiceClient;
    @Mock private com.jobmatch.core.event.EventPublisher eventPublisher;
    @Mock private com.jobmatch.module.application.repository.ApplicationRepository applicationRepository;
    @Mock private com.jobmatch.module.billing.service.EntitlementService entitlementService;

    @InjectMocks
    private RecruitmentService recruitmentService;

    private UUID userId;
    private User user;
    private Company company;
    private RecruiterProfile recruiter;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        user = User.builder()
                .id(userId)
                .email("recruiter@example.com")
                .fullName("John Recruiter")
                .role(UserRole.RECRUITER)
                .build();

        company = Company.builder()
                .id(UUID.randomUUID())
                .name("TechCorp")
                .build();

        recruiter = RecruiterProfile.builder()
                .id(UUID.randomUUID())
                .user(user)
                .company(company)
                .title("HR Manager")
                .build();
    }

    // ==========================================
    // COMPANY TESTS
    // ==========================================

    @Test
    @DisplayName("createCompany: success when name is unique")
    void createCompany_Success() {
        CompanyRequest request = CompanyRequest.builder()
                .name("NewCorp")
                .website("https://newcorp.com")
                .build();

        when(companyRepository.existsByNameIgnoreCase("NewCorp")).thenReturn(false);
        when(companyRepository.save(any(Company.class))).thenAnswer(inv -> {
            Company c = inv.getArgument(0);
            c = Company.builder().id(UUID.randomUUID()).name(c.getName())
                    .website(c.getWebsite()).build();
            return c;
        });

        CompanyResponse response = recruitmentService.createCompany(request);

        assertThat(response).isNotNull();
        assertThat(response.getName()).isEqualTo("NewCorp");
        verify(companyRepository).save(any(Company.class));
    }

    @Test
    @DisplayName("createCompany: throws ConflictException when name already taken")
    void createCompany_DuplicateName_ThrowsConflict() {
        CompanyRequest request = CompanyRequest.builder().name("TechCorp").build();
        when(companyRepository.existsByNameIgnoreCase("TechCorp")).thenReturn(true);

        assertThatThrownBy(() -> recruitmentService.createCompany(request))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("already exists");

        verify(companyRepository, never()).save(any());
    }

    // ==========================================
    // JOB TESTS
    // ==========================================

    @Test
    @DisplayName("createJob: success when recruiter has company and valid experience")
    void createJob_Success() {
        JobRequest request = JobRequest.builder()
                .title("Senior Java Developer")
                .description("We need a Java dev")
                .location("Hanoi")
                .experienceMin(4)
                .experienceMax(6)
                .build();

        when(recruiterProfileRepository.findByUserId(userId)).thenReturn(Optional.of(recruiter));
        when(jobRepository.save(any(Job.class))).thenAnswer(inv -> {
            Job j = inv.getArgument(0);
            return Job.builder().id(UUID.randomUUID()).title(j.getTitle())
                    .description(j.getDescription()).company(j.getCompany())
                    .createdBy(j.getCreatedBy()).jobStatus(JobStatus.DRAFT).isActive(true)
                    .experienceMin(j.getExperienceMin()).experienceMax(j.getExperienceMax())
                    .jobLevel(j.getJobLevel())
                    .aiProcessingStatus("PENDING").build();
        });

        JobResponse response = recruitmentService.createJob(userId, request);

        assertThat(response).isNotNull();
        assertThat(response.getJobStatus()).isEqualTo(JobStatus.DRAFT);
        assertThat(response.getTitle()).isEqualTo("Senior Java Developer");
        assertThat(response.getExperienceMin()).isEqualTo(4);
        assertThat(response.getExperienceMax()).isEqualTo(6);
        assertThat(response.getJobLevel()).isEqualTo(com.jobmatch.module.recruitment.entity.JobLevel.SENIOR);
    }

    @Test
    @DisplayName("createJob: throws BadRequestException when experienceMin is null")
    void createJob_MissingExperience_ThrowsBadRequest() {
        JobRequest request = JobRequest.builder()
                .title("Java Developer")
                .description("We need a Java dev")
                .build();

        when(recruiterProfileRepository.findByUserId(userId)).thenReturn(Optional.of(recruiter));

        assertThatThrownBy(() -> recruitmentService.createJob(userId, request))
                .isInstanceOf(com.jobmatch.core.exception.BadRequestException.class)
                .hasMessageContaining("Minimum years of experience is required");
    }

    @Test
    @DisplayName("createJob: throws BadRequestException when experience range exceeds 2 years (e.g. 1-4)")
    void createJob_ExperienceRangeExceedsTwo_ThrowsBadRequest() {
        JobRequest request = JobRequest.builder()
                .title("Java Developer")
                .description("We need a Java dev")
                .experienceMin(1)
                .experienceMax(4)
                .build();

        when(recruiterProfileRepository.findByUserId(userId)).thenReturn(Optional.of(recruiter));

        assertThatThrownBy(() -> recruitmentService.createJob(userId, request))
                .isInstanceOf(com.jobmatch.core.exception.BadRequestException.class)
                .hasMessageContaining("Experience range cannot span more than 2 years");
    }

    @Test
    @DisplayName("createJob: throws BadRequestException when experienceMax is less than experienceMin")
    void createJob_ExperienceMaxLessThanMin_ThrowsBadRequest() {
        JobRequest request = JobRequest.builder()
                .title("Java Developer")
                .description("We need a Java dev")
                .experienceMin(3)
                .experienceMax(1)
                .build();

        when(recruiterProfileRepository.findByUserId(userId)).thenReturn(Optional.of(recruiter));

        assertThatThrownBy(() -> recruitmentService.createJob(userId, request))
                .isInstanceOf(com.jobmatch.core.exception.BadRequestException.class)
                .hasMessageContaining("cannot be less than minimum experience");
    }

    @Test
    @DisplayName("createJob: throws ResourceNotFoundException when recruiter has no profile")
    void createJob_NoProfile_Throws() {
        when(recruiterProfileRepository.findByUserId(userId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> recruitmentService.createJob(userId, JobRequest.builder()
                .title("Dev").description("desc").experienceMin(1).build()))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    @DisplayName("publishJob: DRAFT → PUBLISHED and triggers AI processing with experience")
    void publishJob_Success() {
        UUID jobId = UUID.randomUUID();
        Job job = Job.builder()
                .id(jobId)
                .company(company)
                .createdBy(user)
                .title("Java Dev")
                .description("desc")
                .experienceMin(2)
                .experienceMax(4)
                .jobStatus(JobStatus.DRAFT)
                .isActive(true)
                .aiProcessingStatus("PENDING")
                .build();

        when(recruiterProfileRepository.findByUserId(userId)).thenReturn(Optional.of(recruiter));
        when(jobRepository.findByIdAndCompanyId(jobId, company.getId())).thenReturn(Optional.of(job));
        when(jobRepository.save(any(Job.class))).thenAnswer(inv -> inv.getArgument(0));

        JobResponse response = recruitmentService.publishJob(userId, jobId);

        assertThat(response.getJobStatus()).isEqualTo(JobStatus.PUBLISHED);
        verify(eventPublisher).publishJobPublished(any(com.jobmatch.core.event.JobPublishedEvent.class));
    }

    @Test
    @DisplayName("publishJob: throws BadRequestException when job has no experienceMin")
    void publishJob_MissingExperience_ThrowsBadRequest() {
        UUID jobId = UUID.randomUUID();
        Job job = Job.builder()
                .id(jobId)
                .company(company)
                .createdBy(user)
                .title("Java Dev")
                .description("desc")
                .jobStatus(JobStatus.DRAFT)
                .isActive(true)
                .aiProcessingStatus("PENDING")
                .build();

        when(recruiterProfileRepository.findByUserId(userId)).thenReturn(Optional.of(recruiter));
        when(jobRepository.findByIdAndCompanyId(jobId, company.getId())).thenReturn(Optional.of(job));

        assertThatThrownBy(() -> recruitmentService.publishJob(userId, jobId))
                .isInstanceOf(com.jobmatch.core.exception.BadRequestException.class)
                .hasMessageContaining("Job must specify required experience before publishing");
    }

    @Test
    @DisplayName("publishJob: throws ConflictException when job is not DRAFT")
    void publishJob_NotDraft_ThrowsConflict() {
        UUID jobId = UUID.randomUUID();
        Job job = Job.builder().id(jobId).company(company).jobStatus(JobStatus.PUBLISHED)
                .isActive(true).aiProcessingStatus("DONE").build();

        when(recruiterProfileRepository.findByUserId(userId)).thenReturn(Optional.of(recruiter));
        when(jobRepository.findByIdAndCompanyId(jobId, company.getId())).thenReturn(Optional.of(job));

        assertThatThrownBy(() -> recruitmentService.publishJob(userId, jobId))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("Only DRAFT");

        verify(eventPublisher, never()).publishJobPublished(any());
    }

    @Test
    @DisplayName("publishJob: throws ForbiddenException when job belongs to different company")
    void publishJob_WrongCompany_ThrowsForbidden() {
        UUID jobId = UUID.randomUUID();

        when(recruiterProfileRepository.findByUserId(userId)).thenReturn(Optional.of(recruiter));
        when(jobRepository.findByIdAndCompanyId(jobId, company.getId())).thenReturn(Optional.empty());

        assertThatThrownBy(() -> recruitmentService.publishJob(userId, jobId))
                .isInstanceOf(ForbiddenException.class);
    }

    @Test
    @DisplayName("closeJob: PUBLISHED → CLOSED")
    void closeJob_Success() {
        UUID jobId = UUID.randomUUID();
        Job job = Job.builder().id(jobId).company(company).createdBy(user)
                .title("Java Dev").description("desc")
                .jobStatus(JobStatus.PUBLISHED).isActive(true).aiProcessingStatus("DONE").build();

        when(recruiterProfileRepository.findByUserId(userId)).thenReturn(Optional.of(recruiter));
        when(jobRepository.findByIdAndCompanyId(jobId, company.getId())).thenReturn(Optional.of(job));
        when(jobRepository.save(any(Job.class))).thenAnswer(inv -> inv.getArgument(0));

        JobResponse response = recruitmentService.closeJob(userId, jobId);

        assertThat(response.getJobStatus()).isEqualTo(JobStatus.CLOSED);
    }

    // ==========================================
    // JOB REQUIREMENT TESTS
    // ==========================================

    @Test
    @DisplayName("addRequirement: success")
    void addRequirement_Success() {
        UUID jobId = UUID.randomUUID();
        Job job = Job.builder().id(jobId).company(company).createdBy(user)
                .jobStatus(JobStatus.DRAFT).isActive(true).aiProcessingStatus("PENDING").build();

        JobRequirementRequest request = JobRequirementRequest.builder()
                .category("TECHNICAL")
                .name("Java")
                .minimumYears(3)
                .isRequired(true)
                .build();

        when(recruiterProfileRepository.findByUserId(userId)).thenReturn(Optional.of(recruiter));
        when(jobRepository.findByIdAndCompanyId(jobId, company.getId())).thenReturn(Optional.of(job));
        when(jobRequirementRepository.save(any(JobRequirement.class))).thenAnswer(inv -> {
            JobRequirement r = inv.getArgument(0);
            return JobRequirement.builder().id(UUID.randomUUID()).job(r.getJob())
                    .category(r.getCategory()).name(r.getName())
                    .minimumYears(r.getMinimumYears()).isRequired(r.getIsRequired()).build();
        });

        JobRequirementResponse response = recruitmentService.addRequirement(userId, jobId, request);

        assertThat(response).isNotNull();
        assertThat(response.getName()).isEqualTo("Java");
        assertThat(response.getIsRequired()).isTrue();
    }

    @Test
    @DisplayName("listRequirements: throws ResourceNotFoundException for non-existing job")
    void listRequirements_NotFound() {
        UUID jobId = UUID.randomUUID();
        when(jobRepository.existsById(jobId)).thenReturn(false);

        assertThatThrownBy(() -> recruitmentService.listRequirements(jobId))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    @DisplayName("deleteRequirement: success")
    void deleteRequirement_Success() {
        UUID jobId = UUID.randomUUID();
        UUID reqId = UUID.randomUUID();
        Job job = Job.builder().id(jobId).company(company).createdBy(user)
                .jobStatus(JobStatus.DRAFT).isActive(true).aiProcessingStatus("PENDING").build();
        JobRequirement req = JobRequirement.builder().id(reqId).job(job)
                .category("TECHNICAL").name("Java").isRequired(true).build();

        when(recruiterProfileRepository.findByUserId(userId)).thenReturn(Optional.of(recruiter));
        when(jobRepository.findByIdAndCompanyId(jobId, company.getId())).thenReturn(Optional.of(job));
        when(jobRequirementRepository.findByIdAndJobId(reqId, jobId)).thenReturn(Optional.of(req));

        recruitmentService.deleteRequirement(userId, jobId, reqId);

        verify(jobRequirementRepository).delete(req);
    }

    // ==========================================
    // LEVEL RESOLUTION TESTS
    // ==========================================

    @Test
    @DisplayName("resolveJobLevel: maps 0 years with intern title to INTERN")
    void resolveJobLevel_0Years_InternTitle() {
        var level = RecruitmentService.resolveJobLevel(0, 0, "Intern Java Developer", null);
        assertThat(level).isEqualTo(com.jobmatch.module.recruitment.entity.JobLevel.INTERN);
    }

    @Test
    @DisplayName("resolveJobLevel: maps 0 years without intern title to FRESHER")
    void resolveJobLevel_0Years_GeneralTitle() {
        var level = RecruitmentService.resolveJobLevel(0, 0, "Backend Developer", null);
        assertThat(level).isEqualTo(com.jobmatch.module.recruitment.entity.JobLevel.FRESHER);
    }

    @Test
    @DisplayName("resolveJobLevel: maps range 1-3 with Junior title to JUNIOR")
    void resolveJobLevel_Range1to3_JuniorTitle() {
        var level = RecruitmentService.resolveJobLevel(1, 3, "Junior Java Engineer", null);
        assertThat(level).isEqualTo(com.jobmatch.module.recruitment.entity.JobLevel.JUNIOR);
    }

    @Test
    @DisplayName("resolveJobLevel: maps range 1-3 without specific title keyword to MID_LEVEL")
    void resolveJobLevel_Range1to3_NeutralTitle() {
        var level = RecruitmentService.resolveJobLevel(1, 3, "Java Engineer", null);
        assertThat(level).isEqualTo(com.jobmatch.module.recruitment.entity.JobLevel.MID_LEVEL);
    }

    @Test
    @DisplayName("resolveJobLevel: maps 5-7 years with Tech Lead title to LEAD")
    void resolveJobLevel_5to7Years_TechLead() {
        var level = RecruitmentService.resolveJobLevel(5, 7, "Tech Lead - Backend", null);
        assertThat(level).isEqualTo(com.jobmatch.module.recruitment.entity.JobLevel.LEAD);
    }

    @Test
    @DisplayName("resolveJobLevel: maps 4-6 years to SENIOR")
    void resolveJobLevel_4to6Years() {
        var level = RecruitmentService.resolveJobLevel(4, 6, "Senior Software Engineer", null);
        assertThat(level).isEqualTo(com.jobmatch.module.recruitment.entity.JobLevel.SENIOR);
    }
}
