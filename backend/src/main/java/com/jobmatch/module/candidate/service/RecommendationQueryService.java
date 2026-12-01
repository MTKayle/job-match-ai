package com.jobmatch.module.candidate.service;

import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.candidate.dto.RecommendedJobResponse;
import com.jobmatch.module.candidate.entity.CandidateProfile;
import com.jobmatch.module.candidate.repository.CandidateProfileRepository;
import com.jobmatch.module.candidate.repository.RecommendationQueryRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class RecommendationQueryService {

    private final CandidateProfileRepository profileRepository;
    private final RecommendationQueryRepository recommendationQueryRepository;

    @Transactional(readOnly = true)
    public List<RecommendedJobResponse> getRecommendations(UUID userId, int limit) {
        int safeLimit = Math.max(1, Math.min(limit, 100));
        return getRecommendationsPaged(userId, PageRequest.of(0, safeLimit)).getContent();
    }

    @Transactional(readOnly = true)
    public Page<RecommendedJobResponse> getRecommendationsPaged(UUID userId, Pageable pageable) {
        CandidateProfile profile = profileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("CandidateProfile", "userId", userId));
        int safeSize = Math.max(1, Math.min(pageable.getPageSize(), 100));
        int safePage = Math.max(0, pageable.getPageNumber());
        return recommendationQueryRepository.findRecommendedJobs(
                profile.getId(),
                PageRequest.of(safePage, safeSize)
        );
    }
}
