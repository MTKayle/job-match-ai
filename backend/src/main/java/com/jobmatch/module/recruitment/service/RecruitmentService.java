package com.jobmatch.module.recruitment.service;

import com.jobmatch.core.client.AiServiceClient;
import com.jobmatch.core.event.EventPublisher;
import com.jobmatch.core.event.JobPublishedEvent;
import com.jobmatch.core.event.JobUpdatedEvent;
import com.jobmatch.core.exception.ConflictException;
import com.jobmatch.core.exception.ForbiddenException;
import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.auth.repository.UserRepository;
import com.jobmatch.module.recruitment.dto.CompanyRequest;
import com.jobmatch.module.recruitment.dto.CompanyResponse;
import com.jobmatch.module.recruitment.dto.JobRequest;
import com.jobmatch.module.recruitment.dto.JobRequirementRequest;
import com.jobmatch.module.recruitment.dto.JobRequirementResponse;
import com.jobmatch.module.recruitment.dto.JobResponse;
import com.jobmatch.module.recruitment.dto.RecruiterProfileRequest;
import com.jobmatch.module.recruitment.dto.RecruiterProfileResponse;
import com.jobmatch.module.recruitment.entity.Company;
import com.jobmatch.module.recruitment.entity.Job;
import com.jobmatch.module.recruitment.entity.JobRequirement;
import com.jobmatch.module.recruitment.entity.JobStatus;
import com.jobmatch.module.recruitment.entity.RecruiterProfile;
import com.jobmatch.module.recruitment.repository.CompanyRepository;
import com.jobmatch.module.recruitment.repository.JobRepository;
import com.jobmatch.module.recruitment.repository.JobRequirementRepository;
import com.jobmatch.module.recruitment.repository.RecruiterProfileRepository;
import com.jobmatch.module.shared.entity.Skill;
import com.jobmatch.module.shared.repository.SkillRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class RecruitmentService {

    private final CompanyRepository companyRepository;
    private final RecruiterProfileRepository recruiterProfileRepository;
    private final JobRepository jobRepository;
    private final JobRequirementRepository jobRequirementRepository;
    private final SkillRepository skillRepository;
    private final UserRepository userRepository;
    private final AiServiceClient aiServiceClient;
    private final EventPublisher eventPublisher;
    private final com.jobmatch.module.application.repository.ApplicationRepository applicationRepository;

    // ==========================================
    // COMPANY
    // ==========================================

    @Transactional
    public CompanyResponse createCompany(CompanyRequest request) {
        if (companyRepository.existsByNameIgnoreCase(request.getName())) {
            throw new ConflictException(
                    "Company with name '" + request.getName() + "' already exists",
                    "COMPANY_NAME_TAKEN"
            );
        }
        Company company = Company.builder()
                .name(request.getName())
                .website(request.getWebsite())
                .description(request.getDescription())
                .build();
        company = companyRepository.save(company);
        log.info("Created company: {}", company.getId());
        return CompanyResponse.fromEntity(company);
    }

    @Transactional(readOnly = true)
    public List<CompanyResponse> listCompanies() {
        return companyRepository.findAll().stream()
                .map(CompanyResponse::fromEntity)
                .toList();
    }

    @Transactional(readOnly = true)
    public CompanyResponse getCompany(UUID companyId) {
        Company company = companyRepository.findById(companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Company", "id", companyId));
        return CompanyResponse.fromEntity(company);
    }

    // ==========================================
    // RECRUITER PROFILE
    // ==========================================

    @Transactional(readOnly = true)
    public RecruiterProfileResponse getRecruiterProfile(UUID userId) {
        RecruiterProfile profile = recruiterProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("RecruiterProfile", "userId", userId));
        return RecruiterProfileResponse.fromEntity(profile);
    }

    @Transactional
    public RecruiterProfileResponse upsertRecruiterProfile(UUID userId, RecruiterProfileRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));

        RecruiterProfile profile = recruiterProfileRepository.findByUserId(userId)
                .orElse(RecruiterProfile.builder().user(user).build());

        if (request.getCompanyId() != null) {
            Company company = companyRepository.findById(request.getCompanyId())
                    .orElseThrow(() -> new ResourceNotFoundException("Company", "id", request.getCompanyId()));
            profile.setCompany(company);
        }
        if (request.getTitle() != null) {
            profile.setTitle(request.getTitle());
        }

        profile = recruiterProfileRepository.save(profile);
        return RecruiterProfileResponse.fromEntity(profile);
    }

    // ==========================================
    // JOB
    // ==========================================

    /**
     * Create a new job in DRAFT status.
     * The recruiter must have a profile linked to a company.
     */
    @Transactional
    public JobResponse createJob(UUID userId, JobRequest request) {
        RecruiterProfile recruiter = getRecruiterProfileByUserId(userId);

        User creator = recruiter.getUser();
        Company company = recruiter.getCompany();

        Job job = Job.builder()
                .company(company)
                .createdBy(creator)
                .title(request.getTitle())
                .description(request.getDescription())
                .location(request.getLocation())
                .jobType(request.getJobType())
                .jobLevel(request.getJobLevel())
                .salaryMin(request.getSalaryMin())
                .salaryMax(request.getSalaryMax())
                .salaryCurrency(request.getSalaryCurrency())
                .closesOn(request.getClosesOn())
                .jobStatus(JobStatus.DRAFT)
                .build();

        job = jobRepository.save(job);
        log.info("Created job {} (DRAFT) for company {}", job.getId(), company.getId());
        return JobResponse.fromEntity(job);
    }

    @Transactional(readOnly = true)
    public Page<JobResponse> listPublicJobs(String keyword, String location, UUID companyId, Pageable pageable) {
        return jobRepository.findPublicJobs(JobStatus.PUBLISHED, keyword, location, companyId, pageable)
                .map(JobResponse::fromEntity);
    }

    @Transactional(readOnly = true)
    public JobResponse getPublicJob(UUID jobId) {
        Job job = jobRepository.findById(jobId)
                .orElseThrow(() -> new ResourceNotFoundException("Job", "id", jobId));
        if (job.getJobStatus() != JobStatus.PUBLISHED || !job.getIsActive()) {
            throw new ResourceNotFoundException("Job", "id", jobId);
        }
        JobResponse resp = JobResponse.fromEntity(job);
        resp.setApplicantCount(applicationRepository.countByJobId(job.getId()));
        return resp;
    }

    @Transactional(readOnly = true)
    public List<JobResponse> listMyCompanyJobs(UUID userId) {
        RecruiterProfile recruiter = getRecruiterProfileByUserId(userId);
        return jobRepository.findByCompanyIdOrderByCreatedAtDesc(recruiter.getCompany().getId())
                .stream()
                .map(job -> {
                    JobResponse resp = JobResponse.fromEntity(job);
                    resp.setApplicantCount(applicationRepository.countByJobId(job.getId()));
                    return resp;
                })
                .toList();
    }

    @Transactional
    public JobResponse updateJob(UUID userId, UUID jobId, JobRequest request) {
        Job job = getOwnedJob(userId, jobId);

        if (job.getJobStatus() == JobStatus.CLOSED || job.getJobStatus() == JobStatus.ARCHIVED) {
            throw new ConflictException(
                    "Cannot edit a job that is " + job.getJobStatus(),
                    "JOB_NOT_EDITABLE"
            );
        }

        job.setTitle(request.getTitle());
        job.setDescription(request.getDescription());
        job.setLocation(request.getLocation());
        job.setJobType(request.getJobType());
        job.setJobLevel(request.getJobLevel());
        job.setSalaryMin(request.getSalaryMin());
        job.setSalaryMax(request.getSalaryMax());
        job.setSalaryCurrency(request.getSalaryCurrency());
        job.setClosesOn(request.getClosesOn());

        job = jobRepository.save(job);

        // J5-3: Publish JobUpdatedEvent if job is already PUBLISHED (AI needs to re-embed)
        if (job.getJobStatus() == JobStatus.PUBLISHED) {
            List<String> requiredSkillNames = jobRequirementRepository
                    .findByJobIdOrderByCategoryAscNameAsc(job.getId())
                    .stream()
                    .map(r -> r.getName())
                    .toList();

            JobUpdatedEvent event = JobUpdatedEvent.builder()
                    .jobId(job.getId())
                    .title(job.getTitle())
                    .description(job.getDescription())
                    .requiredSkills(requiredSkillNames)
                    .location(job.getLocation())
                    .build();
            eventPublisher.publishJobUpdated(event);
        }

        return JobResponse.fromEntity(job);
    }

    /**
     * Publish a job: DRAFT → PUBLISHED.
     * Triggers AI JD processing after transition via Kafka event.
     */
    @Transactional
    public JobResponse publishJob(UUID userId, UUID jobId) {
        Job job = getOwnedJob(userId, jobId);

        if (job.getJobStatus() != JobStatus.DRAFT) {
            throw new ConflictException(
                    "Only DRAFT jobs can be published. Current status: " + job.getJobStatus(),
                    "INVALID_JOB_TRANSITION"
            );
        }

        job.setJobStatus(JobStatus.PUBLISHED);
        job.setAiProcessingStatus("PENDING");
        job = jobRepository.save(job);
        log.info("Published job: {}", jobId);

        // J5-3: Publish JobPublishedEvent — replaces direct aiServiceClient.processJd call
        List<String> requiredSkillNames = jobRequirementRepository
                .findByJobIdOrderByCategoryAscNameAsc(job.getId())
                .stream()
                .map(r -> r.getName())
                .toList();

        JobPublishedEvent event = JobPublishedEvent.builder()
                .jobId(job.getId())
                .companyId(job.getCompany().getId())
                .title(job.getTitle())
                .description(job.getDescription())
                .requiredSkills(requiredSkillNames)
                .location(job.getLocation())
                .build();
        eventPublisher.publishJobPublished(event);

        return JobResponse.fromEntity(job);
    }

    /**
     * Close a job: PUBLISHED → CLOSED.
     */
    @Transactional
    public JobResponse closeJob(UUID userId, UUID jobId) {
        Job job = getOwnedJob(userId, jobId);

        if (job.getJobStatus() != JobStatus.PUBLISHED) {
            throw new ConflictException(
                    "Only PUBLISHED jobs can be closed. Current status: " + job.getJobStatus(),
                    "INVALID_JOB_TRANSITION"
            );
        }

        job.setJobStatus(JobStatus.CLOSED);
        job = jobRepository.save(job);
        log.info("Closed job: {}", jobId);
        return JobResponse.fromEntity(job);
    }

    // ==========================================
    // JOB REQUIREMENTS
    // ==========================================

    @Transactional(readOnly = true)
    public List<JobRequirementResponse> listRequirements(UUID jobId) {
        // Anyone can view requirements for any job
        if (!jobRepository.existsById(jobId)) {
            throw new ResourceNotFoundException("Job", "id", jobId);
        }
        return jobRequirementRepository.findByJobIdOrderByCategoryAscNameAsc(jobId)
                .stream()
                .map(JobRequirementResponse::fromEntity)
                .toList();
    }

    @Transactional
    public JobRequirementResponse addRequirement(UUID userId, UUID jobId, JobRequirementRequest request) {
        Job job = getOwnedJob(userId, jobId);

        Skill skill = null;
        if (request.getSkillId() != null) {
            skill = skillRepository.findById(request.getSkillId())
                    .orElseThrow(() -> new ResourceNotFoundException("Skill", "id", request.getSkillId()));
        }

        JobRequirement req = JobRequirement.builder()
                .job(job)
                .skill(skill)
                .category(request.getCategory())
                .name(request.getName())
                .minimumYears(request.getMinimumYears())
                .minimumProficiency(request.getMinimumProficiency())
                .isRequired(request.getIsRequired() != null ? request.getIsRequired() : true)
                .build();

        req = jobRequirementRepository.save(req);
        return JobRequirementResponse.fromEntity(req);
    }

    @Transactional
    public JobRequirementResponse updateRequirement(UUID userId, UUID jobId, UUID reqId, JobRequirementRequest request) {
        getOwnedJob(userId, jobId); // ownership check

        JobRequirement req = jobRequirementRepository.findByIdAndJobId(reqId, jobId)
                .orElseThrow(() -> new ResourceNotFoundException("JobRequirement", "id", reqId));

        Skill skill = null;
        if (request.getSkillId() != null) {
            skill = skillRepository.findById(request.getSkillId())
                    .orElseThrow(() -> new ResourceNotFoundException("Skill", "id", request.getSkillId()));
        }

        req.setSkill(skill);
        req.setCategory(request.getCategory());
        req.setName(request.getName());
        req.setMinimumYears(request.getMinimumYears());
        req.setMinimumProficiency(request.getMinimumProficiency());
        if (request.getIsRequired() != null) {
            req.setIsRequired(request.getIsRequired());
        }

        req = jobRequirementRepository.save(req);
        return JobRequirementResponse.fromEntity(req);
    }

    @Transactional
    public void deleteRequirement(UUID userId, UUID jobId, UUID reqId) {
        getOwnedJob(userId, jobId); // ownership check

        JobRequirement req = jobRequirementRepository.findByIdAndJobId(reqId, jobId)
                .orElseThrow(() -> new ResourceNotFoundException("JobRequirement", "id", reqId));

        jobRequirementRepository.delete(req);
    }

    // ==========================================
    // HELPERS
    // ==========================================

    private RecruiterProfile getRecruiterProfileByUserId(UUID userId) {
        RecruiterProfile recruiter = recruiterProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("RecruiterProfile", "userId", userId));
        if (recruiter.getCompany() == null) {
            throw new ConflictException(
                    "Recruiter profile must be linked to a company before managing jobs",
                    "RECRUITER_NO_COMPANY"
            );
        }
        return recruiter;
    }

    /**
     * Fetch a job and verify the calling recruiter's company owns it.
     */
    private Job getOwnedJob(UUID userId, UUID jobId) {
        RecruiterProfile recruiter = getRecruiterProfileByUserId(userId);
        UUID companyId = recruiter.getCompany().getId();

        return jobRepository.findByIdAndCompanyId(jobId, companyId)
                .orElseThrow(() -> new ForbiddenException("You do not have permission to manage this job"));
    }
}
