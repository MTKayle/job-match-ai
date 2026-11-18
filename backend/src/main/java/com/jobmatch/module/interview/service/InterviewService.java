package com.jobmatch.module.interview.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.jobmatch.core.exception.ConflictException;
import com.jobmatch.core.exception.ForbiddenException;
import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.application.entity.Application;
import com.jobmatch.module.application.repository.ApplicationRepository;
import com.jobmatch.module.candidate.entity.CV;
import com.jobmatch.module.candidate.entity.CandidateProfile;
import com.jobmatch.module.candidate.repository.CVRepository;
import com.jobmatch.module.candidate.repository.CandidateProfileRepository;
import com.jobmatch.module.candidate.repository.CandidateSkillRepository;
import com.jobmatch.module.candidate.repository.CertificateRepository;
import com.jobmatch.module.candidate.repository.EducationRepository;
import com.jobmatch.module.candidate.repository.ExperienceRepository;
import com.jobmatch.module.interview.client.InterviewServiceClient;
import com.jobmatch.module.interview.dto.CreateInternalSessionRequest;
import com.jobmatch.module.interview.dto.CreateInterviewSessionRequest;
import com.jobmatch.module.interview.dto.InterviewEvaluationCallbackRequest;
import com.jobmatch.module.interview.dto.InterviewReportResponse;
import com.jobmatch.module.interview.dto.InterviewSessionResponse;
import com.jobmatch.module.interview.dto.InterviewSessionStatus;
import com.jobmatch.module.recruitment.entity.Job;
import com.jobmatch.module.recruitment.entity.JobStatus;
import com.jobmatch.module.recruitment.repository.JobRepository;
import com.jobmatch.module.recruitment.repository.JobRequirementRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

