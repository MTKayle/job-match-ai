package com.jobmatch.module.application.service;

import com.jobmatch.core.client.AiServiceClient;
import com.jobmatch.core.client.dto.RecruiterDeepMatchResult;
import com.jobmatch.core.event.ApplicationCreatedEvent;
import com.jobmatch.core.event.ApplicationCvUpdatedEvent;
import com.jobmatch.core.event.ApplicationStatusChangedEvent;
import com.jobmatch.core.event.EventPublisher;
import com.jobmatch.core.event.KafkaTopics;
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
import com.jobmatch.module.application.entity.ApplicationMatch;
import com.jobmatch.module.application.entity.ApplicationStatus;
import com.jobmatch.module.application.entity.ApplicationStatusHistory;
import com.jobmatch.module.application.repository.ApplicationMatchRepository;
import com.jobmatch.module.application.repository.ApplicationRepository;
import com.jobmatch.module.application.repository.ApplicationStatusHistoryRepository;
import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.auth.entity.UserRole;
import com.jobmatch.module.auth.repository.UserRepository;
import com.jobmatch.module.billing.service.EntitlementService;
import com.jobmatch.module.candidate.entity.CV;
import com.jobmatch.module.candidate.entity.CandidateProfile;
import com.jobmatch.module.candidate.repository.CVRepository;
import com.jobmatch.module.candidate.repository.CandidateProfileRepository;
import com.jobmatch.module.candidate.service.StorageService;
import com.jobmatch.module.recruitment.entity.Job;
import com.jobmatch.module.recruitment.entity.JobStatus;
import com.jobmatch.module.recruitment.entity.RecruiterProfile;
import com.jobmatch.module.recruitment.repository.JobRepository;
import com.jobmatch.module.recruitment.repository.RecruiterProfileRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class ApplicationService {

    private final ApplicationRepository applicationRepository;
    private final ApplicationMatchRepository applicationMatchRepository;
    private final ApplicationStatusHistoryRepository historyRepository;
    private final CandidateProfileRepository candidateProfileRepository;
    private final JobRepository jobRepository;
    private final CVRepository cvRepository;
    private final UserRepository userRepository;
    private final RecruiterProfileRepository recruiterProfileRepository;
    
    private final AiServiceClient aiServiceClient;
    private final StorageService storageService;
    private final EventPublisher eventPublisher;
    private final EntitlementService entitlementService;
    private final com.jobmatch.module.notification.service.OutboxService outboxService;
    private final com.fasterxml.jackson.databind.ObjectMapper objectMapper = new com.fasterxml.jackson.databind.ObjectMapper();

    public record CvFileData(byte[] content, String filename, String contentType) {}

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

        String normalizedCoverNote = (request.getCoverNote() != null && !request.getCoverNote().isBlank())
                ? request.getCoverNote().trim()
                : null;

        Application application = Application.builder()
                .candidate(candidate)
                .job(job)
                .cv(cv)
                .status(ApplicationStatus.APPLIED)
                .coverNote(normalizedCoverNote)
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

        // J5-3 + Outbox: Persist outbox in same transaction & attempt immediate async publish
        ApplicationCreatedEvent event = ApplicationCreatedEvent.builder()
                .applicationId(application.getId())
                .candidateId(candidate.getId())
                .jobId(job.getId())
                .cvId(cv.getId())
                .status(ApplicationStatus.APPLIED.name())
                .appliedAt(application.getCreatedAt() != null ? application.getCreatedAt().toInstant() : java.time.Instant.now())
                .build();
        UUID outboxId = outboxService.recordEvent(
                "Application", application.getId(), event, KafkaTopics.APPLICATION_EVENTS, job.getId().toString()
        );
        var createdFuture = eventPublisher.publishApplicationCreated(event);
        if (createdFuture != null) {
            createdFuture.whenComplete((res, ex) -> {
                if (ex == null) {
                    outboxService.markPublished(outboxId);
                }
            });
        }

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

        // J5-3 + Outbox: Persist outbox in same transaction & attempt immediate async publish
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
        UUID outboxId = outboxService.recordEvent(
                "Application", application.getId(), event, KafkaTopics.APPLICATION_EVENTS, application.getJob().getId().toString()
        );
        var statusFuture = eventPublisher.publishApplicationStatusChanged(event);
        if (statusFuture != null) {
            statusFuture.whenComplete((res, ex) -> {
                if (ex == null) {
                    outboxService.markPublished(outboxId);
                }
            });
        }

        return mapToResponse(application);
    }

    @Transactional
    public ApplicationResponse updateCv(UUID userId, UUID applicationId, UpdateApplicationCvRequest request) {
        return updateCv(userId, applicationId, request, "vi");
    }

    @Transactional
    public ApplicationResponse updateCv(UUID userId, UUID applicationId, UpdateApplicationCvRequest request, String locale) {
        String effectiveLocale = (locale != null && !locale.isBlank()) ? locale : "vi";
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
        final Application savedApp = applicationRepository.save(application);

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        ApplicationStatusHistory history = ApplicationStatusHistory.builder()
                .application(savedApp)
                .fromStatus(savedApp.getStatus())
                .toStatus(savedApp.getStatus())
                .changedBy(user)
                .note("Candidate updated submitted CV from " + oldCvId + " to " + newCv.getId())
                .build();
        historyRepository.save(history);

        // Synchronously recompute Fast Match with new CV and update ApplicationMatch immediately
        try {
            com.jobmatch.core.client.dto.FastMatchResult fresh = aiServiceClient.getFastMatch(
                    candidate.getId(),
                    savedApp.getJob().getId(),
                    newCv.getId(),
                    effectiveLocale
            );
            if (fresh != null) {
                ApplicationMatch match = applicationMatchRepository.findByApplicationId(savedApp.getId())
                        .orElseGet(() -> ApplicationMatch.builder()
                                .application(savedApp)
                                .build());
                match.setCv(newCv);
                match.setOverallScore(fresh.getOverallScore());
                match.setSkillScore(fresh.getSkillScore());
                match.setExperienceScore(fresh.getExperienceScore());
                match.setEducationScore(fresh.getEducationScore());
                if (fresh.getMatchedSkills() != null) {
                    match.setMatchedSkills(fresh.getMatchedSkills());
                }
                if (fresh.getMissingSkills() != null) {
                    match.setMissingSkills(fresh.getMissingSkills());
                }
                if (fresh.getExplanation() != null) {
                    match.setExplanation(fresh.getExplanation());
                }
                applicationMatchRepository.save(match);
                log.info("[ApplicationService] Synchronously updated match score for app {}: overall={}", savedApp.getId(), fresh.getOverallScore());
            }
        } catch (Exception ex) {
            log.warn("[ApplicationService] Synchronous fast match recalculation failed for app {}: {}", savedApp.getId(), ex.getMessage());
        }

        ApplicationCvUpdatedEvent event = ApplicationCvUpdatedEvent.builder()
                .applicationId(savedApp.getId())
                .candidateId(candidate.getId())
                .jobId(savedApp.getJob().getId())
                .cvId(newCv.getId())
                .oldCvId(oldCvId)
                .updatedAt(java.time.Instant.now())
                .build();
        eventPublisher.publishApplicationCvUpdated(event);

        return mapToResponse(savedApp);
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

        boolean allowAi = isCandidate || hasRecruiterAiAccess(userId);
        ApplicationMatch match = allowAi
                ? applicationMatchRepository.findByApplicationId(application.getId()).orElse(null)
                : null;
        return mapToResponse(application, match);
    }

    @Transactional(readOnly = true)
    public Page<ApplicationResponse> listCandidateApplications(UUID userId, Pageable pageable) {
        return candidateProfileRepository.findByUserId(userId)
                .map(candidate -> mapPageToResponse(applicationRepository.findByCandidateId(candidate.getId(), pageable), true))
                .orElseGet(() -> Page.empty(pageable));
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

        boolean allowAi = hasRecruiterAiAccess(userId);
        return mapPageToResponse(applicationRepository.findByJobId(jobId, pageable), allowAi);
    }

    @Transactional(readOnly = true)
    public Page<ApplicationResponse> listCompanyApplications(UUID userId, Pageable pageable) {
        RecruiterProfile recruiter = recruiterProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Recruiter profile not found"));

        if (recruiter.getCompany() == null) {
            return Page.empty(pageable);
        }

        boolean allowAi = hasRecruiterAiAccess(userId);
        return mapPageToResponse(applicationRepository.findByCompanyId(recruiter.getCompany().getId(), pageable), allowAi);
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
        return from != to;
    }

    private boolean hasRecruiterAiAccess(UUID userId) {
        return entitlementService.hasFeatureAccess(userId, EntitlementService.FEATURE_AI_SCREENING, "RECRUITER_STARTER")
                || entitlementService.hasFeatureAccess(userId, EntitlementService.FEATURE_AI_RANKING, "RECRUITER_STARTER");
    }

    private Page<ApplicationResponse> mapPageToResponse(Page<Application> page, boolean includeAiMatch) {
        if (page.isEmpty()) {
            return page.map(app -> mapToResponse(app, null));
        }
        if (!includeAiMatch) {
            return page.map(app -> mapToResponse(app, null));
        }
        List<UUID> appIds = page.getContent().stream().map(Application::getId).toList();
        Map<UUID, ApplicationMatch> matchMap = applicationMatchRepository.findByApplicationIdIn(appIds).stream()
                .collect(Collectors.toMap(m -> m.getApplication().getId(), m -> m, (a, b) -> a));
        return page.map(app -> mapToResponse(app, matchMap.get(app.getId())));
    }

    private ApplicationResponse mapToResponse(Application application) {
        ApplicationMatch match = applicationMatchRepository.findByApplicationId(application.getId()).orElse(null);
        return mapToResponse(application, match);
    }

    private ApplicationResponse mapToResponse(Application application, ApplicationMatch match) {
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

        java.util.Map<String, Object> cvMetadata = null;
        try {
            if (cv != null && cv.getMetadata() != null && !cv.getMetadata().isBlank()) {
                cvMetadata = objectMapper.readValue(
                        cv.getMetadata(),
                        new com.fasterxml.jackson.core.type.TypeReference<java.util.Map<String, Object>>() {}
                );
            }
        } catch (Exception ignored) {}

        if ((skills == null || skills.isEmpty()) && cvMetadata != null && cvMetadata.get("skills") instanceof java.util.List<?> sList) {
            skills = sList.stream().map(Object::toString).toList();
        }

        String summary = candidate != null ? candidate.getSummary() : null;
        if ((summary == null || summary.isBlank()) && cvMetadata != null && cvMetadata.get("summary") != null) {
            summary = cvMetadata.get("summary").toString();
        }

        return ApplicationResponse.builder()
                .id(application.getId())
                .candidateId(candidate != null ? candidate.getId() : null)
                .candidateName(candidateUser != null ? candidateUser.getFullName() : null)
                .candidateEmail(candidateUser != null ? candidateUser.getEmail() : null)
                .candidateHeadline(candidate != null ? candidate.getHeadline() : null)
                .candidateLocation(candidate != null ? candidate.getLocation() : null)
                .candidateSummary(summary)
                .candidateSkills(skills)
                .jobId(application.getJob().getId())
                .jobTitle(application.getJob().getTitle())
                .cvId(cv != null ? cv.getId() : null)
                .cvOriginalFilename(cv != null ? cv.getOriginalFilename() : null)
                .cvMetadata(cvMetadata)
                .status(application.getStatus())
                .isLocked(Boolean.TRUE.equals(application.getIsLocked()))
                .coverNote(application.getCoverNote())
                .matchScore(match != null ? match.getOverallScore() : null)
                .skillScore(match != null ? match.getSkillScore() : null)
                .experienceScore(match != null ? match.getExperienceScore() : null)
                .educationScore(match != null ? match.getEducationScore() : null)
                .matchExplanation(match != null ? match.getExplanation() : null)
                .matchedSkills(match != null && match.getMatchedSkills() != null ? match.getMatchedSkills() : java.util.List.of())
                .missingSkills(match != null && match.getMissingSkills() != null ? match.getMissingSkills() : java.util.List.of())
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
        return getApplicationScreening(userId, applicationId, forceRefresh, "vi");
    }

    @Transactional(readOnly = true)
    public RecruiterDeepMatchResult getApplicationScreening(UUID userId, UUID applicationId, boolean forceRefresh, String locale) {
        RecruiterProfile recruiter = recruiterProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Recruiter profile not found"));

        Application application = applicationRepository.findById(applicationId)
                .orElseThrow(() -> new ResourceNotFoundException("Application", "id", applicationId));

        if (recruiter.getCompany() == null || !application.getJob().getCompany().getId().equals(recruiter.getCompany().getId())) {
            throw new ForbiddenException("You don't have permission to screen applications for this job");
        }

        // Billing gatekeeper: yêu cầu gói có bật feature AI_SCREENING
        entitlementService.requireFeatureAccess(userId, EntitlementService.FEATURE_AI_SCREENING, "RECRUITER_STARTER");

        UUID cvId = application.getCv() != null ? application.getCv().getId() : null;
        return aiServiceClient.computeRecruiterDeepMatch(
                userId,
                application.getId(),
                application.getJob().getId(),
                cvId,
                forceRefresh,
                locale
        );
    }

    /**
     * Load the raw CV PDF bytes for a submitted application (Recruiter owning the job's company or Admin).
     */
    @Transactional(readOnly = true)
    public CvFileData getApplicationCvFile(UUID userId, UserRole role, UUID applicationId) {
        Application application = applicationRepository.findById(applicationId)
                .orElseThrow(() -> new ResourceNotFoundException("Application", "id", applicationId));

        if (role != UserRole.ADMIN) {
            RecruiterProfile recruiter = recruiterProfileRepository.findByUserId(userId)
                    .orElseThrow(() -> new ForbiddenException("You don't have permission to access this application's CV"));
            if (recruiter.getCompany() == null
                    || application.getJob() == null
                    || application.getJob().getCompany() == null
                    || !application.getJob().getCompany().getId().equals(recruiter.getCompany().getId())) {
                throw new ForbiddenException("You don't have permission to access this application's CV");
            }
        }

        CV cv = application.getCv();
        if (cv == null || cv.getObjectKey() == null || cv.getObjectKey().isBlank()) {
            throw new ResourceNotFoundException("CV", "applicationId", applicationId);
        }

        try {
            byte[] pdfBytes = storageService.load(cv.getObjectKey());
            String filename = (cv.getOriginalFilename() != null && !cv.getOriginalFilename().isBlank())
                    ? cv.getOriginalFilename()
                    : "cv.pdf";
            String contentType = (cv.getContentType() != null && !cv.getContentType().isBlank())
                    ? cv.getContentType()
                    : "application/pdf";
            return new CvFileData(pdfBytes, filename, contentType);
        } catch (Exception e) {
            log.error("Failed to load CV file for applicationId={}, cvId={}: {}", applicationId, cv.getId(), e.getMessage());
            throw new ResourceNotFoundException("CV file not found on disk");
        }
    }
}
