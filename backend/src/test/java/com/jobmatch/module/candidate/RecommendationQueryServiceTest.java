package com.jobmatch.module.candidate;

import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.candidate.dto.RecommendedJobResponse;
import com.jobmatch.module.candidate.entity.CandidateProfile;
import com.jobmatch.module.candidate.repository.CandidateProfileRepository;
import com.jobmatch.module.candidate.repository.RecommendationQueryRepository;
import com.jobmatch.module.candidate.service.RecommendationQueryService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RecommendationQueryServiceTest {

    @Mock
    private CandidateProfileRepository profileRepository;

    @Mock
    private RecommendationQueryRepository recommendationQueryRepository;

    @InjectMocks
    private RecommendationQueryService recommendationQueryService;

    @Test
    @DisplayName("getRecommendationsPaged queries recommendation_results directly with clamped page size")
    void getRecommendationsPaged_QueriesDirectPg() {
        UUID userId = UUID.randomUUID();
        UUID candId = UUID.randomUUID();
        CandidateProfile profile = CandidateProfile.builder().id(candId).build();
        RecommendedJobResponse item = RecommendedJobResponse.builder()
                .id(UUID.randomUUID())
                .title("Senior Backend Engineer")
                .score(0.89)
                .build();

        when(profileRepository.findByUserId(userId)).thenReturn(Optional.of(profile));
        when(recommendationQueryRepository.findRecommendedJobs(eq(candId), eq(PageRequest.of(0, 100))))
                .thenReturn(new PageImpl<>(List.of(item), PageRequest.of(0, 100), 120));

        Page<RecommendedJobResponse> result =
                recommendationQueryService.getRecommendationsPaged(userId, PageRequest.of(0, 150));

        assertThat(result.getContent()).hasSize(1);
        assertThat(result.getTotalElements()).isEqualTo(120);
        assertThat(result.getContent().get(0).getScore()).isEqualTo(0.89);
        verify(recommendationQueryRepository).findRecommendedJobs(candId, PageRequest.of(0, 100));
    }

    @Test
    @DisplayName("getRecommendationsPaged throws ResourceNotFoundException when profile missing")
    void getRecommendationsPaged_MissingProfile_Throws() {
        UUID userId = UUID.randomUUID();
        when(profileRepository.findByUserId(userId)).thenReturn(Optional.empty());

        assertThatThrownBy(() ->
                recommendationQueryService.getRecommendationsPaged(userId, PageRequest.of(0, 12)))
                .isInstanceOf(ResourceNotFoundException.class);
    }
}
