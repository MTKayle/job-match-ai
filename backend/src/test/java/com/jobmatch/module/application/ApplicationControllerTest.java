package com.jobmatch.module.application;

import com.jobmatch.core.client.dto.RecruiterDeepMatchResult;
import com.jobmatch.core.security.UserPrincipal;
import com.jobmatch.module.application.controller.ApplicationController;
import com.jobmatch.module.application.service.ApplicationService;
import com.jobmatch.module.auth.entity.UserRole;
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

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class ApplicationControllerTest {

    @Mock
    private ApplicationService applicationService;

    @InjectMocks
    private ApplicationController applicationController;

    private MockMvc mockMvc;
    private UserPrincipal recruiterPrincipal;
    private UUID recruiterUserId;
    private UUID applicationId;

    @BeforeEach
    void setUp() {
        recruiterUserId = UUID.randomUUID();
        applicationId = UUID.randomUUID();
        recruiterPrincipal = new UserPrincipal(recruiterUserId, "recruiter@jobmatch.vn", "password", UserRole.RECRUITER, true);

        mockMvc = MockMvcBuilders.standaloneSetup(applicationController)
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
                        return recruiterPrincipal;
                    }
                })
                .build();
    }

    @Test
    @DisplayName("getApplicationScreening resolves explicit locale query param 'en'")
    void getApplicationScreening_explicitLocale_passesResolvedLocale() {
        RecruiterDeepMatchResult mockScreening = RecruiterDeepMatchResult.builder()
                .applicationId(applicationId)
                .hiringRecommendation("YES")
                .technicalFitSummary("Strong engineering skills")
                .build();
        when(applicationService.getApplicationScreening(recruiterUserId, applicationId, false, "en"))
                .thenReturn(mockScreening);

        ResponseEntity<RecruiterDeepMatchResult> response =
                applicationController.getApplicationScreening(recruiterPrincipal, applicationId, false, "en", "vi");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getHiringRecommendation()).isEqualTo("YES");
        verify(applicationService).getApplicationScreening(recruiterUserId, applicationId, false, "en");
    }

    @Test
    @DisplayName("getApplicationScreening falls back to Accept-Language header when param is null")
    void getApplicationScreening_acceptLanguageHeader_passesResolvedLocale() {
        RecruiterDeepMatchResult mockScreening = RecruiterDeepMatchResult.builder()
                .applicationId(applicationId)
                .hiringRecommendation("STRONG_HIRE")
                .build();
        when(applicationService.getApplicationScreening(recruiterUserId, applicationId, false, "en"))
                .thenReturn(mockScreening);

        ResponseEntity<RecruiterDeepMatchResult> response =
                applicationController.getApplicationScreening(recruiterPrincipal, applicationId, false, null, "en-US,en;q=0.9");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        verify(applicationService).getApplicationScreening(recruiterUserId, applicationId, false, "en");
    }

    @Test
    @DisplayName("MockMvc: GET /api/v1/applications/{id}/screening with locale param propagates to service")
    void mockMvc_getApplicationScreening_withParam() throws Exception {
        RecruiterDeepMatchResult mockScreening = RecruiterDeepMatchResult.builder()
                .applicationId(applicationId)
                .hiringRecommendation("YES")
                .technicalFitSummary("Matches Java and Cloud requirements")
                .build();
        when(applicationService.getApplicationScreening(eq(recruiterUserId), eq(applicationId), eq(false), eq("en")))
                .thenReturn(mockScreening);

        mockMvc.perform(get("/api/v1/applications/{id}/screening", applicationId)
                        .param("locale", "en"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hiring_recommendation").value("YES"))
                .andExpect(jsonPath("$.technical_fit_summary").value("Matches Java and Cloud requirements"));

        verify(applicationService).getApplicationScreening(eq(recruiterUserId), eq(applicationId), eq(false), eq("en"));
    }
}
