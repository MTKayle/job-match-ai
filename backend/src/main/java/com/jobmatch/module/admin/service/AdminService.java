package com.jobmatch.module.admin.service;

import com.jobmatch.core.event.EventPublisher;
import com.jobmatch.core.event.JobPublishedEvent;
import com.jobmatch.core.exception.BadRequestException;
import com.jobmatch.core.exception.ConflictException;
import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.admin.dto.*;
import com.jobmatch.module.application.entity.Application;
import com.jobmatch.module.application.entity.ApplicationMatch;
import com.jobmatch.module.application.entity.ApplicationStatus;
import com.jobmatch.module.application.repository.ApplicationMatchRepository;
import com.jobmatch.module.application.repository.ApplicationRepository;
import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.auth.entity.UserOAuthAccount;
import com.jobmatch.module.auth.entity.UserRole;
import com.jobmatch.module.auth.repository.RefreshTokenRepository;
import com.jobmatch.module.auth.repository.UserOAuthAccountRepository;
import com.jobmatch.module.auth.repository.UserRepository;
import com.jobmatch.module.billing.entity.UserQuotaBalance;
import com.jobmatch.module.billing.entity.UserSubscription;
import com.jobmatch.module.billing.repository.UserQuotaBalanceRepository;
import com.jobmatch.module.billing.repository.UserSubscriptionRepository;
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
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URI;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class AdminService {

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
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
    private final UserSubscriptionRepository userSubscriptionRepository;
    private final UserQuotaBalanceRepository userQuotaBalanceRepository;
    private final UserOAuthAccountRepository userOAuthAccountRepository;
    private final EventPublisher eventPublisher;

    @Autowired(required = false)
    private DataSource dataSource;

    @Value("${server.port:8180}")
    private int serverPort = 8180;

    @Value("${spring.datasource.url:jdbc:postgresql://localhost:5433/jobmatch}")
    private String datasourceUrl = "jdbc:postgresql://localhost:5433/jobmatch";

    @Value("${spring.data.redis.host:${REDIS_HOST:localhost}}")
    private String redisHost = "localhost";

    @Value("${spring.data.redis.port:${REDIS_PORT:6379}}")
    private int redisPort = 6379;

    @Value("${spring.kafka.bootstrap-servers:localhost:9092}")
    private String kafkaBootstrapServers = "localhost:9092";

    @Value("${app.ai-service.base-url:http://localhost:8201}")
    private String aiServiceBaseUrl = "http://localhost:8201";

    @Value("${app.interview-service.base-url:http://localhost:8202}")
    private String interviewServiceBaseUrl = "http://localhost:8202";

    private record TimestampedActivity(Instant sortAt, AdminStatsResponse.AdminRecentActivityDto dto) {}

    @Transactional(readOnly = true)
    public AdminStatsResponse getDashboardStats() {
        long totalUsers = userRepository.count();
        long activeUsers = userRepository.countByIsActiveTrue();
        long lockedUsers = Math.max(0L, totalUsers - activeUsers);
        long totalCandidates = userRepository.countByRole(UserRole.CANDIDATE);
        long totalRecruiters = userRepository.countByRole(UserRole.RECRUITER);
        long totalAdmins = userRepository.countByRole(UserRole.ADMIN);

        long totalJobs = jobRepository.count();
        long publishedJobs = jobRepository.countByJobStatus(JobStatus.PUBLISHED);
        long activeJobs = jobRepository.countByJobStatusAndIsActiveTrue(JobStatus.PUBLISHED);
        long draftJobs = jobRepository.countByJobStatus(JobStatus.DRAFT);
        long closedJobs = jobRepository.countByJobStatus(JobStatus.CLOSED);
        long archivedJobs = jobRepository.countByJobStatus(JobStatus.ARCHIVED);

        long totalApplications = applicationRepository.count();
        long totalCompanies = companyRepository.count();
        long totalCvs = cvRepository.count();
        long aiCompletedCvs = 0L;
        try {
            aiCompletedCvs = cvRepository.countByAiProcessingStatus("COMPLETED");
        } catch (Exception ignored) {
        }

        Map<String, Long> applicationStatusBreakdown = new LinkedHashMap<>();
        for (ApplicationStatus st : ApplicationStatus.values()) {
            try {
                applicationStatusBreakdown.put(st.name(), applicationRepository.countByStatus(st));
            } catch (Exception ignored) {
                applicationStatusBreakdown.put(st.name(), 0L);
            }
        }

        // Calculate real Average Match Score across all ApplicationMatch rows via SQL AVG()
        BigDecimal avgMatch = BigDecimal.valueOf(0.0);
        try {
            Double avg = applicationMatchRepository.findAverageOverallScore();
            if (avg != null && !avg.isNaN()) {
                double scaled = avg <= 1.0 ? avg * 100.0 : avg;
                avgMatch = BigDecimal.valueOf(scaled).setScale(1, RoundingMode.HALF_UP);
            }
        } catch (Exception e) {
            log.debug("Using fallback avg match score: {}", e.getMessage());
        }

        // Multi-source recent activities (Users, Jobs, Applications)
        List<TimestampedActivity> timeline = new ArrayList<>();
        try {
            Page<User> recentUsers = userRepository.findAll(
                    PageRequest.of(0, 4, Sort.by(Sort.Direction.DESC, "createdAt")));
            for (User u : recentUsers.getContent()) {
                Instant ts = u.getCreatedAt() != null ? u.getCreatedAt() : Instant.EPOCH;
                timeline.add(new TimestampedActivity(
                        ts,
                        AdminStatsResponse.AdminRecentActivityDto.builder()
                                .id("user-" + u.getId())
                                .type("USER")
                                .title("Người dùng mới: " + u.getFullName())
                                .description(u.getEmail() + " • Vai trò: " + u.getRole())
                                .timestamp(u.getCreatedAt() != null ? u.getCreatedAt().toString() : "")
                                .build()
                ));
            }
        } catch (Exception e) {
            log.debug("Failed fetching recent users: {}", e.getMessage());
        }

        try {
            Page<Job> recentJobs = jobRepository.findAll(
                    PageRequest.of(0, 4, Sort.by(Sort.Direction.DESC, "createdAt")));
            for (Job j : recentJobs.getContent()) {
                Instant ts = j.getCreatedAt() != null ? j.getCreatedAt() : Instant.EPOCH;
                String companyName = j.getCompany() != null ? j.getCompany().getName() : "Doanh nghiệp";
                timeline.add(new TimestampedActivity(
                        ts,
                        AdminStatsResponse.AdminRecentActivityDto.builder()
                                .id("job-" + j.getId())
                                .type("JOB")
                                .title("Tin tuyển dụng: " + j.getTitle())
                                .description(companyName + " • Trạng thái: " + j.getJobStatus())
                                .timestamp(j.getCreatedAt() != null ? j.getCreatedAt().toString() : "")
                                .build()
                ));
            }
        } catch (Exception e) {
            log.debug("Failed fetching recent jobs: {}", e.getMessage());
        }

        try {
            Page<Application> recentApps = applicationRepository.findAll(
                    PageRequest.of(0, 4, Sort.by(Sort.Direction.DESC, "createdAt")));
            for (Application app : recentApps.getContent()) {
                Instant ts = app.getCreatedAt() != null ? app.getCreatedAt().toInstant() : Instant.EPOCH;
                String candName = (app.getCandidate() != null && app.getCandidate().getUser() != null)
                        ? app.getCandidate().getUser().getFullName()
                        : "Ứng viên";
                timeline.add(new TimestampedActivity(
                        ts,
                        AdminStatsResponse.AdminRecentActivityDto.builder()
                                .id("app-" + app.getId())
                                .type("APPLICATION")
                                .title("Ứng tuyển mới: " + (app.getJob() != null ? app.getJob().getTitle() : "Vị trí"))
                                .description(candName + " • Trạng thái: " + app.getStatus())
                                .timestamp(app.getCreatedAt() != null ? app.getCreatedAt().toInstant().toString() : "")
                                .build()
                ));
            }
        } catch (Exception e) {
            log.debug("Failed fetching recent activities: {}", e.getMessage());
        }

        List<AdminStatsResponse.AdminRecentActivityDto> recentActivities = timeline.stream()
                .sorted(Comparator.comparing(TimestampedActivity::sortAt).reversed())
                .limit(8)
                .map(TimestampedActivity::dto)
                .toList();

        return AdminStatsResponse.builder()
                .totalUsers(totalUsers)
                .totalCandidates(totalCandidates)
                .totalRecruiters(totalRecruiters)
                .totalAdmins(totalAdmins)
                .activeUsers(activeUsers)
                .lockedUsers(lockedUsers)
                .totalJobs(totalJobs)
                .activeJobs(activeJobs)
                .publishedJobs(publishedJobs)
                .draftJobs(draftJobs)
                .closedJobs(closedJobs)
                .archivedJobs(archivedJobs)
                .totalApplications(totalApplications)
                .totalCompanies(totalCompanies)
                .totalCvs(totalCvs)
                .aiCompletedCvs(aiCompletedCvs)
                .averageMatchScore(avgMatch)
                .applicationStatusBreakdown(applicationStatusBreakdown)
                .recentActivities(recentActivities)
                .build();
    }

    @Transactional(readOnly = true)
    public Page<AdminUserResponse> listUsers(UserRole role, Boolean active, String search, Pageable pageable) {
        String normalizedSearch = (search != null && !search.trim().isEmpty()) ? search.trim() : null;
        Page<User> usersPage;

        if (role != null && active != null) {
            usersPage = userRepository.findAdminUsersByRoleAndActive(role, active, normalizedSearch, pageable);
        } else if (role != null) {
            usersPage = userRepository.findAdminUsersByRole(role, normalizedSearch, pageable);
        } else if (active != null) {
            usersPage = userRepository.findAdminUsersAllRolesByActive(active, normalizedSearch, pageable);
        } else {
            usersPage = userRepository.findAdminUsersAllRoles(normalizedSearch, pageable);
        }

        Map<UUID, UserSubscription> subscriptionMap = loadActiveSubscriptionsMap(usersPage.getContent());
        Map<UUID, String> avatarMap = loadAvatarUrlMap(usersPage.getContent());
        return usersPage.map(u -> mapUserToResponse(u, subscriptionMap.get(u.getId()), avatarMap.get(u.getId())));
    }

    @Transactional(readOnly = true)
    public AdminUserProfileResponse getUserProfile(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + userId));

        AdminUserProfileResponse.AdminUserProfileResponseBuilder builder = AdminUserProfileResponse.builder()
                .userId(user.getId())
                .email(user.getEmail())
                .fullName(user.getFullName())
                .avatarUrl(resolveAvatarUrl(user.getId()))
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
                            map.put("endedOn", e.getEndedOn() != null ? e.getEndedOn().toString() : "");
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
                            map.put("status", cv.getStatus() != null ? cv.getStatus().name() : "");
                            map.put("aiProcessingStatus", cv.getAiProcessingStatus() != null ? cv.getAiProcessingStatus() : "");
                            map.put("createdAt", cv.getCreatedAt() != null ? cv.getCreatedAt().toString() : "");
                            return map;
                        }).toList();
                builder.cvs(cvList);
            });
        } else if (user.getRole() == UserRole.RECRUITER) {
            recruiterProfileRepository.findByUserId(user.getId()).ifPresent(rp -> {
                builder.recruiterProfileId(rp.getId())
                        .recruiterTitle(rp.getTitle());
                if (rp.getCompany() != null) {
                    Company c = rp.getCompany();
                    builder.companyId(c.getId())
                            .companyName(c.getName())
                            .companyWebsite(c.getWebsite())
                            .companyDescription(c.getDescription());
                    long totalJobs = jobRepository.countByCompanyId(c.getId());
                    builder.totalJobsPosted(totalJobs);
                }
            });
        }

        // Enrich subscription & quota info
        try {
            userSubscriptionRepository.findActiveByUserId(userId).ifPresent(sub -> {
                builder.planId(sub.getPlanId())
                        .planExpiresAt(sub.getExpiresAt());
                if (sub.getPlan() != null) {
                    builder.planName(sub.getPlan().getName())
                            .planTier(sub.getPlan().getPlanTier());
                }
            });
        } catch (Exception e) {
            log.debug("Failed loading subscription for user {}: {}", userId, e.getMessage());
        }

        try {
            List<UserQuotaBalance> balances = userQuotaBalanceRepository.findByUserId(userId);
            if (balances != null && !balances.isEmpty()) {
                List<Map<String, Object>> quotaList = balances.stream().map(q -> {
                    Map<String, Object> map = new HashMap<>();
                    map.put("featureKey", q.getFeatureKey());
                    map.put("periodRemaining", q.getPeriodRemaining());
                    map.put("addonRemaining", q.getAddonRemaining());
                    map.put("periodType", q.getPeriodType());
                    map.put("periodResetAt", q.getPeriodResetAt() != null ? q.getPeriodResetAt().toString() : "");
                    return map;
                }).toList();
                builder.quotas(quotaList);
            }
        } catch (Exception e) {
            log.debug("Failed loading quotas for user {}: {}", userId, e.getMessage());
        }

        return builder.build();
    }

    @Transactional
    public AdminUserResponse toggleUserStatus(UUID actorAdminId, UUID userId, boolean active) {
        if (!active && actorAdminId != null && actorAdminId.equals(userId)) {
            throw new BadRequestException("Cannot lock your own administrator account", "SELF_LOCK_NOT_ALLOWED");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + userId));

        if (!active && user.getRole() == UserRole.ADMIN && user.isActive()) {
            long activeAdmins = userRepository.countByRoleAndIsActiveTrue(UserRole.ADMIN);
            if (activeAdmins <= 1) {
                throw new ConflictException("Cannot lock the last active administrator account", "LAST_ADMIN_PROTECTED");
            }
        }

        user.setActive(active);
        User saved = userRepository.save(user);

        if (!active) {
            refreshTokenRepository.revokeAllByUserId(userId, Instant.now());
            log.info("Locked user {} and revoked active refresh tokens (by admin {})", userId, actorAdminId);
        }

        UserSubscription sub = null;
        try {
            sub = userSubscriptionRepository.findActiveByUserId(saved.getId()).orElse(null);
        } catch (Exception ignored) {
        }
        return mapUserToResponse(saved, sub, resolveAvatarUrl(saved.getId()));
    }

    @Transactional
    public AdminUserResponse updateUserRole(UUID actorAdminId, UUID userId, UserRole role) {
        if (actorAdminId != null && actorAdminId.equals(userId) && role != UserRole.ADMIN) {
            throw new BadRequestException("Cannot demote your own administrator account", "SELF_DEMOTE_NOT_ALLOWED");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + userId));

        if (user.getRole() == UserRole.ADMIN && role != UserRole.ADMIN && user.isActive()) {
            long activeAdmins = userRepository.countByRoleAndIsActiveTrue(UserRole.ADMIN);
            if (activeAdmins <= 1) {
                throw new ConflictException("Cannot demote the last active administrator account", "LAST_ADMIN_PROTECTED");
            }
        }

        user.setRole(role);
        User saved = userRepository.save(user);
        UserSubscription sub = null;
        try {
            sub = userSubscriptionRepository.findActiveByUserId(saved.getId()).orElse(null);
        } catch (Exception ignored) {
        }
        return mapUserToResponse(saved, sub, resolveAvatarUrl(saved.getId()));
    }

    @Transactional(readOnly = true)
    public Page<AdminJobResponse> listJobs(JobStatus status, UUID companyId, String search, Pageable pageable) {
        String normalizedSearch = (search != null && !search.trim().isEmpty()) ? search.trim() : null;
        Page<Job> jobsPage = (status != null)
                ? jobRepository.findAdminJobsByStatus(status, companyId, normalizedSearch, pageable)
                : jobRepository.findAdminJobsAllStatuses(companyId, normalizedSearch, pageable);

        return jobsPage.map(this::mapJobToResponse);
    }

    @Transactional(readOnly = true)
    public AdminJobDetailResponse getJobDetail(UUID jobId) {
        Job job = jobRepository.findById(jobId)
                .orElseThrow(() -> new ResourceNotFoundException("Job not found: " + jobId));

        long appCount = 0;
        try {
            appCount = applicationRepository.countByJobId(job.getId());
        } catch (Exception ignored) {
        }

        List<AdminJobDetailResponse.JobRequirementItem> requirements = jobRequirementRepository
                .findByJobIdOrderByCategoryAscNameAsc(job.getId())
                .stream()
                .map(r -> AdminJobDetailResponse.JobRequirementItem.builder()
                        .name(r.getName())
                        .category(r.getCategory())
                        .isRequired(Boolean.TRUE.equals(r.getIsRequired()))
                        .minimumYears(r.getMinimumYears())
                        .build())
                .toList();

        return AdminJobDetailResponse.builder()
                .id(job.getId())
                .title(job.getTitle())
                .description(job.getDescription())
                .companyId(job.getCompany() != null ? job.getCompany().getId() : null)
                .companyName(job.getCompany() != null ? job.getCompany().getName() : "Chưa cập nhật")
                .companyWebsite(job.getCompany() != null ? job.getCompany().getWebsite() : null)
                .createdByName(job.getCreatedBy() != null ? job.getCreatedBy().getFullName() : "")
                .createdByEmail(job.getCreatedBy() != null ? job.getCreatedBy().getEmail() : "")
                .location(job.getLocation())
                .jobType(job.getJobType() != null ? job.getJobType().name() : "FULL_TIME")
                .jobLevel(job.getJobLevel() != null ? job.getJobLevel().name() : "MIDDLE")
                .experienceMin(job.getExperienceMin())
                .experienceMax(job.getExperienceMax())
                .salaryMin(job.getSalaryMin())
                .salaryMax(job.getSalaryMax())
                .salaryCurrency(job.getSalaryCurrency())
                .status(job.getJobStatus())
                .isActive(Boolean.TRUE.equals(job.getIsActive()))
                .aiProcessingStatus(job.getAiProcessingStatus())
                .closesOn(job.getClosesOn())
                .applicantCount(appCount)
                .requirements(requirements)
                .createdAt(job.getCreatedAt())
                .updatedAt(job.getUpdatedAt())
                .build();
    }

    @Transactional
    public AdminJobResponse updateJobStatus(UUID jobId, JobStatus status) {
        Job job = jobRepository.findById(jobId)
                .orElseThrow(() -> new ResourceNotFoundException("Job not found: " + jobId));

        JobStatus previousStatus = job.getJobStatus();
        job.setJobStatus(status);
        job.setIsActive(status == JobStatus.PUBLISHED);

        boolean transitioningToPublished = status == JobStatus.PUBLISHED && previousStatus != JobStatus.PUBLISHED;
        if (transitioningToPublished) {
            job.setAiProcessingStatus("PENDING");
        }

        Job saved = jobRepository.save(job);

        if (transitioningToPublished) {
            try {
                List<String> requiredSkillNames = jobRequirementRepository
                        .findByJobIdOrderByCategoryAscNameAsc(saved.getId())
                        .stream()
                        .map(JobRequirement::getName)
                        .toList();

                JobPublishedEvent event = JobPublishedEvent.builder()
                        .jobId(saved.getId())
                        .companyId(saved.getCompany() != null ? saved.getCompany().getId() : null)
                        .title(saved.getTitle())
                        .description(saved.getDescription())
                        .requiredSkills(requiredSkillNames)
                        .minExperienceYears(saved.getExperienceMin())
                        .location(saved.getLocation())
                        .build();
                eventPublisher.publishJobPublished(event);
            } catch (Exception ex) {
                log.warn("Failed to publish JobPublishedEvent from admin moderation for job {}: {}", saved.getId(), ex.getMessage());
            }
        }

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
    public Page<AdminCompanyResponse> listCompanies(String search, Pageable pageable) {
        String normalizedSearch = (search != null && !search.trim().isEmpty()) ? search.trim() : null;
        Page<Company> companiesPage = normalizedSearch != null
                ? companyRepository.findByNameContainingIgnoreCase(normalizedSearch, pageable)
                : companyRepository.findAll(pageable);

        return companiesPage.map(c -> mapCompanyToResponse(c, false));
    }

    @Transactional
    public AdminCompanyResponse createCompany(CompanyRequest request) {
        String trimmedName = request.getName().trim();
        if (companyRepository.existsByNameIgnoreCase(trimmedName)) {
            throw new ConflictException(
                    "Company with name '" + trimmedName + "' already exists",
                    "COMPANY_NAME_TAKEN"
            );
        }

        Company company = Company.builder()
                .name(trimmedName)
                .website(normalizeOptional(request.getWebsite()))
                .description(normalizeOptional(request.getDescription()))
                .build();
        Company saved = companyRepository.save(company);
        return AdminCompanyResponse.builder()
                .id(saved.getId())
                .name(saved.getName())
                .website(saved.getWebsite())
                .description(saved.getDescription())
                .totalJobs(0)
                .activeJobs(0)
                .recruiterCount(0)
                .createdAt(saved.getCreatedAt())
                .updatedAt(saved.getUpdatedAt())
                .build();
    }

    @Transactional
    public AdminCompanyResponse updateCompany(UUID id, CompanyRequest request) {
        Company company = companyRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Company not found: " + id));
        String trimmedName = request.getName().trim();
        if (companyRepository.existsByNameIgnoreCaseAndIdNot(trimmedName, id)) {
            throw new ConflictException(
                    "Company with name '" + trimmedName + "' already exists",
                    "COMPANY_NAME_TAKEN"
            );
        }

        company.setName(trimmedName);
        company.setWebsite(normalizeOptional(request.getWebsite()));
        company.setDescription(normalizeOptional(request.getDescription()));
        Company saved = companyRepository.save(company);
        return mapCompanyToResponse(saved, false);
    }

    @Transactional
    public void deleteCompany(UUID id) {
        Company company = companyRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Company not found: " + id));

        long linkedRecruiters = recruiterProfileRepository.countByCompanyId(id);
        long linkedJobs = jobRepository.countByCompanyId(id);
        if (linkedRecruiters > 0 || linkedJobs > 0) {
            throw new ConflictException(
                    "Cannot delete company with " + linkedRecruiters + " linked recruiter(s) and " + linkedJobs + " job(s)",
                    "COMPANY_IN_USE"
            );
        }

        companyRepository.delete(company);
    }

    @Transactional(readOnly = true)
    public List<AdminSkillMarketResponse> getSkillMarketAnalytics() {
        List<JobRequirement> reqs = jobRequirementRepository.findAll();
        Map<String, Long> demandMap = new HashMap<>();
        Map<String, String> categoryMap = new HashMap<>();
        for (JobRequirement r : reqs) {
            if (r.getName() != null && !r.getName().trim().isEmpty()) {
                String name = r.getName().trim();
                demandMap.merge(name, 1L, Long::sum);
                if (r.getCategory() != null && !r.getCategory().isBlank()) {
                    categoryMap.putIfAbsent(name, r.getCategory().trim().toUpperCase());
                }
            }
        }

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
                        .category(categoryMap.getOrDefault(name, "GENERAL"))
                        .demandJobCount(demandMap.getOrDefault(name, 0L))
                        .supplyCandidateCount(supplyMap.getOrDefault(name, 0L))
                        .build())
                .sorted((a, b) -> Long.compare(b.getDemandJobCount(), a.getDemandJobCount()))
                .limit(20)
                .toList();
    }

    /**
     * Live health probe for all 6 infrastructure components (Backend, PostgreSQL, Redis, Kafka, AI Service, Interview Service).
     */
    public AdminSystemHealthResponse getSystemHealth() {
        List<AdminSystemHealthResponse.ServiceHealthItem> items = new ArrayList<>();

        // 1. Backend itself
        items.add(AdminSystemHealthResponse.ServiceHealthItem.builder()
                .key("backend")
                .name("Spring Boot Backend Core")
                .port(serverPort)
                .status("UP")
                .latencyMs(0L)
                .detail("Core REST API responding")
                .build());

        // 2. PostgreSQL DB probe
        items.add(probePostgres());

        // 3. Redis TCP probe
        items.add(probeRedis());

        // 4. Apache Kafka TCP probe
        items.add(probeKafka());

        // 5. AI Service HTTP /health probe
        items.add(probeHttpService("ai-service", "FastAPI AI Matching Service", aiServiceBaseUrl, 8201));

        // 6. Interview Service HTTP /health probe
        items.add(probeHttpService("interview-service", "FastAPI Live Interview Service", interviewServiceBaseUrl, 8202));

        return AdminSystemHealthResponse.builder()
                .checkedAt(Instant.now().toString())
                .services(items)
                .build();
    }

    private AdminSystemHealthResponse.ServiceHealthItem probeRedis() {
        long start = System.currentTimeMillis();
        String host = (redisHost != null && !redisHost.isBlank()) ? redisHost.trim() : "localhost";
        int port = redisPort > 0 ? redisPort : 6379;
        try (Socket socket = new Socket()) {
            socket.connect(new InetSocketAddress(host, port), 1500);
            long elapsed = System.currentTimeMillis() - start;
            return AdminSystemHealthResponse.ServiceHealthItem.builder()
                    .key("redis")
                    .name("Redis Cache & Telemetry")
                    .port(port)
                    .status("UP")
                    .latencyMs(elapsed)
                    .detail("Redis reachable at " + host + ":" + port)
                    .build();
        } catch (Exception ex) {
            long elapsed = System.currentTimeMillis() - start;
            return AdminSystemHealthResponse.ServiceHealthItem.builder()
                    .key("redis")
                    .name("Redis Cache & Telemetry")
                    .port(port)
                    .status("DOWN")
                    .latencyMs(elapsed)
                    .detail("Unreachable at " + host + ":" + port)
                    .build();
        }
    }

    private AdminSystemHealthResponse.ServiceHealthItem probePostgres() {
        long start = System.currentTimeMillis();
        int port = extractPortFromJdbcUrl(datasourceUrl, 5433);
        if (dataSource == null) {
            return AdminSystemHealthResponse.ServiceHealthItem.builder()
                    .key("postgres")
                    .name("PostgreSQL + pgvector")
                    .port(port)
                    .status("DOWN")
                    .latencyMs(0L)
                    .detail("DataSource not configured")
                    .build();
        }
        try (Connection conn = dataSource.getConnection();
             PreparedStatement ps = conn.prepareStatement("SELECT 1")) {
            ps.setQueryTimeout(2);
            ps.executeQuery();
            long elapsed = System.currentTimeMillis() - start;
            return AdminSystemHealthResponse.ServiceHealthItem.builder()
                    .key("postgres")
                    .name("PostgreSQL + pgvector")
                    .port(port)
                    .status("UP")
                    .latencyMs(elapsed)
                    .detail("SELECT 1 OK")
                    .build();
        } catch (Exception ex) {
            long elapsed = System.currentTimeMillis() - start;
            return AdminSystemHealthResponse.ServiceHealthItem.builder()
                    .key("postgres")
                    .name("PostgreSQL + pgvector")
                    .port(port)
                    .status("DOWN")
                    .latencyMs(elapsed)
                    .detail("DB probe failed: " + ex.getMessage())
                    .build();
        }
    }

    private AdminSystemHealthResponse.ServiceHealthItem probeKafka() {
        long start = System.currentTimeMillis();
        String firstBroker = kafkaBootstrapServers != null && !kafkaBootstrapServers.isBlank()
                ? kafkaBootstrapServers.split(",")[0].trim()
                : "localhost:9092";
        String host = "localhost";
        int port = 9092;
        int colonIdx = firstBroker.lastIndexOf(':');
        if (colonIdx > 0) {
            host = firstBroker.substring(0, colonIdx);
            try {
                port = Integer.parseInt(firstBroker.substring(colonIdx + 1));
            } catch (NumberFormatException ignored) {
                port = 9092;
            }
        }
        try (Socket socket = new Socket()) {
            socket.connect(new InetSocketAddress(host, port), 1500);
            long elapsed = System.currentTimeMillis() - start;
            return AdminSystemHealthResponse.ServiceHealthItem.builder()
                    .key("kafka")
                    .name("Apache Kafka Broker")
                    .port(port)
                    .status("UP")
                    .latencyMs(elapsed)
                    .detail("Broker reachable at " + host + ":" + port)
                    .build();
        } catch (Exception ex) {
            long elapsed = System.currentTimeMillis() - start;
            return AdminSystemHealthResponse.ServiceHealthItem.builder()
                    .key("kafka")
                    .name("Apache Kafka Broker")
                    .port(port)
                    .status("DOWN")
                    .latencyMs(elapsed)
                    .detail("Unreachable at " + host + ":" + port)
                    .build();
        }
    }

    private AdminSystemHealthResponse.ServiceHealthItem probeHttpService(
            String key, String name, String baseUrl, int defaultPort
    ) {
        long start = System.currentTimeMillis();
        int port = defaultPort;
        try {
            URI uri = URI.create(baseUrl);
            if (uri.getPort() > 0) {
                port = uri.getPort();
            }
        } catch (Exception ignored) {
        }
        try {
            SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
            factory.setConnectTimeout(2000);
            factory.setReadTimeout(2500);
            RestClient client = RestClient.builder()
                    .baseUrl(baseUrl)
                    .requestFactory(factory)
                    .build();
            var response = client.get().uri("/health").retrieve().toBodilessEntity();
            long elapsed = System.currentTimeMillis() - start;
            boolean ok = response.getStatusCode().is2xxSuccessful();
            return AdminSystemHealthResponse.ServiceHealthItem.builder()
                    .key(key)
                    .name(name)
                    .port(port)
                    .status(ok ? "UP" : "DOWN")
                    .latencyMs(elapsed)
                    .detail(ok ? "HTTP " + response.getStatusCode().value() + " OK" : "HTTP " + response.getStatusCode().value())
                    .build();
        } catch (Exception ex) {
            long elapsed = System.currentTimeMillis() - start;
            return AdminSystemHealthResponse.ServiceHealthItem.builder()
                    .key(key)
                    .name(name)
                    .port(port)
                    .status("DOWN")
                    .latencyMs(elapsed)
                    .detail("Unreachable (" + baseUrl + "/health)")
                    .build();
        }
    }

    private int extractPortFromJdbcUrl(String jdbcUrl, int defaultPort) {
        if (jdbcUrl == null) return defaultPort;
        try {
            String stripped = jdbcUrl.startsWith("jdbc:") ? jdbcUrl.substring(5) : jdbcUrl;
            URI uri = URI.create(stripped);
            return uri.getPort() > 0 ? uri.getPort() : defaultPort;
        } catch (Exception ignored) {
            return defaultPort;
        }
    }

    private Map<UUID, UserSubscription> loadActiveSubscriptionsMap(List<User> users) {
        if (users == null || users.isEmpty()) {
            return Collections.emptyMap();
        }
        try {
            List<UUID> ids = users.stream().map(User::getId).filter(Objects::nonNull).toList();
            if (ids.isEmpty()) {
                return Collections.emptyMap();
            }
            List<UserSubscription> subs = userSubscriptionRepository.findActiveByUserIdIn(ids);
            Map<UUID, UserSubscription> map = new HashMap<>();
            if (subs != null) {
                for (UserSubscription s : subs) {
                    if (s.getUserId() != null && !s.isExpired()) {
                        map.putIfAbsent(s.getUserId(), s);
                    }
                }
            }
            return map;
        } catch (Exception ex) {
            log.debug("Failed batch loading active subscriptions: {}", ex.getMessage());
            return Collections.emptyMap();
        }
    }

    private Map<UUID, String> loadAvatarUrlMap(List<User> users) {
        if (users == null || users.isEmpty() || userOAuthAccountRepository == null) {
            return Collections.emptyMap();
        }
        try {
            List<UUID> ids = users.stream().map(User::getId).filter(Objects::nonNull).toList();
            if (ids.isEmpty()) {
                return Collections.emptyMap();
            }
            List<UserOAuthAccount> accounts = userOAuthAccountRepository.findByUserIdIn(ids);
            Map<UUID, String> map = new HashMap<>();
            if (accounts != null) {
                for (UserOAuthAccount acc : accounts) {
                    if (acc.getUser() != null && acc.getUser().getId() != null
                            && acc.getAvatarUrl() != null && !acc.getAvatarUrl().isBlank()) {
                        map.putIfAbsent(acc.getUser().getId(), acc.getAvatarUrl().trim());
                    }
                }
            }
            return map;
        } catch (Exception ex) {
            log.debug("Failed batch loading OAuth avatars: {}", ex.getMessage());
            return Collections.emptyMap();
        }
    }

    private String resolveAvatarUrl(UUID userId) {
        if (userId == null || userOAuthAccountRepository == null) {
            return null;
        }
        try {
            return userOAuthAccountRepository.findByUserId(userId).stream()
                    .map(UserOAuthAccount::getAvatarUrl)
                    .filter(url -> url != null && !url.isBlank())
                    .map(String::trim)
                    .findFirst()
                    .orElse(null);
        } catch (Exception ex) {
            return null;
        }
    }

    private AdminUserResponse mapUserToResponse(User user, UserSubscription subscription, String avatarUrl) {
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

        String planId = null;
        String planName = null;
        String planTier = null;
        if (subscription != null && !subscription.isExpired()) {
            planId = subscription.getPlanId();
            if (subscription.getPlan() != null) {
                planName = subscription.getPlan().getName();
                planTier = subscription.getPlan().getPlanTier();
            }
        }

        return AdminUserResponse.builder()
                .id(user.getId())
                .email(user.getEmail())
                .fullName(user.getFullName())
                .avatarUrl(avatarUrl)
                .role(user.getRole())
                .isActive(user.isActive())
                .createdAt(user.getCreatedAt())
                .updatedAt(user.getUpdatedAt())
                .detail(detail)
                .planId(planId)
                .planName(planName)
                .planTier(planTier)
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
                .experienceMin(job.getExperienceMin())
                .experienceMax(job.getExperienceMax())
                .salaryMin(job.getSalaryMin())
                .salaryMax(job.getSalaryMax())
                .salaryCurrency(job.getSalaryCurrency())
                .status(job.getJobStatus())
                .isActive(Boolean.TRUE.equals(job.getIsActive()))
                .aiProcessingStatus(job.getAiProcessingStatus())
                .closesOn(job.getClosesOn())
                .applicantCount(appCount)
                .createdAt(job.getCreatedAt())
                .updatedAt(job.getUpdatedAt())
                .build();
    }

    private AdminCompanyResponse mapCompanyToResponse(Company company, boolean zeroCounts) {
        long totalJobs = 0;
        long activeJobs = 0;
        long draftJobs = 0;
        long totalApplications = 0;
        long recruiterCount = 0;
        if (!zeroCounts) {
            try {
                totalJobs = jobRepository.countByCompanyId(company.getId());
                activeJobs = jobRepository.countByCompanyIdAndJobStatusAndIsActiveTrue(company.getId(), JobStatus.PUBLISHED);
                draftJobs = jobRepository.countByCompanyIdAndJobStatus(company.getId(), JobStatus.DRAFT);
                totalApplications = applicationRepository.countByJobCompanyId(company.getId());
                recruiterCount = recruiterProfileRepository.countByCompanyId(company.getId());
            } catch (Exception ignored) {
            }
        }
        return AdminCompanyResponse.builder()
                .id(company.getId())
                .name(company.getName())
                .website(company.getWebsite())
                .description(company.getDescription())
                .totalJobs(totalJobs)
                .activeJobs(activeJobs)
                .draftJobs(draftJobs)
                .totalApplications(totalApplications)
                .recruiterCount(recruiterCount)
                .createdAt(company.getCreatedAt())
                .updatedAt(company.getUpdatedAt())
                .build();
    }

    private String normalizeOptional(String val) {
        if (val == null) return null;
        String trimmed = val.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
