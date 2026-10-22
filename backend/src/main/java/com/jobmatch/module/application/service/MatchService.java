package com.jobmatch.module.application.service;

import com.jobmatch.core.client.AiServiceClient;
import com.jobmatch.core.exception.ForbiddenException;
import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.application.dto.MatchResultResponse;
import com.jobmatch.module.application.entity.MatchResult;
import com.jobmatch.module.application.repository.MatchResultRepository;
import com.jobmatch.module.candidate.entity.CandidateProfile;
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

import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class MatchService {

    private final MatchResultRepository matchResultRepository;
    private final CandidateProfileRepository candidateProfileRepository;
    private final JobRepository jobRepository;
    private final RecruiterProfileRepository recruiterProfileRepository;
    private final AiServiceClient aiServiceClient;

    @Transactional
    public MatchResultResponse getMatchResult(UUID userId, UUID jobId) {
        CandidateProfile candidate = candidateProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Candidate profile not found"));

        Job job = jobRepository.findById(jobId)
                .orElseThrow(() -> new ResourceNotFoundException("Job", "id", jobId));

        Optional<MatchResult> existingMatch = matchResultRepository.findByCandidateIdAndJobId(candidate.getId(), job.getId());
        if (existingMatch.isPresent()) {
            return mapToResponse(existingMatch.get());
        }

        // Call Python AI to compute Fast Match (Fast Match between Candidate Profile and Job)
        com.jobmatch.core.client.dto.FastMatchResult computed = aiServiceClient.getFastMatch(candidate.getId(), job.getId());
        if (computed != null) {
            // Save to DB
            MatchResult newMatch = MatchResult.builder()
                    .candidate(candidate)
                    .job(job)
                    .overallScore(computed.getOverallScore())
                    .skillScore(computed.getSkillScore())
                    .experienceScore(computed.getExperienceScore())
                    .educationScore(computed.getEducationScore())
                    .explanation("Preliminary match based on candidate profile and job requirements.")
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
                .explanation(match.getExplanation())
                .createdAt(match.getCreatedAt())
                .build();
    }
}
