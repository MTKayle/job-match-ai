package com.jobmatch.module.application.service;

import com.jobmatch.core.client.AiServiceClient;
import com.jobmatch.core.client.dto.CandidateDeepMatchResult;
import com.jobmatch.core.exception.ForbiddenException;
import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.application.dto.MatchResultResponse;
import com.jobmatch.module.application.entity.MatchResult;
import com.jobmatch.module.application.repository.MatchResultRepository;
import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.auth.repository.UserRepository;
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
    private final CandidateProfileRepository candidateProfileRepository;
    private final JobRepository jobRepository;
    private final RecruiterProfileRepository recruiterProfileRepository;
    private final CVRepository cvRepository;
    private final AiServiceClient aiServiceClient;
    private final UserRepository userRepository;

    @Transactional
    public MatchResultResponse getMatchResult(UUID userId, UUID jobId) {
        return getMatchResult(userId, jobId, false);
    }

    @Transactional
    public MatchResultResponse getMatchResult(UUID userId, UUID jobId, boolean refresh) {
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

        Optional<MatchResult> existingMatch = matchResultRepository.findByCandidateIdAndJobId(candidate.getId(), job.getId());
        if (existingMatch.isPresent()) {
            MatchResult match = existingMatch.get();
            boolean isStale = candidate.getUpdatedAt() != null && (
                    (match.getUpdatedAt() != null && candidate.getUpdatedAt().isAfter(match.getUpdatedAt().toInstant())) ||
                    (match.getUpdatedAt() == null && match.getCreatedAt() != null && candidate.getUpdatedAt().isAfter(match.getCreatedAt().toInstant()))
            );
            // Auto-refresh legacy records that have dummy placeholder explanation, missing skills, zero score, or if requested/stale
            if (refresh || isStale ||
                match.getOverallScore() == null || match.getOverallScore().doubleValue() <= 0.0 ||
                match.getExplanation() == null || match.getExplanation().startsWith("Preliminary match") ||
                match.getMatchedSkills() == null || match.getMatchedSkills().isEmpty()) {
                com.jobmatch.core.client.dto.FastMatchResult fresh = aiServiceClient.getFastMatch(candidate.getId(), job.getId());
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
        com.jobmatch.core.client.dto.FastMatchResult computed = aiServiceClient.getFastMatch(candidate.getId(), job.getId());
        if (computed != null) {
            String explanation = computed.getExplanation();
            if (explanation == null || explanation.isBlank()) {
                explanation = "Preliminary match based on candidate profile and job requirements.";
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

        return matchResultRepository.findByJobIdOrderByOverallScoreDesc(jobId, pageable)
                .map(this::mapToResponse);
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

    @Transactional(readOnly = true)
    public CandidateDeepMatchResult getCandidateCoaching(UUID userId, UUID jobId, UUID cvId, boolean forceRefresh) {
        CandidateProfile candidate = candidateProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Candidate profile not found"));

        if (!jobRepository.existsById(jobId)) {
            throw new ResourceNotFoundException("Job", "id", jobId);
        }

        if (cvId == null) {
            List<CV> cvs = cvRepository.findByCandidateIdOrderByCreatedAtDesc(candidate.getId());
            if (cvs.isEmpty()) {
                throw new ResourceNotFoundException("No CV found for candidate");
            }
            cvId = cvs.get(0).getId();
        } else {
            cvRepository.findByIdAndCandidateId(cvId, candidate.getId())
                    .orElseThrow(() -> new ForbiddenException("You don't have permission to use this CV"));
        }

        return aiServiceClient.computeCandidateDeepMatch(candidate.getId(), cvId, jobId, forceRefresh);
    }
}
