package com.jobmatch.module.interview.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.jobmatch.core.exception.ConflictException;
import com.jobmatch.core.exception.ForbiddenException;
import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.application.entity.Application;
import com.jobmatch.module.application.repository.ApplicationRepository;
import com.jobmatch.module.billing.entity.QuotaReservation;
import com.jobmatch.module.billing.service.EntitlementService;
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
import com.jobmatch.module.recruitment.entity.JobLevel;
import com.jobmatch.module.recruitment.entity.JobStatus;
import com.jobmatch.module.recruitment.repository.JobRepository;
import com.jobmatch.module.recruitment.repository.JobRequirementRepository;
import com.jobmatch.module.recruitment.service.RecruitmentService;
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
    private final EntitlementService entitlementService;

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

        // Billing gatekeeper: reserve 1 INTERVIEW_S2S quota (rolls back automatically if createSession throws)
        QuotaReservation quotaReservation = entitlementService.reserveQuota(
                userId,
                EntitlementService.FEATURE_INTERVIEW_S2S,
                "pending:" + idempotencyKey,
                idempotencyKey,
                "CANDIDATE_FREE"
        );

        InterviewSessionResponse response = interviewServiceClient.createSession(internalRequest);
        if (quotaReservation != null && quotaReservation.getId() != null && response != null && response.id() != null) {
            entitlementService.bindSessionRef(quotaReservation.getId(), response.id().toString());
        }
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
        entitlementService.commitReservation(sessionId.toString());
        log.info("[Interview Practice] Completed practice session: sessionId={}, score={}",
                sessionId, request.overallScore());
    }

    /**
     * Update session status callback from Python interview-service.
     */
    @Transactional
    public void updateStatus(UUID sessionId, InterviewSessionStatus status) {
        updateStatus(sessionId, status, 0);
    }

    @Transactional
    public void updateStatus(UUID sessionId, InterviewSessionStatus status, int turnCount) {
        if (status == InterviewSessionStatus.COMPLETED) {
            entitlementService.commitReservation(sessionId.toString());
        } else if (status == InterviewSessionStatus.CANCELLED || status == InterviewSessionStatus.EXPIRED) {
            entitlementService.refundReservation(sessionId.toString(), turnCount, 1);
        }
        log.info("[Interview Practice] Practice session status update received: sessionId={}, status={}, turnCount={}",
                sessionId, status, turnCount);
    }

    // =========================================================================
    // Helpers
    // =========================================================================

    private String buildSnapshotData(CandidateProfile candidate, Job job, CV cv) {
        Map<String, Object> snapshot = new HashMap<>();

        String candidateName = candidate.getUser() != null && candidate.getUser().getFullName() != null
                ? candidate.getUser().getFullName() : "";
        snapshot.put("candidate_name", candidateName);

        // 1. Specific CV Document (if provided)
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

            // Extract candidate name & contact info from CV (fallback to profile)
            String cvCandidateName = extractString(cvMeta, "full_name", "candidate_name", "name");
            if (cvCandidateName.isBlank()) {
                cvCandidateName = candidateName;
            }
            cvMap.put("candidate_name", cvCandidateName);
            if (!cvCandidateName.isBlank() && candidateName.isBlank()) {
                snapshot.put("candidate_name", cvCandidateName);
            }

            String cvEmail = extractStringOrNull(cvMeta, "email");
            if (cvEmail == null && candidate.getUser() != null && candidate.getUser().getEmail() != null) {
                cvEmail = candidate.getUser().getEmail();
            }
            cvMap.put("email", cvEmail);

            String cvPhone = extractStringOrNull(cvMeta, "phone");
            cvMap.put("phone", cvPhone);

            // Extract CV-specific summary (prefer metadata, fallback to profile summary)
            String cvSummary = extractString(cvMeta, "summary", "professional_summary");
            if (cvSummary.isBlank() && candidate.getSummary() != null) {
                cvSummary = candidate.getSummary();
            }
            cvMap.put("summary", cvSummary);

            // Extract CV-specific skills
            List<String> cvSkills = new ArrayList<>();
            if (cvMeta.get("skills") instanceof List<?> list && !list.isEmpty()) {
                cvSkills = list.stream().filter(Objects::nonNull).map(Object::toString).toList();
            } else {
                cvSkills = skillRepository.findByCandidateIdOrderByNameAsc(candidate.getId()).stream()
                        .map(s -> s.getName())
                        .collect(Collectors.toList());
            }
            cvMap.put("skills", cvSkills);

            if (cvMeta.get("programming_languages") instanceof List<?> list && !list.isEmpty()) {
                cvMap.put("programming_languages", list.stream().filter(Objects::nonNull).map(Object::toString).toList());
            }

            // Extract CV-specific projects with full details (name, description, technologies, role, url)
            List<Map<String, Object>> cvProjects = extractProjects(cvMeta);
            cvMap.put("projects", cvProjects);

            // Extract CV-specific experiences with full details (title, company, description, dates, technologies)
            List<Map<String, Object>> cvExperiences = extractExperiences(cvMeta);
            cvMap.put("experiences", cvExperiences);

            // Extract educations & certifications
            List<Map<String, Object>> cvEducations = extractEducations(cvMeta, candidate.getId());
            cvMap.put("educations", cvEducations);

            List<String> cvCerts = extractCertifications(cvMeta, candidate.getId());
            cvMap.put("certifications", cvCerts);

            snapshot.put("cv", cvMap);
            snapshot.put("hasCv", true);
            snapshot.put("cvId", cv.getId().toString());
        } else {
            snapshot.put("cv", null);
            snapshot.put("hasCv", false);
            snapshot.put("cvId", null);
        }

        // 2. Job Target Snapshot
        Map<String, Object> jobMap = new HashMap<>();
        jobMap.put("id", job.getId().toString());
        jobMap.put("title", job.getTitle() != null ? job.getTitle() : "");
        jobMap.put("company_name", job.getCompany() != null && job.getCompany().getName() != null
                ? job.getCompany().getName() : "");
        jobMap.put("description", job.getDescription() != null ? job.getDescription() : "");
        jobMap.put("location", job.getLocation() != null ? job.getLocation() : "");
        JobLevel level = job.getJobLevel();
        if (level == null) {
            level = RecruitmentService.resolveJobLevel(job.getExperienceMin(), job.getExperienceMax(), job.getTitle(), JobLevel.MID_LEVEL);
        }
        jobMap.put("level", level != null ? level.name() : "MID_LEVEL");
        jobMap.put("experience_min", job.getExperienceMin() != null ? job.getExperienceMin() : 0);
        jobMap.put("experience_max", job.getExperienceMax() != null ? job.getExperienceMax() : (job.getExperienceMin() != null ? job.getExperienceMin() : 0));
        jobMap.put("job_type", job.getJobType() != null ? job.getJobType().name() : "");

        var requirements = jobRequirementRepository.findByJobIdOrderByCategoryAscNameAsc(job.getId()).stream()
                .map(r -> {
                    Map<String, Object> req = new HashMap<>();
                    req.put("category", r.getCategory() != null ? r.getCategory() : "");
                    req.put("name", r.getName() != null ? r.getName() : "");
                    req.put("minimumYears", r.getMinimumYears() != null ? r.getMinimumYears() : 0);
                    req.put("isRequired", Boolean.TRUE.equals(r.getIsRequired()));
                    return req;
                })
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

    private String extractString(Map<?, ?> map, String... keys) {
        if (map == null) return "";
        for (String k : keys) {
            Object val = map.get(k);
            if (val != null && !val.toString().isBlank()) {
                return val.toString().trim();
            }
        }
        return "";
    }

    private String extractStringOrNull(Map<?, ?> map, String... keys) {
        if (map == null) return null;
        for (String k : keys) {
            Object val = map.get(k);
            if (val != null && !val.toString().isBlank()) {
                return val.toString().trim();
            }
        }
        return null;
    }

    private List<Map<String, Object>> extractProjects(Map<String, Object> cvMeta) {
        Object rawProjects = cvMeta.get("projects");
        if (!(rawProjects instanceof List<?> list) || list.isEmpty()) {
            return Collections.emptyList();
        }
        List<Map<String, Object>> projects = new ArrayList<>();
        for (Object item : list) {
            if (item instanceof Map<?, ?> map) {
                Map<String, Object> proj = new HashMap<>();
                String name = "";
                if (map.get("name") != null) name = map.get("name").toString().trim();
                else if (map.get("title") != null) name = map.get("title").toString().trim();
                else if (map.get("project_name") != null) name = map.get("project_name").toString().trim();
                proj.put("name", name);

                String role = extractStringOrNull(map, "role", "position");
                proj.put("role", role);

                StringBuilder descBuilder = new StringBuilder();
                if (map.get("description") != null) {
                    descBuilder.append(map.get("description").toString().trim());
                }
                if (map.get("responsibilities") != null) {
                    String resp = map.get("responsibilities").toString().trim();
                    if (!resp.isBlank() && !descBuilder.toString().contains(resp)) {
                        if (descBuilder.length() > 0) descBuilder.append("\n");
                        descBuilder.append("Responsibilities: ").append(resp);
                    }
                }
                if (map.get("details") != null) {
                    String details = map.get("details").toString().trim();
                    if (!details.isBlank() && !descBuilder.toString().contains(details)) {
                        if (descBuilder.length() > 0) descBuilder.append("\n");
                        descBuilder.append("Details: ").append(details);
                    }
                }
                if (map.get("contributions") != null) {
                    String contrib = map.get("contributions").toString().trim();
                    if (!contrib.isBlank() && !descBuilder.toString().contains(contrib)) {
                        if (descBuilder.length() > 0) descBuilder.append("\n");
                        descBuilder.append("Contributions: ").append(contrib);
                    }
                }
                proj.put("description", descBuilder.toString());

                List<String> techs = new ArrayList<>();
                Object rawTech = map.get("technologies");
                if (rawTech instanceof List<?> techList) {
                    techs = techList.stream().filter(Objects::nonNull).map(Object::toString).toList();
                } else if (rawTech instanceof String techStr && !techStr.isBlank()) {
                    techs = Arrays.stream(techStr.split(","))
                            .map(String::trim)
                            .filter(s -> !s.isEmpty())
                            .toList();
                }
                proj.put("technologies", techs);

                String url = extractStringOrNull(map, "url", "link", "github");
                proj.put("url", url);

                projects.add(proj);
            }
        }
        return projects;
    }

    private List<Map<String, Object>> extractExperiences(Map<String, Object> cvMeta) {
        Object rawExps = cvMeta.get("experiences");
        if (!(rawExps instanceof List<?>)) {
            rawExps = cvMeta.get("experience");
        }
        if (!(rawExps instanceof List<?>)) {
            rawExps = cvMeta.get("work_experience");
        }

        if (rawExps instanceof List<?> list && !list.isEmpty()) {
            List<Map<String, Object>> exps = new ArrayList<>();
            for (Object item : list) {
                if (item instanceof Map<?, ?> map) {
                    Map<String, Object> exp = new HashMap<>();
                    String comp = "";
                    if (map.get("company") != null) comp = map.get("company").toString().trim();
                    else if (map.get("company_name") != null) comp = map.get("company_name").toString().trim();
                    exp.put("company", comp);

                    String title = "";
                    if (map.get("title") != null) title = map.get("title").toString().trim();
                    else if (map.get("position") != null) title = map.get("position").toString().trim();
                    else if (map.get("role") != null) title = map.get("role").toString().trim();
                    exp.put("title", title);

                    StringBuilder descBuilder = new StringBuilder();
                    if (map.get("description") != null) {
                        descBuilder.append(map.get("description").toString().trim());
                    }
                    if (map.get("responsibilities") != null) {
                        String resp = map.get("responsibilities").toString().trim();
                        if (!resp.isBlank() && !descBuilder.toString().contains(resp)) {
                            if (descBuilder.length() > 0) descBuilder.append("\n");
                            descBuilder.append("Responsibilities: ").append(resp);
                        }
                    }
                    if (map.get("achievements") != null) {
                        String ach = map.get("achievements").toString().trim();
                        if (!ach.isBlank() && !descBuilder.toString().contains(ach)) {
                            if (descBuilder.length() > 0) descBuilder.append("\n");
                            descBuilder.append("Achievements: ").append(ach);
                        }
                    }
                    exp.put("description", descBuilder.toString());

                    String startDate = extractStringOrNull(map, "start_date", "startDate", "started_on");
                    exp.put("start_date", startDate);

                    String endDate = extractStringOrNull(map, "end_date", "endDate", "ended_on");
                    exp.put("end_date", endDate);

                    List<String> skillsUsed = new ArrayList<>();
                    Object rawSkills = map.get("skills_used");
                    if (rawSkills == null) rawSkills = map.get("technologies");
                    if (rawSkills instanceof List<?> sList) {
                        skillsUsed = sList.stream().filter(Objects::nonNull).map(Object::toString).toList();
                    }
                    exp.put("skills_used", skillsUsed);

                    exps.add(exp);
                }
            }
            if (!exps.isEmpty()) {
                return exps;
            }
        }

        // Kinh nghiệm chỉ được lấy từ CV, nếu CV không có thì để trống (không lấy từ candidate profile)
        return Collections.emptyList();
    }

    private List<Map<String, Object>> extractEducations(Map<String, Object> cvMeta, UUID candidateId) {
        Object rawEdu = cvMeta.get("educations");
        if (rawEdu instanceof List<?> list && !list.isEmpty()) {
            List<Map<String, Object>> edus = new ArrayList<>();
            for (Object item : list) {
                if (item instanceof Map<?, ?> map) {
                    Map<String, Object> edu = new HashMap<>();
                    edu.put("institution", map.get("institution") != null ? map.get("institution").toString() : "");
                    edu.put("degree", extractStringOrNull(map, "degree"));
                    edu.put("field", extractStringOrNull(map, "field_of_study", "field"));
                    edu.put("start_date", extractStringOrNull(map, "start_date", "startDate"));
                    edu.put("end_date", extractStringOrNull(map, "end_date", "endDate"));
                    edu.put("gpa", extractStringOrNull(map, "gpa"));
                    edus.add(edu);
                }
            }
            if (!edus.isEmpty()) return edus;
        }

        return educationRepository.findByCandidateIdOrderByStartedOnDesc(candidateId).stream()
                .map(ed -> {
                    Map<String, Object> map = new HashMap<>();
                    map.put("degree", ed.getDegree() != null && !ed.getDegree().isBlank() ? ed.getDegree() : null);
                    map.put("institution", ed.getInstitution() != null ? ed.getInstitution() : "");
                    map.put("field", ed.getFieldOfStudy() != null && !ed.getFieldOfStudy().isBlank() ? ed.getFieldOfStudy() : null);
                    map.put("start_date", ed.getStartedOn() != null ? ed.getStartedOn().toString() : null);
                    map.put("end_date", ed.getEndedOn() != null ? ed.getEndedOn().toString() : null);
                    map.put("gpa", null);
                    return map;
                })
                .collect(Collectors.toList());
    }

    private List<String> extractCertifications(Map<String, Object> cvMeta, UUID candidateId) {
        Object rawCerts = cvMeta.get("certifications");
        if (rawCerts == null) rawCerts = cvMeta.get("certificates");
        if (rawCerts instanceof List<?> list && !list.isEmpty()) {
            List<String> certs = new ArrayList<>();
            for (Object item : list) {
                if (item instanceof Map<?, ?> map) {
                    if (map.get("name") != null) certs.add(map.get("name").toString());
                } else if (item != null) {
                    certs.add(item.toString());
                }
            }
            if (!certs.isEmpty()) return certs;
        }

        return certificateRepository.findByCandidateIdOrderByIssuedOnDesc(candidateId).stream()
                .map(c -> c.getName())
                .collect(Collectors.toList());
    }
}
