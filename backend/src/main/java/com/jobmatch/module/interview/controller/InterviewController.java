package com.jobmatch.module.interview.controller;

import com.jobmatch.core.security.UserPrincipal;
import com.jobmatch.module.interview.dto.InterviewResponse;
import com.jobmatch.module.interview.dto.StartInterviewRequest;
import com.jobmatch.module.interview.dto.SubmitAnswerRequest;
import com.jobmatch.module.interview.service.InterviewService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@Tag(name = "AI Interview Engine", description = "Endpoints for Adaptive AI Mock Interviews (Gemini LLM)")
@RestController
@RequestMapping("/api/v1/interviews")
@RequiredArgsConstructor
public class InterviewController {

    private final InterviewService interviewService;

    @Operation(summary = "Start a new AI Interview session")
    @PostMapping("/start")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasAnyRole('CANDIDATE', 'ADMIN')")
    public ResponseEntity<InterviewResponse> startInterview(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody StartInterviewRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(interviewService.startSession(principal.getId(), request));
    }

    @Operation(summary = "Submit an answer and get AI evaluation + next question")
    @PostMapping("/{sessionId}/answer")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasAnyRole('CANDIDATE', 'ADMIN')")
    public ResponseEntity<InterviewResponse> submitAnswer(
            @PathVariable UUID sessionId,
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody SubmitAnswerRequest request
    ) {
        return ResponseEntity.ok(interviewService.submitAnswer(sessionId, principal.getId(), request));
    }

    @Operation(summary = "Get interview session details and history")
    @GetMapping("/{sessionId}")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<InterviewResponse> getSession(
            @PathVariable UUID sessionId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(interviewService.getSession(sessionId, principal.getId()));
    }

    @Operation(summary = "Get all interview sessions of the current candidate")
    @GetMapping("/me")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasAnyRole('CANDIDATE', 'ADMIN')")
    public ResponseEntity<List<InterviewResponse>> getMySessions(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(interviewService.getCandidateSessions(principal.getId()));
    }
}
