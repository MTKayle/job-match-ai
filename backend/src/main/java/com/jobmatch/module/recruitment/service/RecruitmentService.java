package com.jobmatch.module.recruitment.service;

import com.jobmatch.core.event.EventPublisher;
import com.jobmatch.core.event.JobPublishedEvent;
import com.jobmatch.core.event.JobUpdatedEvent;
import com.jobmatch.core.exception.BadRequestException;
import com.jobmatch.core.exception.ConflictException;
import com.jobmatch.core.exception.ForbiddenException;
import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.auth.repository.UserRepository;
import com.jobmatch.module.billing.service.EntitlementService;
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
import com.jobmatch.module.recruitment.entity.JobLevel;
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
    private final EventPublisher eventPublisher;
    private final com.jobmatch.module.application.repository.ApplicationRepository applicationRepository;
    private final EntitlementService entitlementService;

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

    @Transactional
    public CompanyResponse updateCompany(UUID userId, UUID companyId, CompanyRequest request) {
        Company company = companyRepository.findById(companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Company", "id", companyId));

        RecruiterProfile profile = recruiterProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ForbiddenException(
                        "Recruiter profile is required to update company details",
                        "FORBIDDEN_COMPANY_UPDATE"
                ));

        if (profile.getCompany() == null || !profile.getCompany().getId().equals(companyId)) {
            throw new ForbiddenException(
                    "You can only update your linked company",
                    "FORBIDDEN_COMPANY_UPDATE"
            );
        }

        String trimmedName = request.getName().trim();
        if (companyRepository.existsByNameIgnoreCaseAndIdNot(trimmedName, companyId)) {
            throw new ConflictException(
                    "Company with name '" + trimmedName + "' already exists",
                    "COMPANY_NAME_TAKEN"
            );
        }

        company.setName(trimmedName);
        company.setWebsite(request.getWebsite() != null && !request.getWebsite().isBlank() ? request.getWebsite().trim() : null);
        company.setDescription(request.getDescription() != null && !request.getDescription().isBlank() ? request.getDescription().trim() : null);
        company = companyRepository.save(company);
        log.info("Updated company {} by recruiter {}", company.getId(), userId);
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

        validateExperienceRange(request.getExperienceMin(), request.getExperienceMax());
        Integer expMin = request.getExperienceMin();
        Integer expMax = request.getExperienceMax();

        JobLevel resolvedLevel = request.getJobLevel() != null
                ? request.getJobLevel()
                : resolveJobLevel(expMin, expMax, request.getTitle(), null);

        Job job = Job.builder()
                .company(company)
                .createdBy(creator)
                .title(request.getTitle())
                .description(request.getDescription())
                .location(request.getLocation())
                .jobType(request.getJobType())
                .jobLevel(resolvedLevel)
                .experienceMin(expMin)
                .experienceMax(expMax)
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
        if (request.getExperienceMin() != null) {
            validateExperienceRange(request.getExperienceMin(), request.getExperienceMax());
            Integer expMin = request.getExperienceMin();
            Integer expMax = request.getExperienceMax();
            job.setExperienceMin(expMin);
            job.setExperienceMax(expMax);
            if (request.getJobLevel() == null) {
                job.setJobLevel(resolveJobLevel(expMin, expMax, request.getTitle(), job.getJobLevel()));
            }
        }
        if (request.getJobLevel() != null) {
            job.setJobLevel(request.getJobLevel());
        }
        job.setSalaryMin(request.getSalaryMin());
        job.setSalaryMax(request.getSalaryMax());
        job.setSalaryCurrency(request.getSalaryCurrency());
        job.setClosesOn(request.getClosesOn());
        job.setVersion((job.getVersion() != null ? job.getVersion() : 1) + 1);

        job = jobRepository.save(job);

        // J5-3: Publish JobUpdatedEvent if job is already PUBLISHED (AI needs to re-embed)
        if (job.getJobStatus() == JobStatus.PUBLISHED) {
            publishJobUpdatedEvent(job);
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

        // Billing gatekeeper: kiểm tra giới hạn số tin đăng ACTIVE của công ty
        long activeJobsCount = jobRepository.countByCompanyIdAndJobStatus(job.getCompany().getId(), JobStatus.PUBLISHED);
        entitlementService.checkCountQuota(userId, EntitlementService.FEATURE_ACTIVE_JOBS, activeJobsCount, "RECRUITER_STARTER");

        if (job.getExperienceMin() == null) {
            throw new BadRequestException("Job must specify required experience before publishing", "MISSING_EXPERIENCE_RANGE");
        }
        validateExperienceRange(job.getExperienceMin(), job.getExperienceMax());
        if (job.getJobLevel() == null) {
            job.setJobLevel(resolveJobLevel(job.getExperienceMin(), job.getExperienceMax(), job.getTitle(), null));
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
                .minExperienceYears(job.getExperienceMin())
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
        job.setIsActive(false);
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
        bumpVersionAndPublishIfPublished(job);
        return JobRequirementResponse.fromEntity(req);
    }

    @Transactional
    public JobRequirementResponse updateRequirement(UUID userId, UUID jobId, UUID reqId, JobRequirementRequest request) {
        Job job = getOwnedJob(userId, jobId); // ownership check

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
        bumpVersionAndPublishIfPublished(job);
        return JobRequirementResponse.fromEntity(req);
    }

    @Transactional
    public void deleteRequirement(UUID userId, UUID jobId, UUID reqId) {
        Job job = getOwnedJob(userId, jobId); // ownership check

        JobRequirement req = jobRequirementRepository.findByIdAndJobId(reqId, jobId)
                .orElseThrow(() -> new ResourceNotFoundException("JobRequirement", "id", reqId));

        jobRequirementRepository.delete(req);
        bumpVersionAndPublishIfPublished(job);
    }

    // ==========================================
    // HELPERS
    // ==========================================

    private void bumpVersionAndPublishIfPublished(Job job) {
        if (job.getJobStatus() == JobStatus.PUBLISHED) {
            job.setVersion((job.getVersion() != null ? job.getVersion() : 1) + 1);
            job = jobRepository.save(job);
            publishJobUpdatedEvent(job);
        }
    }

    private void publishJobUpdatedEvent(Job job) {
        List<String> requiredSkillNames = jobRequirementRepository
                .findByJobIdOrderByCategoryAscNameAsc(job.getId())
                .stream()
                .map(JobRequirement::getName)
                .toList();

        JobUpdatedEvent event = JobUpdatedEvent.builder()
                .jobId(job.getId())
                .title(job.getTitle())
                .description(job.getDescription())
                .requiredSkills(requiredSkillNames)
                .minExperienceYears(job.getExperienceMin())
                .location(job.getLocation())
                .build();
        eventPublisher.publishJobUpdated(event);
    }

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

    public void validateExperienceRange(Integer min, Integer max) {
        if (min == null) {
            throw new BadRequestException("Minimum years of experience is required", "INVALID_EXPERIENCE_RANGE");
        }
        if (min < 0) {
            throw new BadRequestException("Minimum years of experience must be non-negative", "INVALID_EXPERIENCE_RANGE");
        }
        if (max != null) {
            if (max < min) {
                throw new BadRequestException(
                        "Maximum experience (" + max + ") cannot be less than minimum experience (" + min + ")",
                        "INVALID_EXPERIENCE_RANGE"
                );
            }
            if ((max - min) > 2) {
                throw new BadRequestException(
                        "Experience range cannot span more than 2 years (e.g., 1-3 years). Given: " + min + "-" + max + " years",
                        "INVALID_EXPERIENCE_RANGE"
                );
            }
        }
    }

    public static JobLevel resolveJobLevel(Integer minExp, Integer maxExp, String title, JobLevel existingLevel) {
        if (minExp == null && maxExp == null) {
            return existingLevel != null ? existingLevel : JobLevel.MID_LEVEL;
        }
        int min = minExp != null ? minExp : 0;
        int max = maxExp != null ? maxExp : min;
        String t = title != null ? title.toLowerCase() : "";

        // Check title for explicit level keywords
        JobLevel titleLevel = null;
        if (t.contains("intern") || t.contains("thực tập")) {
            titleLevel = JobLevel.INTERN;
        } else if (t.contains("fresher")) {
            titleLevel = JobLevel.FRESHER;
        } else if (t.contains("junior")) {
            titleLevel = JobLevel.JUNIOR;
        } else if (t.contains("senior")) {
            titleLevel = JobLevel.SENIOR;
        } else if (t.contains("lead") || t.contains("trưởng nhóm") || t.contains("principal")) {
            titleLevel = JobLevel.LEAD;
        } else if (t.contains("manager") || t.contains("quản lý")) {
            titleLevel = JobLevel.MANAGER;
        } else if (t.contains("mid") || t.contains("middle")) {
            titleLevel = JobLevel.MID_LEVEL;
        }

        // If title explicitly has a level keyword and it's plausible with experience
        if (titleLevel != null) {
            if (!(min >= 4 && (titleLevel == JobLevel.INTERN || titleLevel == JobLevel.FRESHER))
                    && !(max <= 1 && (titleLevel == JobLevel.SENIOR || titleLevel == JobLevel.LEAD || titleLevel == JobLevel.MANAGER))) {
                return titleLevel;
            }
        }

        // Map primarily from years of experience
        if (min == 0 && max == 0) {
            return titleLevel != null ? titleLevel : JobLevel.FRESHER;
        }
        if (max <= 1) {
            return min == 0 ? JobLevel.FRESHER : JobLevel.JUNIOR;
        }
        double avg = (min + max) / 2.0;
        if (avg < 1.0) {
            return JobLevel.FRESHER;
        } else if (avg < 2.0) {
            return JobLevel.JUNIOR;
        } else if (avg < 4.5) {
            return JobLevel.MID_LEVEL;
        } else if (avg < 6.5) {
            return JobLevel.SENIOR;
        } else {
            return JobLevel.LEAD;
        }
    }
}
