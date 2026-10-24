package com.jobmatch.module.application.service;

import com.jobmatch.core.client.AiServiceClient;
import com.jobmatch.core.client.dto.RecruiterDeepMatchResult;
import com.jobmatch.core.event.ApplicationCreatedEvent;
import com.jobmatch.core.event.ApplicationCvUpdatedEvent;
import com.jobmatch.core.event.ApplicationStatusChangedEvent;
import com.jobmatch.core.event.EventPublisher;
import com.jobmatch.core.exception.ApplicationLockedException;
import com.jobmatch.core.exception.ConflictException;
import com.jobmatch.core.exception.ForbiddenException;
import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.application.dto.ApplicationRequest;
import com.jobmatch.module.application.dto.ApplicationResponse;
import com.jobmatch.module.application.dto.ApplicationStatusHistoryResponse;
import com.jobmatch.module.application.dto.ApplicationStatusUpdateRequest;
import com.jobmatch.module.application.dto.UpdateApplicationCvRequest;
import com.jobmatch.module.application.entity.Application;
import com.jobmatch.module.application.entity.ApplicationStatus;
import com.jobmatch.module.application.entity.ApplicationStatusHistory;
import com.jobmatch.module.application.repository.ApplicationRepository;
import com.jobmatch.module.application.repository.ApplicationStatusHistoryRepository;
import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.auth.repository.UserRepository;
import com.jobmatch.module.candidate.entity.CV;
import com.jobmatch.module.candidate.entity.CandidateProfile;
import com.jobmatch.module.candidate.repository.CVRepository;
import com.jobmatch.module.candidate.repository.CandidateProfileRepository;
import com.jobmatch.module.notification.service.NotificationService;
import com.jobmatch.module.recruitment.entity.Job;
import com.jobmatch.module.recruitment.entity.JobStatus;
import com.jobmatch.module.recruitment.entity.RecruiterProfile;
import com.jobmatch.module.recruitment.repository.JobRepository;
import com.jobmatch.module.recruitment.repository.RecruiterProfileRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ApplicationService {

    private final ApplicationRepository applicationRepository;
    private final ApplicationStatusHistoryRepository historyRepository;
    private final CandidateProfileRepository candidateProfileRepository;
    private final JobRepository jobRepository;
    private final CVRepository cvRepository;
    private final UserRepository userRepository;
    private final RecruiterProfileRepository recruiterProfileRepository;
    
    private final AiServiceClient aiServiceClient;
    private final NotificationService notificationService;
    private final EventPublisher eventPublisher;

    @Transactional
    public ApplicationResponse apply(UUID userId, ApplicationRequest request) {
        CandidateProfile candidate = candidateProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Candidate profile not found"));

        Job job = jobRepository.findById(request.getJobId())
                .orElseThrow(() -> new ResourceNotFoundException("Job", "id", request.getJobId()));

        if (job.getJobStatus() != JobStatus.PUBLISHED) {
            throw new ConflictException("Job is not currently published");
        }

        if (applicationRepository.existsByCandidateIdAndJobId(candidate.getId(), job.getId())) {
            throw new ConflictException("You have already applied for this job");
        }

        CV cv = cvRepository.findById(request.getCvId())
                .orElseThrow(() -> new ResourceNotFoundException("CV", "id", request.getCvId()));

        if (!cv.getCandidate().getId().equals(candidate.getId())) {
            throw new ForbiddenException("You don't have permission to use this CV");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        Application application = Application.builder()
                .candidate(candidate)
                .job(job)
                .cv(cv)
                .status(ApplicationStatus.APPLIED)
                .build();

        application = applicationRepository.save(application);

        ApplicationStatusHistory history = ApplicationStatusHistory.builder()
                .application(application)
                .fromStatus(null)
                .toStatus(ApplicationStatus.APPLIED)
                .changedBy(user)
                .note("Candidate submitted application")
                .build();

        historyRepository.save(history);

        // J5-3: Publish ApplicationCreatedEvent — replaces CompletableFuture.runAsync
        ApplicationCreatedEvent event = ApplicationCreatedEvent.builder()
                .applicationId(application.getId())
                .candidateId(candidate.getId())
                .jobId(job.getId())
                .cvId(cv.getId())
                .status(ApplicationStatus.APPLIED.name())
                .appliedAt(application.getCreatedAt() != null ? application.getCreatedAt().toInstant() : java.time.Instant.now())
                .build();
        eventPublisher.publishApplicationCreated(event);

        return mapToResponse(application);
    }

    @Transactional
    public ApplicationResponse updateStatus(UUID userId, UUID applicationId, ApplicationStatusUpdateRequest request) {
        Application application = applicationRepository.findById(applicationId)
                .orElseThrow(() -> new ResourceNotFoundException("Application", "id", applicationId));

        RecruiterProfile recruiter = recruiterProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Recruiter profile not found"));

        if (!application.getJob().getCompany().getId().equals(recruiter.getCompany().getId())) {
            throw new ForbiddenException("You don't have permission to modify this application");
        }

        ApplicationStatus oldStatus = application.getStatus();
        ApplicationStatus newStatus = request.getStatus();

        if (!isValidTransition(oldStatus, newStatus)) {
            throw new ConflictException("Invalid status transition from " + oldStatus + " to " + newStatus);
        }

        application.setStatus(newStatus);
        if (newStatus != ApplicationStatus.APPLIED) {
            application.setIsLocked(true);
        }
        application = applicationRepository.save(application);

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        ApplicationStatusHistory history = ApplicationStatusHistory.builder()
                .application(application)
                .fromStatus(oldStatus)
                .toStatus(newStatus)
                .changedBy(user)
                .note(request.getNote())
                .build();

        historyRepository.save(history);

        // J5-3: Publish ApplicationStatusChangedEvent — replaces CompletableFuture.runAsync
        ApplicationStatusChangedEvent event = ApplicationStatusChangedEvent.builder()
                .applicationId(application.getId())
                .candidateId(application.getCandidate().getId())
                .jobId(application.getJob().getId())
                .oldStatus(oldStatus.name())
                .newStatus(newStatus.name())
                .changedBy(userId)
                .note(request.getNote())
                .changedAt(java.time.Instant.now())
                .build();
        eventPublisher.publishApplicationStatusChanged(event);

        return mapToResponse(application);
    }

    @Transactional
    public ApplicationResponse updateCv(UUID userId, UUID applicationId, UpdateApplicationCvRequest request) {
        Application application = applicationRepository.findById(applicationId)
                .orElseThrow(() -> new ResourceNotFoundException("Application", "id", applicationId));

        CandidateProfile candidate = candidateProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Candidate profile not found"));

        if (!application.getCandidate().getId().equals(candidate.getId())) {
            throw new ForbiddenException("You don't have permission to modify this application");
        }

        if (Boolean.TRUE.equals(application.getIsLocked()) || application.getStatus() != ApplicationStatus.APPLIED) {
            throw new ApplicationLockedException("Hồ sơ đã được tiếp nhận xét duyệt, không thể thay đổi CV.");
        }

        CV newCv = cvRepository.findById(request.getCvId())
                .orElseThrow(() -> new ResourceNotFoundException("CV", "id", request.getCvId()));

        if (!newCv.getCandidate().getId().equals(candidate.getId())) {
            throw new ForbiddenException("You don't have permission to use this CV");
        }

        UUID oldCvId = application.getCv() != null ? application.getCv().getId() : null;
        application.setCv(newCv);
        application = applicationRepository.save(application);

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        ApplicationStatusHistory history = ApplicationStatusHistory.builder()
                .application(application)
                .fromStatus(application.getStatus())
                .toStatus(application.getStatus())
                .changedBy(user)
                .note("Candidate updated submitted CV from " + oldCvId + " to " + newCv.getId())
                .build();
        historyRepository.save(history);

        ApplicationCvUpdatedEvent event = ApplicationCvUpdatedEvent.builder()
                .applicationId(application.getId())
                .candidateId(candidate.getId())
                .jobId(application.getJob().getId())
                .cvId(newCv.getId())
                .oldCvId(oldCvId)
                .updatedAt(java.time.Instant.now())
                .build();
        eventPublisher.publishApplicationCvUpdated(event);

        return mapToResponse(application);
    }

    @Transactional(readOnly = true)
    public ApplicationResponse getApplication(UUID userId, UUID applicationId) {
        Application application = applicationRepository.findById(applicationId)
                .orElseThrow(() -> new ResourceNotFoundException("Application", "id", applicationId));

        // Check ownership
        boolean isCandidate = candidateProfileRepository.findByUserId(userId)
                .map(p -> p.getId().equals(application.getCandidate().getId()))
                .orElse(false);

        boolean isRecruiter = false;
        if (!isCandidate) {
            isRecruiter = recruiterProfileRepository.findByUserId(userId)
                    .map(r -> r.getCompany().getId().equals(application.getJob().getCompany().getId()))
                    .orElse(false);
        }

        if (!isCandidate && !isRecruiter) {
            throw new ForbiddenException("You don't have permission to view this application");
        }

        return mapToResponse(application);
    }

    @Transactional(readOnly = true)
    public Page<ApplicationResponse> listCandidateApplications(UUID userId, Pageable pageable) {
        CandidateProfile candidate = candidateProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Candidate profile not found"));

        return applicationRepository.findByCandidateId(candidate.getId(), pageable)
                .map(this::mapToResponse);
    }

    @Transactional(readOnly = true)
    public Page<ApplicationResponse> listJobApplications(UUID userId, UUID jobId, Pageable pageable) {
        RecruiterProfile recruiter = recruiterProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Recruiter profile not found"));

        Job job = jobRepository.findById(jobId)
                .orElseThrow(() -> new ResourceNotFoundException("Job", "id", jobId));

        if (!job.getCompany().getId().equals(recruiter.getCompany().getId())) {
            throw new ForbiddenException("You don't have permission to view applications for this job");
        }

        return applicationRepository.findByJobId(jobId, pageable)
                .map(this::mapToResponse);
    }

    @Transactional(readOnly = true)
    public Page<ApplicationResponse> listCompanyApplications(UUID userId, Pageable pageable) {
        RecruiterProfile recruiter = recruiterProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Recruiter profile not found"));

        if (recruiter.getCompany() == null) {
            return Page.empty(pageable);
        }

        return applicationRepository.findByCompanyId(recruiter.getCompany().getId(), pageable)
                .map(this::mapToResponse);
    }

    @Transactional(readOnly = true)
    public List<ApplicationStatusHistoryResponse> getApplicationHistory(UUID userId, UUID applicationId) {
        // Validation uses getApplication to check ownership implicitly
        getApplication(userId, applicationId);

        return historyRepository.findByApplicationIdOrderByCreatedAtDesc(applicationId).stream()
                .map(this::mapToHistoryResponse)
                .toList();
    }

    private boolean isValidTransition(ApplicationStatus from, ApplicationStatus to) {
        if (from == to) return false;
        if (to == ApplicationStatus.REJECTED) return true; // Can reject from anywhere

        return switch (from) {
            case APPLIED -> to == ApplicationStatus.SCREENING || to == ApplicationStatus.SHORTLISTED;
            case SCREENING -> to == ApplicationStatus.SHORTLISTED;
            case SHORTLISTED -> to == ApplicationStatus.INTERVIEW;
            case INTERVIEW -> to == ApplicationStatus.ACCEPTED;
            case ACCEPTED, REJECTED -> false;
        };
    }

    private ApplicationResponse mapToResponse(Application application) {
        var candidate = application.getCandidate();
        var candidateUser = candidate != null ? candidate.getUser() : null;
        var cv = application.getCv();
        java.util.List<String> skills = null;
        try {
            if (candidate != null && candidate.getSkills() != null) {
                skills = candidate.getSkills().stream()
                        .map(com.jobmatch.module.candidate.entity.CandidateSkill::getName)
                        .toList();
            }
        } catch (Exception ignored) {}

        return ApplicationResponse.builder()
                .id(application.getId())
                .candidateId(candidate != null ? candidate.getId() : null)
                .candidateName(candidateUser != null ? candidateUser.getFullName() : null)
                .candidateEmail(candidateUser != null ? candidateUser.getEmail() : null)
                .candidateHeadline(candidate != null ? candidate.getHeadline() : null)
                .candidateLocation(candidate != null ? candidate.getLocation() : null)
                .candidateSummary(candidate != null ? candidate.getSummary() : null)
                .candidateSkills(skills)
                .jobId(application.getJob().getId())
                .jobTitle(application.getJob().getTitle())
                .cvId(cv != null ? cv.getId() : null)
                .cvOriginalFilename(cv != null ? cv.getOriginalFilename() : null)
                .status(application.getStatus())
                .isLocked(Boolean.TRUE.equals(application.getIsLocked()))
                .createdAt(application.getCreatedAt())
                .updatedAt(application.getUpdatedAt())
                .build();
    }

    private ApplicationStatusHistoryResponse mapToHistoryResponse(ApplicationStatusHistory history) {
        return ApplicationStatusHistoryResponse.builder()
                .id(history.getId())
                .applicationId(history.getApplication().getId())
                .fromStatus(history.getFromStatus())
                .toStatus(history.getToStatus())
                .changedById(history.getChangedBy() != null ? history.getChangedBy().getId() : null)
                .changedByName(history.getChangedBy() != null ? history.getChangedBy().getFullName() : null)
                .note(history.getNote())
                .createdAt(history.getCreatedAt())
                .build();
    }

    @Transactional(readOnly = true)
    public RecruiterDeepMatchResult getApplicationScreening(UUID userId, UUID applicationId, boolean forceRefresh) {
        RecruiterProfile recruiter = recruiterProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Recruiter profile not found"));

        Application application = applicationRepository.findById(applicationId)
                .orElseThrow(() -> new ResourceNotFoundException("Application", "id", applicationId));

        if (recruiter.getCompany() == null || !application.getJob().getCompany().getId().equals(recruiter.getCompany().getId())) {
            throw new ForbiddenException("You don't have permission to screen applications for this job");
        }

        UUID cvId = application.getCv() != null ? application.getCv().getId() : null;
        return aiServiceClient.computeRecruiterDeepMatch(
                recruiter.getId(),
                application.getId(),
                application.getJob().getId(),
                cvId,
                forceRefresh
        );
    }
}
