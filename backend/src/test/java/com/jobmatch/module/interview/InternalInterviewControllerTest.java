package com.jobmatch.module.interview;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.jobmatch.module.interview.controller.InternalInterviewController;
import com.jobmatch.module.interview.dto.InterviewEvaluationCallbackRequest;
import com.jobmatch.module.interview.dto.InterviewSessionStatus;
import com.jobmatch.module.interview.service.InterviewService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class InternalInterviewControllerTest {

    @Mock
    private InterviewService interviewService;

    @InjectMocks
    private InternalInterviewController controller;

    private MockMvc mockMvc;
    private ObjectMapper objectMapper = new ObjectMapper();
    private UUID sessionId;
    private UUID candidateId;
    private UUID jobId;

    @BeforeEach
    void setUp() {
        sessionId = UUID.randomUUID();
        candidateId = UUID.randomUUID();
        jobId = UUID.randomUUID();
        mockMvc = MockMvcBuilders.standaloneSetup(controller).build();
    }

    @Test
    @DisplayName("POST /internal/interview/{sessionId}/evaluation: returns SUCCESS")
    void recordEvaluation_returnsSuccess() throws Exception {
        InterviewEvaluationCallbackRequest request = new InterviewEvaluationCallbackRequest(
                candidateId, jobId, null,
                new BigDecimal("0.8500"),
                "{\"overall\": 85, \"feedback\": \"Good performance\"}"
        );

        mockMvc.perform(post("/internal/interview/{sessionId}/evaluation", sessionId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUCCESS"));

        verify(interviewService).recordEvaluation(eq(sessionId), eq(request));
    }

    @Test
    @DisplayName("POST /internal/interview/{sessionId}/completed: returns SUCCESS")
    void recordCompleted_returnsSuccess() throws Exception {
        InterviewEvaluationCallbackRequest request = new InterviewEvaluationCallbackRequest(
                candidateId, jobId, null,
                new BigDecimal("0.9000"),
                "{\"overall\": 90}"
        );

        mockMvc.perform(post("/internal/interview/{sessionId}/completed", sessionId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUCCESS"));

        verify(interviewService).recordEvaluation(eq(sessionId), eq(request));
    }

    @Test
    @DisplayName("POST /internal/interview/{sessionId}/evaluation: rejects invalid score > 1.0 with 400")
    void recordEvaluation_invalidScore_returnsBadRequest() throws Exception {
        InterviewEvaluationCallbackRequest request = new InterviewEvaluationCallbackRequest(
                candidateId, jobId, null,
                new BigDecimal("1.5000"),
                "{\"overall\": 150}"
        );

        mockMvc.perform(post("/internal/interview/{sessionId}/evaluation", sessionId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("POST /internal/interview/{sessionId}/status: returns SUCCESS")
    void updateStatus_returnsSuccess() throws Exception {
        mockMvc.perform(post("/internal/interview/{sessionId}/status", sessionId)
                        .param("status", "ACTIVE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUCCESS"))
                .andExpect(jsonPath("$.message").value("Status updated to ACTIVE"));

        verify(interviewService).updateStatus(eq(sessionId), eq(InterviewSessionStatus.ACTIVE));
    }
}
