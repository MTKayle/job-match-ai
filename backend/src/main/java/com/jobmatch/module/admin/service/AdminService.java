package com.jobmatch.module.admin.service;

import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.admin.dto.*;
import com.jobmatch.module.application.entity.Application;
import com.jobmatch.module.application.entity.ApplicationMatch;
import com.jobmatch.module.application.repository.ApplicationMatchRepository;
import com.jobmatch.module.application.repository.ApplicationRepository;
import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.auth.entity.UserRole;
import com.jobmatch.module.auth.repository.UserRepository;
import com.jobmatch.module.candidate.entity.CandidateProfile;
import com.jobmatch.module.candidate.repository.CandidateProfileRepository;
import com.jobmatch.module.recruitment.entity.Company;
import com.jobmatch.module.recruitment.entity.Job;
import com.jobmatch.module.recruitment.entity.JobStatus;
import com.jobmatch.module.recruitment.entity.RecruiterProfile;
import com.jobmatch.module.recruitment.repository.CompanyRepository;
import com.jobmatch.module.recruitment.repository.JobRepository;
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

        // Calculate Average Match Score from DB or estimate
        BigDecimal avgMatch = BigDecimal.valueOf(82.5);
        try {
            List<ApplicationMatch> matches = applicationMatchRepository.findAll(PageRequest.of(0, 100)).getContent();
            if (!matches.isEmpty()) {
                double avg = matches.stream()
                        .map(m -> m.getOverallScore() != null ? m.getOverallScore().doubleValue() : 0.8)
                        .mapToDouble(Double::doubleValue)
                        .average()
                        .orElse(0.825);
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
                    PageRequest.of(0, 5, Sort.by(Sort.Direction.DESC, "createdAt"))
            );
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
            usersPage = userRepository.findByFullNameContainingIgnoreCaseOrEmailContainingIgnoreCase(search.trim(), search.trim(), pageable);
        } else {
            usersPage = userRepository.findAll(pageable);
        }

        return usersPage.map(this::mapUserToResponse);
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

    @Transactional(readOnly = true)
    public Page<AdminCompanyResponse> listCompanies(Pageable pageable) {
        Page<Company> companiesPage = companyRepository.findAll(pageable);
        return companiesPage.map(c -> {
            long totalJobs = 0;
            try {
                totalJobs = jobRepository.findByCompanyIdOrderByCreatedAtDesc(c.getId()).size();
            } catch (Exception ignored) {}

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

    private AdminUserResponse mapUserToResponse(User user) {
        String detail = "";
        try {
            if (user.getRole() == UserRole.CANDIDATE) {
                Optional<CandidateProfile> cp = candidateProfileRepository.findByUserId(user.getId());
                detail = cp.map(CandidateProfile::getHeadline).orElse("Ứng viên");
            } else if (user.getRole() == UserRole.RECRUITER) {
                Optional<RecruiterProfile> rp = recruiterProfileRepository.findByUserId(user.getId());
                detail = rp.map(r -> r.getCompany() != null ? r.getCompany().getName() : "Công ty tuyển dụng").orElse("Nhà tuyển dụng");
            } else {
                detail = "Quản trị viên hệ thống";
            }
        } catch (Exception ignored) {}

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
        } catch (Exception ignored) {}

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