/**
 * Service acting as Lean Business Gatekeeper for AI Mock / Practice Interviews.
 * Validates candidate, job, and CV permissions, packages snapshot data,
 * and delegates session lifecycle to interview-service.
 *
 * NOTE: At this stage, AI Interview is purely for candidate job practice/coaching.
 * It is NOT an official recruiter evaluation stage; it does NOT advance Application status
 * or fire ApplicationStatusChangedEvent.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class InterviewService {

    private final CandidateProfileRepository candidateProfileRepository;
    private final JobRepository jobRepository;
    private final CVRepository cvRepository;
    private final ExperienceRepository experienceRepository;
    private final EducationRepository educationRepository;
    private final CandidateSkillRepository skillRepository;
    private final CertificateRepository certificateRepository;
    private final JobRequirementRepository jobRequirementRepository;
    private final ApplicationRepository applicationRepository;
    private final ObjectMapper objectMapper;
    private final InterviewServiceClient interviewServiceClient;

    /**
     * Create a new interview practice session for a candidate on a specific job.
     * Enforces domain validation, compiles snapshot data, and delegates to interview-service.
     */
    @Transactional
    public InterviewSessionResponse createSession(UUID userId, CreateInterviewSessionRequest request) {
        CandidateProfile candidate = candidateProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Candidate profile not found for user: " + userId));

        Job job = jobRepository.findById(request.jobId())
                .orElseThrow(() -> new ResourceNotFoundException("Job", "id", request.jobId()));

        if (job.getJobStatus() != JobStatus.PUBLISHED) {
            throw new ConflictException("Job is not currently published");
        }

        // Check if candidate already has an Application for this Job
        Optional<Application> existingApp = applicationRepository.findByCandidateIdAndJobId(candidate.getId(), job.getId());
        UUID applicationId = existingApp.map(Application::getId).orElse(null);

        // Resolve CV based on domain cases:
        CV cv = null;
        if (Boolean.TRUE.equals(request.withoutCv())) {
            // Case 4: Explicitly practicing without CV (pure JD requirements)
            cv = null;
            applicationId = null;
        } else if (request.cvId() != null) {
            // Case 2/3: Specific CV selected by candidate
            cv = cvRepository.findById(request.cvId())
                    .orElseThrow(() -> new ResourceNotFoundException("CV", "id", request.cvId()));
            if (!cv.getCandidate().getId().equals(candidate.getId())) {
                throw new ForbiddenException("You don't have permission to use this CV");
            }
        } else if (existingApp.isPresent() && existingApp.get().getCv() != null) {
            // Case 2: Candidate applied to this job -> Auto-link the applied CV for personalized practice
            cv = existingApp.get().getCv();
        } else {
            // Case 1: Candidate has not applied and did not choose a CV -> practice based on JD
            cv = null;
        }

        // Idempotency Key resolution
        String idempotencyKey = (request.idempotencyKey() != null && !request.idempotencyKey().isBlank())
                ? request.idempotencyKey()
                : UUID.randomUUID().toString();

        // Compile immutable snapshot data
        String snapshotJson = buildSnapshotData(candidate, job, cv);

        CreateInternalSessionRequest internalRequest = new CreateInternalSessionRequest(
                candidate.getId(),
                job.getId(),
                cv != null ? cv.getId() : null,
                applicationId,
                "PRACTICE",
                idempotencyKey,
                request.mode() != null ? request.mode().name() : "TEXT",
                request.language() != null ? request.language().name() : "flexible",
                request.maxQuestions(),
                snapshotJson,
                request.voiceProvider() != null ? request.voiceProvider() : "LIVE_S2S"
        );

        InterviewSessionResponse response = interviewServiceClient.createSession(internalRequest);
        log.info("[Interview Practice] Created practice session via interview-service: sessionId={}, candidateId={}, jobId={}",
                response.id(), candidate.getId(), job.getId());
        return response;
    }

    /**
     * Get interview practice session by ID for the logged-in candidate.
     */
    @Transactional(readOnly = true)
    public InterviewSessionResponse getSession(UUID userId, UUID sessionId) {
        CandidateProfile candidate = candidateProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Candidate profile not found"));

        InterviewSessionResponse session = interviewServiceClient.getSession(sessionId);
        if (session == null) {
            throw new ResourceNotFoundException("InterviewSession", "id", sessionId);
        }

        if (!candidate.getId().equals(session.candidateId())) {
            throw new ForbiddenException("You don't have permission to view this interview session");
        }

        return session;
    }

    /**
     * Get paginated interview practice sessions for the logged-in candidate.
     */
    @Transactional(readOnly = true)
    public Page<InterviewSessionResponse> getMySessions(UUID userId, Pageable pageable) {
        CandidateProfile candidate = candidateProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Candidate profile not found"));

        return interviewServiceClient.getCandidateSessions(candidate.getId(), pageable);
    }

    /**
     * Get full post-interview practice evaluation report.
     */
    @Transactional(readOnly = true)
    public InterviewReportResponse getInterviewReport(UUID userId, UUID sessionId) {
        CandidateProfile candidate = candidateProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Candidate profile not found"));

        InterviewReportResponse report = interviewServiceClient.getReport(sessionId);
        if (report == null) {
            throw new ResourceNotFoundException("InterviewReport", "sessionId", sessionId);
        }

        if (!candidate.getId().equals(report.candidateId())) {
            throw new ForbiddenException("You don't have permission to view this interview report");
        }

        return report;
    }

    /**
     * Record post-interview evaluation callback from Python interview-service.
     * Note: This is an AI practice interview; it does NOT alter candidate Application recruitment status.
     */
    @Transactional
    public void recordEvaluation(UUID sessionId, InterviewEvaluationCallbackRequest request) {
        log.info("[Interview Practice] Completed practice session: sessionId={}, score={}",
                sessionId, request.overallScore());
    }

    /**
     * Update session status callback from Python interview-service.
     */
    @Transactional
    public void updateStatus(UUID sessionId, InterviewSessionStatus status) {
        log.info("[Interview Practice] Practice session status update received: sessionId={}, status={}", sessionId, status);
    }

    // =========================================================================
    // Helpers
    // =========================================================================

    private String buildSnapshotData(CandidateProfile candidate, Job job, CV cv) {
        Map<String, Object> snapshot = new HashMap<>();

        // 1. Candidate Platform Profile (Hồ sơ ứng viên)
        Map<String, Object> candidateMap = new HashMap<>();
        candidateMap.put("id", candidate.getId().toString());
        candidateMap.put("name", candidate.getUser() != null && candidate.getUser().getFullName() != null
                ? candidate.getUser().getFullName() : "");
        candidateMap.put("headline", candidate.getHeadline() != null ? candidate.getHeadline() : "");
        candidateMap.put("summary", candidate.getSummary() != null ? candidate.getSummary() : "");

        var profileExperiences = experienceRepository.findByCandidateIdOrderByStartedOnDesc(candidate.getId()).stream()
                .map(e -> Map.of(
                        "title", e.getTitle() != null ? e.getTitle() : "",
                        "company", e.getCompanyName() != null ? e.getCompanyName() : "",
                        "description", e.getDescription() != null ? e.getDescription() : ""
                ))
                .collect(Collectors.toList());
        candidateMap.put("experiences", profileExperiences);

        var profileEducations = educationRepository.findByCandidateIdOrderByStartedOnDesc(candidate.getId()).stream()
                .map(ed -> Map.of(
                        "degree", ed.getDegree() != null ? ed.getDegree() : "",
                        "institution", ed.getInstitution() != null ? ed.getInstitution() : "",
                        "field", ed.getFieldOfStudy() != null ? ed.getFieldOfStudy() : ""
                ))
                .collect(Collectors.toList());
        candidateMap.put("educations", profileEducations);

        var profileSkills = skillRepository.findByCandidateIdOrderByNameAsc(candidate.getId()).stream()
                .map(s -> s.getName())
                .collect(Collectors.toList());
        candidateMap.put("skills", profileSkills);

        var profileCerts = certificateRepository.findByCandidateIdOrderByIssuedOnDesc(candidate.getId()).stream()
                .map(c -> c.getName())
                .collect(Collectors.toList());
        candidateMap.put("certificates", profileCerts);
        candidateMap.put("projects", Collections.emptyList());

        snapshot.put("candidate", candidateMap);

        // 2. Specific CV Document (Tài liệu CV đính kèm)
        if (cv != null) {
            Map<String, Object> cvMap = new HashMap<>();
            cvMap.put("id", cv.getId().toString());
            cvMap.put("originalFilename", cv.getOriginalFilename() != null ? cv.getOriginalFilename() : "");
            cvMap.put("contentType", cv.getContentType() != null ? cv.getContentType() : "application/pdf");

            // Parse CV metadata JSON
            Map<String, Object> cvMeta = Collections.emptyMap();
            if (cv.getMetadata() != null && !cv.getMetadata().isBlank()) {
                try {
                    cvMeta = objectMapper.readValue(
                            cv.getMetadata(),
                            new com.fasterxml.jackson.core.type.TypeReference<Map<String, Object>>() {}
                    );
                } catch (Exception e) {
                    log.warn("[Interview Practice] Could not parse CV metadata JSON for CV {}: {}", cv.getId(), e.getMessage());
                }
            }
            cvMap.put("metadata", cvMeta);

            // Extract CV-specific skills (prefer metadata, fallback to profile skills)
            List<String> cvSkills = Collections.emptyList();
            if (cvMeta.get("skills") instanceof List<?> list) {
                cvSkills = list.stream().map(Object::toString).toList();
            } else {
                cvSkills = profileSkills;
            }
            cvMap.put("skills", cvSkills);

            // Extract CV-specific summary (prefer metadata, fallback to profile summary)
            String cvSummary = "";
            if (cvMeta.get("summary") != null) {
                cvSummary = cvMeta.get("summary").toString();
            } else if (candidate.getSummary() != null) {
                cvSummary = candidate.getSummary();
            }
            cvMap.put("summary", cvSummary);

            // Extract CV-specific projects
            List<?> cvProjects = Collections.emptyList();
            if (cvMeta.get("projects") instanceof List<?> list) {
                cvProjects = list;
            }
            cvMap.put("projects", cvProjects);

            // Extract CV-specific experiences (prefer metadata, fallback to profile experiences)
            List<?> cvExperiences = Collections.emptyList();
            if (cvMeta.get("experiences") instanceof List<?> list) {
                cvExperiences = list;
            } else if (cvMeta.get("experience") instanceof List<?> list) {
                cvExperiences = list;
            } else {
                cvExperiences = profileExperiences;
            }
            cvMap.put("experiences", cvExperiences);

            snapshot.put("cv", cvMap);
            snapshot.put("hasCv", true);
            snapshot.put("cvId", cv.getId().toString());
        } else {
            snapshot.put("cv", null);
            snapshot.put("hasCv", false);
            snapshot.put("cvId", null);
        }

        // 3. Job snapshot
        Map<String, Object> jobMap = new HashMap<>();
        jobMap.put("id", job.getId().toString());
        jobMap.put("title", job.getTitle());
        jobMap.put("description", job.getDescription());
        jobMap.put("location", job.getLocation());
        jobMap.put("level", job.getJobLevel() != null ? job.getJobLevel().name() : "MID_LEVEL");

        var requirements = jobRequirementRepository.findByJobIdOrderByCategoryAscNameAsc(job.getId()).stream()
                .map(r -> Map.of(
                        "category", r.getCategory() != null ? r.getCategory() : "",
                        "name", r.getName() != null ? r.getName() : "",
                        "minimumYears", r.getMinimumYears() != null ? r.getMinimumYears() : 0,
                        "isRequired", Boolean.TRUE.equals(r.getIsRequired())
                ))
                .collect(Collectors.toList());
        jobMap.put("requirements", requirements);

        snapshot.put("job", jobMap);

        try {
            return objectMapper.writeValueAsString(snapshot);
        } catch (JsonProcessingException e) {
            log.error("[Interview Practice] Failed to serialize snapshot data", e);
            return "{}";
        }
    }
}
