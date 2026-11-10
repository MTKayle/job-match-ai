package com.jobmatch.module.recruitment;

import com.jobmatch.core.client.dto.CandidateDeepMatchResult;
import com.jobmatch.core.security.UserPrincipal;
import com.jobmatch.module.application.dto.MatchResultResponse;
import com.jobmatch.module.application.service.ApplicationService;
import com.jobmatch.module.application.service.MatchService;
import com.jobmatch.module.auth.entity.UserRole;
import com.jobmatch.module.recruitment.controller.JobController;
import com.jobmatch.module.recruitment.service.RecruitmentService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class JobControllerTest {

    @Mock
    private RecruitmentService recruitmentService;

    @Mock
    private ApplicationService applicationService;

    @Mock
    private MatchService matchService;

    @InjectMocks
    private JobController jobController;

    private MockMvc mockMvc;
    private UserPrincipal principal;
    private UUID userId;
    private UUID jobId;
    private UUID cvId;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        jobId = UUID.randomUUID();
        cvId = UUID.randomUUID();
        principal = new UserPrincipal(userId, "candidate@jobmatch.vn", "password", UserRole.CANDIDATE, true);

        mockMvc = MockMvcBuilders.standaloneSetup(jobController)
                .setCustomArgumentResolvers(new HandlerMethodArgumentResolver() {
                    @Override
                    public boolean supportsParameter(MethodParameter parameter) {
                        return parameter.hasParameterAnnotation(AuthenticationPrincipal.class);
                    }

                    @Override
                    public Object resolveArgument(MethodParameter parameter,
                                                  ModelAndViewContainer mavContainer,
                                                  NativeWebRequest webRequest,
                                                  WebDataBinderFactory binderFactory) {
                        return principal;
                    }
                })
                .build();
    }

    @Test
    @DisplayName("getMatchResult resolves explicit locale query param 'en'")
    void getMatchResult_explicitLocaleParam_passesResolvedLocale() {
        MatchResultResponse mockResponse = MatchResultResponse.builder()
                .jobId(jobId)
                .candidateId(userId)
                .overallScore(new BigDecimal("0.8500"))
                .explanation("Preview match in English")
                .build();
        when(matchService.getMatchResult(userId, jobId, cvId, false, "en")).thenReturn(mockResponse);

        ResponseEntity<MatchResultResponse> response = jobController.getMatchResult(principal, jobId, cvId, false, "en", "vi");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getExplanation()).isEqualTo("Preview match in English");
        verify(matchService).getMatchResult(userId, jobId, cvId, false, "en");
    }

    @Test
    @DisplayName("getMatchResult falls back to Accept-Language header when locale param is absent")
    void getMatchResult_acceptLanguageHeader_passesResolvedLocale() {
        MatchResultResponse mockResponse = MatchResultResponse.builder()
                .jobId(jobId)
                .candidateId(userId)
                .overallScore(new BigDecimal("0.8500"))
                .build();
        when(matchService.getMatchResult(userId, jobId, null, false, "en")).thenReturn(mockResponse);

        ResponseEntity<MatchResultResponse> response = jobController.getMatchResult(principal, jobId, null, false, null, "en-US,en;q=0.9");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        verify(matchService).getMatchResult(userId, jobId, null, false, "en");
    }

    @Test
    @DisplayName("getCandidateCoaching resolves locale and invokes MatchService")
    void getCandidateCoaching_explicitLocale_passesResolvedLocale() {
        CandidateDeepMatchResult mockCoaching = CandidateDeepMatchResult.builder()
                .jobId(jobId)
                .candidateId(userId)
                .matchScore(new BigDecimal("0.9000"))
                .strengths(List.of("Problem solving"))
                .build();
        when(matchService.getCandidateCoaching(userId, jobId, cvId, false, "en")).thenReturn(mockCoaching);

        ResponseEntity<CandidateDeepMatchResult> response = jobController.getCandidateCoaching(principal, jobId, cvId, false, "en", null);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getStrengths()).containsExactly("Problem solving");
        verify(matchService).getCandidateCoaching(userId, jobId, cvId, false, "en");
    }

    @Test
    @DisplayName("MockMvc: GET /api/v1/jobs/{id}/coaching with Accept-Language header propagates locale to service")
    void mockMvc_getCandidateCoaching_withHeader() throws Exception {
        CandidateDeepMatchResult mockCoaching = CandidateDeepMatchResult.builder()
                .jobId(jobId)
                .candidateId(userId)
                .matchScore(new BigDecimal("0.9000"))
                .strengths(List.of("Microservices architecture"))
                .build();
        when(matchService.getCandidateCoaching(eq(userId), eq(jobId), any(), eq(false), eq("en")))
                .thenReturn(mockCoaching);

        mockMvc.perform(get("/api/v1/jobs/{id}/coaching", jobId)
                        .header(HttpHeaders.ACCEPT_LANGUAGE, "en-US,en;q=0.9"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.strengths[0]").value("Microservices architecture"));

        verify(matchService).getCandidateCoaching(eq(userId), eq(jobId), any(), eq(false), eq("en"));
    }
}
