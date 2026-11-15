package com.jobmatch.module.interview;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.jobmatch.core.security.UserPrincipal;
import com.jobmatch.module.auth.entity.UserRole;
import com.jobmatch.module.interview.controller.InterviewController;
import com.jobmatch.module.interview.dto.CreateInterviewSessionRequest;
import com.jobmatch.module.interview.dto.InterviewLanguage;
import com.jobmatch.module.interview.dto.InterviewMode;
import com.jobmatch.module.interview.dto.InterviewReportResponse;
import com.jobmatch.module.interview.dto.InterviewSessionResponse;
import com.jobmatch.module.interview.dto.InterviewSessionStatus;
import com.jobmatch.module.interview.service.InterviewService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.MethodParameter;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

import java.math.BigDecimal;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class InterviewControllerTest {

    @Mock
    private InterviewService interviewService;

    @InjectMocks
    private InterviewController interviewController;

    private MockMvc mockMvc;
    private UserPrincipal candidatePrincipal;
    private UUID userId;
    private UUID candidateId;
    private UUID jobId;
    private UUID sessionId;
    private ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        candidateId = UUID.randomUUID();
        jobId = UUID.randomUUID();
        sessionId = UUID.randomUUID();
        candidatePrincipal = new UserPrincipal(userId, "candidate@jobmatch.vn", "password", UserRole.CANDIDATE, true);

        mockMvc = MockMvcBuilders.standaloneSetup(interviewController)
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
                        return candidatePrincipal;
                    }
                })
                .build();
    }

    @Test
    @DisplayName("POST /api/v1/interviews/session: creates new session")
    void createSession_returnsCreated() throws Exception {
        CreateInterviewSessionRequest request = new CreateInterviewSessionRequest(
                jobId, null, InterviewMode.TEXT, InterviewLanguage.flexible, 5
        );

        InterviewSessionResponse response = new InterviewSessionResponse(
                sessionId, candidateId, jobId, null,
                InterviewSessionStatus.PENDING, InterviewMode.TEXT, InterviewLanguage.flexible, 5,
                "app-session-token-123", ZonedDateTime.now().plusHours(1),
                null, null, null, ZonedDateTime.now(), ZonedDateTime.now()
        );

        when(interviewService.createSession(eq(userId), any(CreateInterviewSessionRequest.class)))
                .thenReturn(response);

        mockMvc.perform(post("/api/v1/interviews/session")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(sessionId.toString()))
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.sessionToken").value("app-session-token-123"));
    }

    @Test
    @DisplayName("GET /api/v1/interviews/{sessionId}: returns session detail")
    void getSession_returnsOk() throws Exception {
        InterviewSessionResponse response = new InterviewSessionResponse(
                sessionId, candidateId, jobId, null,
                InterviewSessionStatus.ACTIVE, InterviewMode.TEXT, InterviewLanguage.flexible, 5,
                null, null, null, ZonedDateTime.now(), null, ZonedDateTime.now(), ZonedDateTime.now()
        );

        when(interviewService.getSession(userId, sessionId)).thenReturn(response);

        mockMvc.perform(get("/api/v1/interviews/{sessionId}", sessionId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(sessionId.toString()))
                .andExpect(jsonPath("$.status").value("ACTIVE"));
    }

    @Test
    @DisplayName("GET /api/v1/interviews/me: returns page of candidate sessions")
    void getMySessions_returnsOk() {
        InterviewSessionResponse response = new InterviewSessionResponse(
                sessionId, candidateId, jobId, null,
                InterviewSessionStatus.COMPLETED, InterviewMode.TEXT, InterviewLanguage.flexible, 5,
                null, null, new BigDecimal("0.8500"), ZonedDateTime.now().minusHours(1), ZonedDateTime.now(),
                ZonedDateTime.now().minusHours(1), ZonedDateTime.now()
        );

        Pageable pageable = PageRequest.of(0, 10);
        when(interviewService.getMySessions(eq(userId), eq(pageable)))
                .thenReturn(new PageImpl<>(List.of(response)));

        ResponseEntity<Page<InterviewSessionResponse>> res = interviewController.getMySessions(candidatePrincipal, pageable);

        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().getContent()).hasSize(1);
        assertThat(res.getBody().getContent().get(0).id()).isEqualTo(sessionId);
        assertThat(res.getBody().getContent().get(0).status()).isEqualTo(InterviewSessionStatus.COMPLETED);
        verify(interviewService).getMySessions(userId, pageable);
    }

    @Test
    @DisplayName("GET /api/v1/interviews/{sessionId}/report: returns report")
    void getReport_returnsOk() throws Exception {
        InterviewReportResponse report = new InterviewReportResponse(
                sessionId, candidateId, jobId, "Backend Lead",
                InterviewSessionStatus.COMPLETED, new BigDecimal("0.8800"),
                "{\"overall\": 88, \"strengths\": [\"Java\"]}",
                ZonedDateTime.now(), ZonedDateTime.now().minusMinutes(30)
        );

        when(interviewService.getInterviewReport(userId, sessionId)).thenReturn(report);

        mockMvc.perform(get("/api/v1/interviews/{sessionId}/report", sessionId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sessionId").value(sessionId.toString()))
                .andExpect(jsonPath("$.jobTitle").value("Backend Lead"))
                .andExpect(jsonPath("$.overallScore").value(0.88));
    }
}
