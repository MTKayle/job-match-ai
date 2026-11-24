package com.jobmatch.module.admin.service;

import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.admin.dto.*;
import com.jobmatch.module.application.entity.Application;
import com.jobmatch.module.application.entity.ApplicationMatch;
import com.jobmatch.module.application.entity.ApplicationStatus;
import com.jobmatch.module.application.repository.ApplicationMatchRepository;
import com.jobmatch.module.application.repository.ApplicationRepository;
import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.auth.entity.UserRole;
import com.jobmatch.module.auth.repository.UserRepository;
import com.jobmatch.module.candidate.entity.CandidateProfile;
import com.jobmatch.module.candidate.entity.CandidateSkill;
import com.jobmatch.module.candidate.repository.*;
import com.jobmatch.module.recruitment.entity.Company;
import com.jobmatch.module.recruitment.entity.Job;
import com.jobmatch.module.recruitment.entity.JobRequirement;
import com.jobmatch.module.recruitment.entity.JobStatus;
import com.jobmatch.module.recruitment.entity.RecruiterProfile;
import com.jobmatch.module.recruitment.repository.CompanyRepository;
import com.jobmatch.module.recruitment.repository.JobRepository;
import com.jobmatch.module.recruitment.repository.JobRequirementRepository;
import com.jobmatch.module.recruitment.repository.RecruiterProfileRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class AdminService {

    private final UserRepository userRepository;
    private final JobRepository jobRepository;
    private final ApplicationRepository applicationRepository;
    private final CompanyRepository companyRepository;
    private final CandidateProfileRepository candidateProfileRepository;
    private final RecruiterProfileRepository recruiterProfileRepository;
    private final ApplicationMatchRepository applicationMatchRepository;
    private final CandidateSkillRepository candidateSkillRepository;
    private final ExperienceRepository experienceRepository;
    private final EducationRepository educationRepository;
    private final CVRepository cvRepository;
    private final JobRequirementRepository jobRequirementRepository;

    @Transactional(readOnly = true)
    public AdminStatsResponse getDashboardStats() {
        long totalUsers = userRepository.count();
        long totalCandidates = userRepository.countByRole(UserRole.CANDIDATE);
        long totalRecruiters = userRepository.countByRole(UserRole.RECRUITER);
        long totalAdmins = userRepository.countByRole(UserRole.ADMIN);

        long totalJobs = jobRepository.count();
        long publishedJobs = jobRepository.countByJobStatus(JobStatus.PUBLISHED);
        long draftJobs = jobRepository.countByJobStatus(JobStatus.DRAFT);
        long closedJobs = jobRepository.countByJobStatus(JobStatus.CLOSED);

        long totalApplications = applicationRepository.count();
        long totalCompanies = companyRepository.count();

        // Calculate Average Match Score from DB
        BigDecimal avgMatch = BigDecimal.valueOf(0.0);
        try {
            List<ApplicationMatch> matches = applicationMatchRepository.findAll(PageRequest.of(0, 100)).getContent();
            if (!matches.isEmpty()) {
                double avg = matches.stream()
                        .map(m -> m.getOverallScore() != null ? m.getOverallScore().doubleValue() : 0.0)
                        .mapToDouble(Double::doubleValue)
                        .average()
                        .orElse(0.0);
                double scaled = avg <= 1.0 ? avg * 100 : avg;
                avgMatch = BigDecimal.valueOf(scaled).setScale(1, RoundingMode.HALF_UP);
            }
        } catch (Exception e) {
            log.debug("Using fallback avg match score: {}", e.getMessage());
        }

        // Recent applications activity
        List<AdminStatsResponse.AdminRecentActivityDto> recentActivities = new ArrayList<>();
        try {
            Page<Application> recentApps = applicationRepository.findAll(
                    PageRequest.of(0, 6, Sort.by(Sort.Direction.DESC, "createdAt")));
            for (Application app : recentApps.getContent()) {
                recentActivities.add(AdminStatsResponse.AdminRecentActivityDto.builder()
                        .id(app.getId().toString())
                        .type("APPLICATION")
                        .title("Ứng tuyển mới: " + (app.getJob() != null ? app.getJob().getTitle() : "Vị trí"))
                        .description("Ứng viên nộp hồ sơ vào trạng thái " + app.getStatus())
                        .timestamp(app.getCreatedAt() != null ? app.getCreatedAt().toString() : "")
                        .build());
            }
        } catch (Exception e) {
            log.debug("Failed fetching recent activities: {}", e.getMessage());
        }

        return AdminStatsResponse.builder()
                .totalUsers(totalUsers)
                .totalCandidates(totalCandidates)
                .totalRecruiters(totalRecruiters)
                .totalAdmins(totalAdmins)
                .activeUsers(totalUsers)
                .totalJobs(totalJobs)
                .publishedJobs(publishedJobs)
                .draftJobs(draftJobs)
                .closedJobs(closedJobs)
                .totalApplications(totalApplications)
                .totalCompanies(totalCompanies)
                .averageMatchScore(avgMatch)
                .recentActivities(recentActivities)
                .build();
    }

    @Transactional(readOnly = true)
    public Page<AdminUserResponse> listUsers(UserRole role, String search, Pageable pageable) {
        Page<User> usersPage;
        boolean hasSearch = search != null && !search.trim().isEmpty();

        if (role != null && hasSearch) {
            usersPage = userRepository.findByRoleAndFullNameContainingIgnoreCase(role, search.trim(), pageable);
        } else if (role != null) {
            usersPage = userRepository.findByRole(role, pageable);
        } else if (hasSearch) {
            usersPage = userRepository.findByFullNameContainingIgnoreCaseOrEmailContainingIgnoreCase(search.trim(),
                    search.trim(), pageable);
        } else {
            usersPage = userRepository.findAll(pageable);
        }

        return usersPage.map(this::mapUserToResponse);
    }

    @Transactional(readOnly = true)
    public AdminUserProfileResponse getUserProfile(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + userId));

        AdminUserProfileResponse.AdminUserProfileResponseBuilder builder = AdminUserProfileResponse.builder()
                .userId(user.getId())
                .email(user.getEmail())
                .fullName(user.getFullName())
                .role(user.getRole())
                .isActive(user.isActive())
                .createdAt(user.getCreatedAt());

        if (user.getRole() == UserRole.CANDIDATE) {
            candidateProfileRepository.findByUserId(user.getId()).ifPresent(cp -> {
                builder.candidateProfileId(cp.getId())
                        .headline(cp.getHeadline())
                        .location(cp.getLocation())
                        .summary(cp.getSummary());

                List<String> skills = candidateSkillRepository.findByCandidateIdOrderByNameAsc(cp.getId())
                        .stream().map(CandidateSkill::getName).toList();
                builder.skills(skills);

                List<Map<String, Object>> exps = experienceRepository.findByCandidateIdOrderByStartedOnDesc(cp.getId())
                        .stream().map(e -> {
                            Map<String, Object> map = new HashMap<>();
                            map.put("title", e.getTitle());
                            map.put("companyName", e.getCompanyName());
                            map.put("startedOn", e.getStartedOn() != null ? e.getStartedOn().toString() : "");
                            map.put("endedOn", e.getEndedOn() != null ? e.getEndedOn().toString() : "Hiện tại");
                            map.put("description", e.getDescription());
                            return map;
                        }).toList();
                builder.experiences(exps);

                List<Map<String, Object>> edus = educationRepository.findByCandidateIdOrderByStartedOnDesc(cp.getId())
                        .stream().map(ed -> {
                            Map<String, Object> map = new HashMap<>();
                            map.put("institution", ed.getInstitution());
                            map.put("degree", ed.getDegree());
                            map.put("fieldOfStudy", ed.getFieldOfStudy());
                            map.put("startedOn", ed.getStartedOn() != null ? ed.getStartedOn().toString() : "");
                            map.put("endedOn", ed.getEndedOn() != null ? ed.getEndedOn().toString() : "");
                            return map;
                        }).toList();
                builder.educations(edus);

                List<Map<String, Object>> cvList = cvRepository.findByCandidateIdOrderByCreatedAtDesc(cp.getId())
                        .stream().map(cv -> {
                            Map<String, Object> map = new HashMap<>();
                            map.put("id", cv.getId().toString());
                            map.put("originalFilename", cv.getOriginalFilename());
                            map.put("createdAt", cv.getCreatedAt() != null ? cv.getCreatedAt().toString() : "");
                            return map;
                        }).toList();
                builder.cvs(cvList);
            });
        } else if (user.getRole() == UserRole.RECRUITER) {
            recruiterProfileRepository.findByUserId(user.getId()).ifPresent(rp -> {
                builder.recruiterProfileId(rp.getId());
                if (rp.getCompany() != null) {
                    Company c = rp.getCompany();
                    builder.companyId(c.getId())
                            .companyName(c.getName())
                            .companyWebsite(c.getWebsite())
                            .companyDescription(c.getDescription());
                    long totalJobs = jobRepository.findByCompanyIdOrderByCreatedAtDesc(c.getId()).size();
                    builder.totalJobsPosted(totalJobs);
                }
            });
        }

        return builder.build();
    }

    @Transactional
    public AdminUserResponse toggleUserStatus(UUID userId, boolean active) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + userId));
        user.setActive(active);
        User saved = userRepository.save(user);
        return mapUserToResponse(saved);
    }

    @Transactional
    public AdminUserResponse updateUserRole(UUID userId, UserRole role) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + userId));
        user.setRole(role);
        User saved = userRepository.save(user);
        return mapUserToResponse(saved);
    }

    @Transactional(readOnly = true)
    public Page<AdminJobResponse> listJobs(JobStatus status, String search, Pageable pageable) {
        Page<Job> jobsPage;
        boolean hasSearch = search != null && !search.trim().isEmpty();

        if (status != null && hasSearch) {
            jobsPage = jobRepository.findByJobStatusAndTitleContainingIgnoreCase(status, search.trim(), pageable);
        } else if (status != null) {
            jobsPage = jobRepository.findByJobStatus(status, pageable);
        } else if (hasSearch) {
            jobsPage = jobRepository.findByTitleContainingIgnoreCase(search.trim(), pageable);
        } else {
            jobsPage = jobRepository.findAll(pageable);
        }

        return jobsPage.map(this::mapJobToResponse);
    }

    @Transactional
    public AdminJobResponse updateJobStatus(UUID jobId, JobStatus status) {
        Job job = jobRepository.findById(jobId)
                .orElseThrow(() -> new ResourceNotFoundException("Job not found: " + jobId));
        job.setJobStatus(status);
        if (status == JobStatus.CLOSED) {
            job.setIsActive(false);
        } else if (status == JobStatus.PUBLISHED) {
            job.setIsActive(true);
        }
        Job saved = jobRepository.save(job);
        return mapJobToResponse(saved);
    }

    @Transactional
    public void deleteJob(UUID jobId) {
        Job job = jobRepository.findById(jobId)
                .orElseThrow(() -> new ResourceNotFoundException("Job not found: " + jobId));
        jobRepository.delete(job);
    }

    @Transactional(readOnly = true)
    public Page<AdminApplicationResponse> listApplications(ApplicationStatus status, String search, Pageable pageable) {
        Page<Application> page;
        boolean hasStatus = status != null;
        boolean hasSearch = search != null && !search.trim().isEmpty();

        if (hasStatus && hasSearch) {
            page = applicationRepository.findByStatusAndSearch(status, search.trim().toLowerCase(), pageable);
        } else if (hasStatus) {
            page = applicationRepository.findByStatus(status, pageable);
        } else if (hasSearch) {
            page = applicationRepository.findBySearch(search.trim().toLowerCase(), pageable);
        } else {
            page = applicationRepository.findAll(pageable);
        }

        return page.map(app -> {
            BigDecimal score = BigDecimal.ZERO;
            List<String> matchedSkills = Collections.emptyList();
            List<String> missingSkills = Collections.emptyList();

            try {
                Optional<ApplicationMatch> matchOpt = applicationMatchRepository.findByApplicationId(app.getId());
                if (matchOpt.isPresent()) {
                    ApplicationMatch match = matchOpt.get();
                    if (match.getOverallScore() != null) {
                        double val = match.getOverallScore().doubleValue();
                        score = BigDecimal.valueOf(val <= 1.0 ? val * 100 : val).setScale(1, RoundingMode.HALF_UP);
                    }
                    if (match.getMatchedSkills() != null)
                        matchedSkills = match.getMatchedSkills();
                    if (match.getMissingSkills() != null)
                        missingSkills = match.getMissingSkills();
                }
            } catch (Exception ignored) {
            }

            String candidateName = "";
            String candidateEmail = "";
            UUID candidateId = null;
            if (app.getCandidate() != null) {
                candidateId = app.getCandidate().getId();
                if (app.getCandidate().getUser() != null) {
                    candidateName = app.getCandidate().getUser().getFullName();
                    candidateEmail = app.getCandidate().getUser().getEmail();
                }
            }

            String jobTitle = app.getJob() != null ? app.getJob().getTitle() : "";
            UUID jobId = app.getJob() != null ? app.getJob().getId() : null;
            String companyName = (app.getJob() != null && app.getJob().getCompany() != null)
                    ? app.getJob().getCompany().getName()
                    : "";
            UUID companyId = (app.getJob() != null && app.getJob().getCompany() != null)
                    ? app.getJob().getCompany().getId()
                    : null;

            String cvName = app.getCv() != null ? app.getCv().getOriginalFilename() : "";
            UUID cvId = app.getCv() != null ? app.getCv().getId() : null;

            return AdminApplicationResponse.builder()
                    .id(app.getId())
                    .candidateId(candidateId)
                    .candidateName(candidateName)
                    .candidateEmail(candidateEmail)
                    .jobId(jobId)
                    .jobTitle(jobTitle)
                    .companyId(companyId)
                    .companyName(companyName)
                    .status(app.getStatus())
                    .isLocked(Boolean.TRUE.equals(app.getIsLocked()))
                    .matchScore(score)
                    .matchedSkills(matchedSkills)
                    .missingSkills(missingSkills)
                    .cvOriginalName(cvName)
                    .cvId(cvId)
                    .createdAt(app.getCreatedAt())
                    .updatedAt(app.getUpdatedAt())
                    .build();
        });
    }

    @Transactional
    public AdminApplicationResponse updateApplicationStatus(UUID id, ApplicationStatus status) {
        Application app = applicationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Application not found: " + id));
        app.setStatus(status);
        Application saved = applicationRepository.save(app);

        return AdminApplicationResponse.builder()
                .id(saved.getId())
                .status(saved.getStatus())
                .isLocked(saved.getIsLocked())
                .createdAt(saved.getCreatedAt())
                .updatedAt(saved.getUpdatedAt())
                .build();
    }

    @Transactional
    public void deleteApplication(UUID id) {
        Application app = applicationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Application not found: " + id));
        applicationMatchRepository.findByApplicationId(id).ifPresent(applicationMatchRepository::delete);
        applicationRepository.delete(app);
    }

    @Transactional(readOnly = true)
    public Page<AdminCompanyResponse> listCompanies(Pageable pageable) {
        Page<Company> companiesPage = companyRepository.findAll(pageable);
        return companiesPage.map(c -> {
            long totalJobs = 0;
            try {
                totalJobs = jobRepository.findByCompanyIdOrderByCreatedAtDesc(c.getId()).size();
            } catch (Exception ignored) {
            }

            return AdminCompanyResponse.builder()
                    .id(c.getId())
                    .name(c.getName())
                    .website(c.getWebsite())
                    .description(c.getDescription())
                    .totalJobs(totalJobs)
                    .activeJobs(totalJobs)
                    .createdAt(c.getCreatedAt())
                    .updatedAt(c.getUpdatedAt())
                    .build();
        });
    }

    @Transactional
    public AdminCompanyResponse createCompany(CompanyRequest request) {
        Company company = Company.builder()
                .name(request.getName().trim())
                .website(request.getWebsite())
                .description(request.getDescription())
                .build();
        Company saved = companyRepository.save(company);
        return AdminCompanyResponse.builder()
                .id(saved.getId())
                .name(saved.getName())
                .website(saved.getWebsite())
                .description(saved.getDescription())
                .totalJobs(0)
                .activeJobs(0)
                .createdAt(saved.getCreatedAt())
                .updatedAt(saved.getUpdatedAt())
                .build();
    }

    @Transactional
    public AdminCompanyResponse updateCompany(UUID id, CompanyRequest request) {
        Company company = companyRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Company not found: " + id));
        company.setName(request.getName().trim());
        company.setWebsite(request.getWebsite());
        company.setDescription(request.getDescription());
        Company saved = companyRepository.save(company);
        long totalJobs = jobRepository.findByCompanyIdOrderByCreatedAtDesc(saved.getId()).size();
        return AdminCompanyResponse.builder()
                .id(saved.getId())
                .name(saved.getName())
                .website(saved.getWebsite())
                .description(saved.getDescription())
                .totalJobs(totalJobs)
                .activeJobs(totalJobs)
                .createdAt(saved.getCreatedAt())
                .updatedAt(saved.getUpdatedAt())
                .build();
    }

    @Transactional
    public void deleteCompany(UUID id) {
        Company company = companyRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Company not found: " + id));
        companyRepository.delete(company);
    }

    @Transactional(readOnly = true)
    public List<AdminSkillMarketResponse> getSkillMarketAnalytics() {
        List<JobRequirement> reqs = jobRequirementRepository.findAll();
        Map<String, Long> demandMap = reqs.stream()
                .filter(r -> r.getName() != null && !r.getName().trim().isEmpty())
                .collect(Collectors.groupingBy(r -> r.getName().trim(), Collectors.counting()));

        List<CandidateSkill> candSkills = candidateSkillRepository.findAll();
        Map<String, Long> supplyMap = candSkills.stream()
                .filter(s -> s.getName() != null && !s.getName().trim().isEmpty())
                .collect(Collectors.groupingBy(s -> s.getName().trim(), Collectors.counting()));

        Set<String> allSkillNames = new HashSet<>();
        allSkillNames.addAll(demandMap.keySet());
        allSkillNames.addAll(supplyMap.keySet());

        return allSkillNames.stream()
                .map(name -> AdminSkillMarketResponse.builder()
                        .skillName(name)
                        .category("TECHNICAL")
                        .demandJobCount(demandMap.getOrDefault(name, 0L))
                        .supplyCandidateCount(supplyMap.getOrDefault(name, 0L))
                        .build())
                .sorted((a, b) -> Long.compare(b.getDemandJobCount(), a.getDemandJobCount()))
                .limit(20)
                .toList();
    }

    private AdminUserResponse mapUserToResponse(User user) {
        String detail = "";
        try {
            if (user.getRole() == UserRole.CANDIDATE) {
                Optional<CandidateProfile> cp = candidateProfileRepository.findByUserId(user.getId());
                detail = cp.map(CandidateProfile::getHeadline).orElse("Ứng viên");
            } else if (user.getRole() == UserRole.RECRUITER) {
                Optional<RecruiterProfile> rp = recruiterProfileRepository.findByUserId(user.getId());
                detail = rp.map(r -> r.getCompany() != null ? r.getCompany().getName() : "Công ty tuyển dụng")
                        .orElse("Nhà tuyển dụng");
            } else {
                detail = "Quản trị viên hệ thống";
            }
        } catch (Exception ignored) {
        }

        return AdminUserResponse.builder()
                .id(user.getId())
                .email(user.getEmail())
                .fullName(user.getFullName())
                .role(user.getRole())
                .isActive(user.isActive())
                .createdAt(user.getCreatedAt())
                .updatedAt(user.getUpdatedAt())
                .detail(detail)
                .build();
    }

    private AdminJobResponse mapJobToResponse(Job job) {
        long appCount = 0;
        try {
            appCount = applicationRepository.countByJobId(job.getId());
        } catch (Exception ignored) {
        }

        return AdminJobResponse.builder()
                .id(job.getId())
                .title(job.getTitle())
                .companyId(job.getCompany() != null ? job.getCompany().getId() : null)
                .companyName(job.getCompany() != null ? job.getCompany().getName() : "Chưa cập nhật")
                .createdByName(job.getCreatedBy() != null ? job.getCreatedBy().getFullName() : "")
                .createdByEmail(job.getCreatedBy() != null ? job.getCreatedBy().getEmail() : "")
                .location(job.getLocation())
                .jobType(job.getJobType() != null ? job.getJobType().name() : "FULL_TIME")
                .jobLevel(job.getJobLevel() != null ? job.getJobLevel().name() : "MIDDLE")
                .salaryMin(job.getSalaryMin())
                .salaryMax(job.getSalaryMax())
                .salaryCurrency(job.getSalaryCurrency())
                .status(job.getJobStatus())
                .isActive(Boolean.TRUE.equals(job.getIsActive()))
                .applicantCount(appCount)
                .createdAt(job.getCreatedAt())
                .updatedAt(job.getUpdatedAt())
                .build();
    }
}
