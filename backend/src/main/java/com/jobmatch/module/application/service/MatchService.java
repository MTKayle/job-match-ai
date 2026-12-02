package com.jobmatch.module.application.service;

import com.jobmatch.core.client.AiServiceClient;
import com.jobmatch.core.client.dto.CandidateDeepMatchResult;
import com.jobmatch.core.exception.ForbiddenException;
import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.application.dto.MatchResultResponse;
import com.jobmatch.module.application.entity.Application;
import com.jobmatch.module.application.entity.ApplicationMatch;
import com.jobmatch.module.application.entity.MatchResult;
import com.jobmatch.module.application.repository.ApplicationMatchRepository;
import com.jobmatch.module.application.repository.ApplicationRepository;
import com.jobmatch.module.application.repository.MatchResultRepository;
import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.auth.repository.UserRepository;
import com.jobmatch.module.billing.entity.QuotaReservation;
import com.jobmatch.module.billing.service.EntitlementService;
import com.jobmatch.module.candidate.entity.CV;
import com.jobmatch.module.candidate.entity.CandidateProfile;
import com.jobmatch.module.candidate.repository.CVRepository;
import com.jobmatch.module.candidate.repository.CandidateProfileRepository;
import com.jobmatch.module.recruitment.entity.Job;
import com.jobmatch.module.recruitment.entity.RecruiterProfile;
import com.jobmatch.module.recruitment.repository.JobRepository;
import com.jobmatch.module.recruitment.repository.RecruiterProfileRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class MatchService {

    private final MatchResultRepository matchResultRepository;
    private final ApplicationRepository applicationRepository;
    private final ApplicationMatchRepository applicationMatchRepository;
    private final CandidateProfileRepository candidateProfileRepository;
    private final JobRepository jobRepository;
    private final RecruiterProfileRepository recruiterProfileRepository;
    private final CVRepository cvRepository;
    private final AiServiceClient aiServiceClient;
    private final UserRepository userRepository;
    private final EntitlementService entitlementService;

    @Transactional
    public MatchResultResponse getMatchResult(UUID userId, UUID jobId) {
        return getMatchResult(userId, jobId, null, false);
    }

    @Transactional
    public MatchResultResponse getMatchResult(UUID userId, UUID jobId, boolean refresh) {
        return getMatchResult(userId, jobId, null, refresh);
    }

    @Transactional
    public MatchResultResponse getMatchResult(UUID userId, UUID jobId, UUID cvId, boolean refresh) {
        return getMatchResult(userId, jobId, cvId, refresh, "vi");
    }

    @Transactional
    public MatchResultResponse getMatchResult(UUID userId, UUID jobId, UUID cvId, boolean refresh, String locale) {
        String effectiveLocale = (locale != null && !locale.isBlank()) ? locale : "vi";
        boolean isEnglish = "en".equalsIgnoreCase(effectiveLocale);

        CandidateProfile candidate = candidateProfileRepository.findByUserId(userId)
                .orElseGet(() -> {
                    User user = userRepository.findById(userId)
                            .orElseThrow(() -> new ResourceNotFoundException("User not found"));
                    CandidateProfile newProfile = CandidateProfile.builder()
                            .user(user)
                            .build();
                    return candidateProfileRepository.save(newProfile);
                });

        Job job = jobRepository.findById(jobId)
                .orElseThrow(() -> new ResourceNotFoundException("Job", "id", jobId));

        // 1. Check if candidate has ALREADY applied for this job
        // User requirement: "thêm check nếu job nào đã ứng tuyển rồi thì không lấy match profile nữa mà sẽ lấy match với cv"
        Optional<Application> existingAppOpt = applicationRepository.findByCandidateIdAndJobId(candidate.getId(), job.getId());
        if (existingAppOpt.isPresent()) {
            Application app = existingAppOpt.get();
            UUID appliedCvId = app.getCv() != null ? app.getCv().getId() : null;
            Optional<ApplicationMatch> appMatchOpt = applicationMatchRepository.findByApplicationId(app.getId());

            String appliedCvFallback = isEnglish
                    ? "Evaluation score from applied CV: " + (app.getCv() != null ? app.getCv().getOriginalFilename() : "CV")
                    : "Điểm đánh giá từ CV ứng tuyển: " + (app.getCv() != null ? app.getCv().getOriginalFilename() : "CV");

            boolean cvChanged = appMatchOpt.isPresent()
                    && appMatchOpt.get().getCv() != null
                    && appliedCvId != null
                    && !appliedCvId.equals(appMatchOpt.get().getCv().getId());

            if (appMatchOpt.isPresent() && !refresh && !cvChanged && appMatchOpt.get().getOverallScore() != null) {
                ApplicationMatch appMatch = appMatchOpt.get();
                String cachedExp = appMatch.getExplanation();
                boolean localeMismatch = cachedExp != null && (
                        (isEnglish && (cachedExp.contains("1. Kỹ năng") || cachedExp.contains("2. Kinh nghiệm")))
                                || (!isEnglish && (cachedExp.contains("1. Technical Skills") || cachedExp.contains("2. Role Experience")))
                );
                com.jobmatch.core.client.dto.FastMatchResult fast = null;
                if (appliedCvId != null && (localeMismatch || appMatch.getMatchedSkills() == null || appMatch.getMatchedSkills().isEmpty() || cachedExp == null)) {
                    fast = aiServiceClient.getFastMatch(candidate.getId(), job.getId(), appliedCvId, effectiveLocale);
                }

                List<String> matched = appMatch.getMatchedSkills() != null && !appMatch.getMatchedSkills().isEmpty()
                        ? appMatch.getMatchedSkills()
                        : (fast != null && fast.getMatchedSkills() != null ? fast.getMatchedSkills() : List.of());
                List<String> missing = appMatch.getMissingSkills() != null && !appMatch.getMissingSkills().isEmpty()
                        ? appMatch.getMissingSkills()
                        : (fast != null && fast.getMissingSkills() != null ? fast.getMissingSkills() : List.of());
                String exp = (localeMismatch && fast != null && fast.getExplanation() != null)
                        ? fast.getExplanation()
                        : (cachedExp != null
                                ? cachedExp
                                : (fast != null && fast.getExplanation() != null ? fast.getExplanation() : appliedCvFallback));

                return MatchResultResponse.builder()
                        .id(appMatch.getId())
                        .candidateId(candidate.getId())
                        .jobId(job.getId())
                        .overallScore(appMatch.getOverallScore())
                        .skillScore(appMatch.getSkillScore())
                        .experienceScore(appMatch.getExperienceScore())
                        .educationScore(appMatch.getEducationScore())
                        .educationStatus(fast != null ? fast.getEducationStatus() : "VERIFIED")
                        .explanation(exp)
                        .matchedSkills(matched)
                        .missingSkills(missing)
                        .createdAt(appMatch.getCreatedAt())
                        .build();
            }

            if (appliedCvId != null) {
                com.jobmatch.core.client.dto.FastMatchResult fresh = aiServiceClient.getFastMatch(candidate.getId(), job.getId(), appliedCvId, effectiveLocale);
                if (fresh != null) {
                    ApplicationMatch appMatch = appMatchOpt.orElseGet(() -> ApplicationMatch.builder()
                            .application(app)
                            .build());
                    appMatch.setCv(app.getCv());
                    appMatch.setOverallScore(fresh.getOverallScore());
                    appMatch.setSkillScore(fresh.getSkillScore());
                    appMatch.setExperienceScore(fresh.getExperienceScore());
                    appMatch.setEducationScore(fresh.getEducationScore());
                    if (fresh.getMatchedSkills() != null) {
                        appMatch.setMatchedSkills(fresh.getMatchedSkills());
                    }
                    if (fresh.getMissingSkills() != null) {
                        appMatch.setMissingSkills(fresh.getMissingSkills());
                    }
                    if (fresh.getExplanation() != null) {
                        appMatch.setExplanation(fresh.getExplanation());
                    }
                    appMatch = applicationMatchRepository.save(appMatch);

                    return MatchResultResponse.builder()
                            .id(appMatch.getId())
                            .candidateId(candidate.getId())
                            .jobId(job.getId())
                            .overallScore(fresh.getOverallScore())
                            .skillScore(fresh.getSkillScore())
                            .experienceScore(fresh.getExperienceScore())
                            .educationScore(fresh.getEducationScore())
                            .educationStatus(fresh.getEducationStatus())
                            .explanation(fresh.getExplanation() != null ? fresh.getExplanation() : appliedCvFallback)
                            .matchedSkills(fresh.getMatchedSkills() != null ? fresh.getMatchedSkills() : List.of())
                            .missingSkills(fresh.getMissingSkills() != null ? fresh.getMissingSkills() : List.of())
                            .createdAt(appMatch.getCreatedAt())
                            .build();
                } else if (appMatchOpt.isPresent()) {
                    ApplicationMatch appMatch = appMatchOpt.get();
                    return MatchResultResponse.builder()
                            .id(appMatch.getId())
                            .candidateId(candidate.getId())
                            .jobId(job.getId())
                            .overallScore(appMatch.getOverallScore())
                            .skillScore(appMatch.getSkillScore())
                            .experienceScore(appMatch.getExperienceScore())
                            .educationScore(appMatch.getEducationScore())
                            .educationStatus("VERIFIED")
                            .explanation(appMatch.getExplanation() != null ? appMatch.getExplanation() : appliedCvFallback)
                            .matchedSkills(appMatch.getMatchedSkills() != null ? appMatch.getMatchedSkills() : List.of())
                            .missingSkills(appMatch.getMissingSkills() != null ? appMatch.getMissingSkills() : List.of())
                            .createdAt(appMatch.getCreatedAt())
                            .build();
                }
            }

            // Fallback for applied job when appliedCvId is null or calculation pending
            String pendingFallback = isEnglish
                    ? "Application submitted; detailed CV evaluation is pending."
                    : "Hồ sơ đã nộp nhưng chưa có kết quả đánh giá chi tiết cho CV.";
            return MatchResultResponse.builder()
                    .candidateId(candidate.getId())
                    .jobId(job.getId())
                    .overallScore(java.math.BigDecimal.ZERO)
                    .skillScore(java.math.BigDecimal.ZERO)
                    .experienceScore(java.math.BigDecimal.ZERO)
                    .educationScore(java.math.BigDecimal.ZERO)
                    .educationStatus("PENDING")
                    .explanation(pendingFallback)
                    .matchedSkills(List.of())
                    .missingSkills(List.of())
                    .createdAt(app.getCreatedAt())
                    .build();
        }

        // 2. Candidate has NOT applied, but cvId is specified (preview match score by specific CV)
        // User requirement: "Nếu ứng viên có 3 bản CV trong kho (CV Java, CV Python, CV React) và muốn chọn thử xem CV nào điểm cao nhất với Job này trước khi ấn nộp"
        if (cvId != null) {
            CV cv = cvRepository.findByIdAndCandidateId(cvId, candidate.getId())
                    .orElseThrow(() -> new ResourceNotFoundException("CV", "id", cvId));

            com.jobmatch.core.client.dto.FastMatchResult preview = aiServiceClient.getFastMatch(candidate.getId(), job.getId(), cv.getId(), effectiveLocale);
            if (preview != null) {
                String previewFallback = isEnglish
                        ? "Preview match for CV: " + cv.getOriginalFilename()
                        : "Điểm xem trước theo CV: " + cv.getOriginalFilename();
                return MatchResultResponse.builder()
                        .candidateId(candidate.getId())
                        .jobId(job.getId())
                        .overallScore(preview.getOverallScore())
                        .skillScore(preview.getSkillScore())
                        .experienceScore(preview.getExperienceScore())
                        .educationScore(preview.getEducationScore())
                        .educationStatus(preview.getEducationStatus())
                        .explanation(preview.getExplanation() != null ? preview.getExplanation() : previewFallback)
                        .matchedSkills(preview.getMatchedSkills() != null ? preview.getMatchedSkills() : List.of())
                        .missingSkills(preview.getMissingSkills() != null ? preview.getMissingSkills() : List.of())
                        .createdAt(java.time.ZonedDateTime.now())
                        .build();
            }
        }

        // 3. Fallback: match based on candidate profile (stored in match_results)
        Optional<MatchResult> existingMatch = matchResultRepository.findByCandidateIdAndJobId(candidate.getId(), job.getId());
        if (existingMatch.isPresent()) {
            MatchResult match = existingMatch.get();
            boolean isStale = candidate.getUpdatedAt() != null && (
                    (match.getUpdatedAt() != null && candidate.getUpdatedAt().isAfter(match.getUpdatedAt().toInstant())) ||
                    (match.getUpdatedAt() == null && match.getCreatedAt() != null && candidate.getUpdatedAt().isAfter(match.getCreatedAt().toInstant()))
            );
            String cachedMatchExp = match.getExplanation();
            boolean profileLocaleMismatch = cachedMatchExp != null && (
                    (isEnglish && (cachedMatchExp.contains("1. Kỹ năng") || cachedMatchExp.contains("2. Kinh nghiệm")))
                            || (!isEnglish && (cachedMatchExp.contains("1. Technical Skills") || cachedMatchExp.contains("2. Role Experience")))
            );
            // Auto-refresh legacy records that have dummy placeholder explanation, missing skills, zero score, locale mismatch, or if requested/stale
            if (refresh || isStale || profileLocaleMismatch ||
                match.getOverallScore() == null || match.getOverallScore().doubleValue() <= 0.0 ||
                cachedMatchExp == null || cachedMatchExp.startsWith("Preliminary match") ||
                match.getMatchedSkills() == null || match.getMatchedSkills().isEmpty()) {
                com.jobmatch.core.client.dto.FastMatchResult fresh = aiServiceClient.getFastMatch(candidate.getId(), job.getId(), null, effectiveLocale);
                if (fresh != null) {
                    match.setOverallScore(fresh.getOverallScore());
                    match.setSkillScore(fresh.getSkillScore());
                    match.setExperienceScore(fresh.getExperienceScore());
                    match.setEducationScore(fresh.getEducationScore());
                    match.setEducationStatus(fresh.getEducationStatus());
                    if (fresh.getExplanation() != null && !fresh.getExplanation().isBlank()) {
                        match.setExplanation(fresh.getExplanation());
                    }
                    if (fresh.getMatchedSkills() != null) {
                        match.setMatchedSkills(fresh.getMatchedSkills());
                    }
                    if (fresh.getMissingSkills() != null) {
                        match.setMissingSkills(fresh.getMissingSkills());
                    }
                    match = matchResultRepository.save(match);
                }
            }
            return mapToResponse(match);
        }

        // Call Python AI to compute Fast Match (Fast Match between Candidate Profile and Job)
        com.jobmatch.core.client.dto.FastMatchResult computed = aiServiceClient.getFastMatch(candidate.getId(), job.getId(), null, effectiveLocale);
        if (computed != null) {
            String explanation = computed.getExplanation();
            if (explanation == null || explanation.isBlank()) {
                explanation = isEnglish
                        ? "Preliminary match based on candidate profile and job requirements."
                        : "Khớp sơ bộ theo hồ sơ ứng viên và yêu cầu công việc.";
            }

            // Save to DB
            MatchResult newMatch = MatchResult.builder()
                    .candidate(candidate)
                    .job(job)
                    .overallScore(computed.getOverallScore())
                    .skillScore(computed.getSkillScore())
                    .experienceScore(computed.getExperienceScore())
                    .educationScore(computed.getEducationScore())
                    .educationStatus(computed.getEducationStatus())
                    .explanation(explanation)
                    .matchedSkills(computed.getMatchedSkills() != null ? computed.getMatchedSkills() : List.of())
                    .missingSkills(computed.getMissingSkills() != null ? computed.getMissingSkills() : List.of())
                    .build();
            newMatch = matchResultRepository.save(newMatch);
            return mapToResponse(newMatch);
        }

        // Degradation case
        return null;
    }

    @Transactional(readOnly = true)
    public Page<MatchResultResponse> getJobCandidatesRanking(UUID userId, UUID jobId, Pageable pageable) {
        RecruiterProfile recruiter = recruiterProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Recruiter profile not found"));

        Job job = jobRepository.findById(jobId)
                .orElseThrow(() -> new ResourceNotFoundException("Job", "id", jobId));

        if (!job.getCompany().getId().equals(recruiter.getCompany().getId())) {
            throw new ForbiddenException("You don't have permission to view this job's ranking");
        }

        // Billing gatekeeper: yêu cầu gói có bật AI_RANKING
        entitlementService.requireFeatureAccess(userId, EntitlementService.FEATURE_AI_RANKING, "RECRUITER_STARTER");

        return matchResultRepository.findByJobIdOrderByOverallScoreDesc(jobId, pageable)
                .map(match -> {
                    // If candidate already applied, prioritize their actual ApplicationMatch
                    Optional<Application> appOpt = applicationRepository.findByCandidateIdAndJobId(match.getCandidate().getId(), jobId);
                    if (appOpt.isPresent()) {
                        Optional<ApplicationMatch> appMatchOpt = applicationMatchRepository.findByApplicationId(appOpt.get().getId());
                        if (appMatchOpt.isPresent()) {
                            ApplicationMatch appMatch = appMatchOpt.get();
                            return MatchResultResponse.builder()
                                    .id(appMatch.getId())
                                    .candidateId(match.getCandidate().getId())
                                    .jobId(jobId)
                                    .overallScore(appMatch.getOverallScore())
                                    .skillScore(appMatch.getSkillScore())
                                    .experienceScore(appMatch.getExperienceScore())
                                    .educationScore(appMatch.getEducationScore())
                                    .educationStatus(match.getEducationStatus())
                                    .explanation(appMatch.getExplanation() != null ? appMatch.getExplanation() : match.getExplanation())
                                    .matchedSkills(appMatch.getMatchedSkills() != null && !appMatch.getMatchedSkills().isEmpty()
                                            ? appMatch.getMatchedSkills()
                                            : (match.getMatchedSkills() != null ? match.getMatchedSkills() : List.of()))
                                    .missingSkills(appMatch.getMissingSkills() != null && !appMatch.getMissingSkills().isEmpty()
                                            ? appMatch.getMissingSkills()
                                            : (match.getMissingSkills() != null ? match.getMissingSkills() : List.of()))
                                    .createdAt(appMatch.getCreatedAt())
                                    .build();
                        }
                    }
                    return mapToResponse(match);
                });
    }

    private MatchResultResponse mapToResponse(MatchResult match) {
        return MatchResultResponse.builder()
                .id(match.getId())
                .candidateId(match.getCandidate().getId())
                .jobId(match.getJob().getId())
                .overallScore(match.getOverallScore())
                .skillScore(match.getSkillScore())
                .experienceScore(match.getExperienceScore())
                .educationScore(match.getEducationScore())
                .educationStatus(match.getEducationStatus())
                .explanation(match.getExplanation())
                .matchedSkills(match.getMatchedSkills() != null ? match.getMatchedSkills() : List.of())
                .missingSkills(match.getMissingSkills() != null ? match.getMissingSkills() : List.of())
                .createdAt(match.getCreatedAt())
                .build();
    }

    @Transactional
    public CandidateDeepMatchResult getCandidateCoaching(UUID userId, UUID jobId, UUID cvId, boolean forceRefresh) {
        return getCandidateCoaching(userId, jobId, cvId, forceRefresh, "vi");
    }

    @Transactional
    public CandidateDeepMatchResult getCandidateCoaching(UUID userId, UUID jobId, UUID cvId, boolean forceRefresh, String locale) {
        CandidateProfile candidate = candidateProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Candidate profile not found"));

        Job job = jobRepository.findById(jobId)
                .orElseThrow(() -> new ResourceNotFoundException("Job", "id", jobId));

        Optional<Application> existingAppOpt = applicationRepository.findByCandidateIdAndJobId(candidate.getId(), job.getId());
        if (existingAppOpt.isPresent() && existingAppOpt.get().getCv() != null) {
            cvId = existingAppOpt.get().getCv().getId();
        } else if (cvId == null) {
            List<CV> cvs = cvRepository.findByCandidateIdOrderByCreatedAtDesc(candidate.getId());
            if (cvs.isEmpty()) {
                throw new ResourceNotFoundException("No CV found for candidate");
            }
            cvId = cvs.get(0).getId();
        } else {
            cvRepository.findByIdAndCandidateId(cvId, candidate.getId())
                    .orElseThrow(() -> new ForbiddenException("You don't have permission to use this CV"));
        }

        String effectiveLocale = (locale != null && !locale.isBlank()) ? locale : "vi";
        int jdVersion = job.getVersion() != null ? job.getVersion() : 1;
        boolean hasCached = !forceRefresh && matchResultRepository.existsCachedCandidateInsight(
                candidate.getId(), cvId, jobId, jdVersion, effectiveLocale);

        if (hasCached) {
            return aiServiceClient.computeCandidateDeepMatch(candidate.getId(), cvId, jobId, false, effectiveLocale);
        }

        QuotaReservation res = entitlementService.reserveQuota(
                userId,
                EntitlementService.FEATURE_DEEP_MATCH,
                "deep-match:" + UUID.randomUUID(),
                null,
                "CANDIDATE_FREE"
        );

        CandidateDeepMatchResult result = aiServiceClient.computeCandidateDeepMatch(
                candidate.getId(), cvId, jobId, forceRefresh, effectiveLocale);

        if (res != null && res.getSessionRef() != null) {
            if (result == null || Boolean.TRUE.equals(result.getCached())) {
                entitlementService.refundReservation(res.getSessionRef(), 0, 1);
            } else {
                entitlementService.commitReservation(res.getSessionRef());
            }
        }
        return result;
    }
}
