package com.jobmatch.module.interview.controller;

import com.jobmatch.core.security.UserPrincipal;
import com.jobmatch.module.interview.dto.CreateInterviewSessionRequest;
import com.jobmatch.module.interview.dto.InterviewReportResponse;
import com.jobmatch.module.interview.dto.InterviewSessionResponse;
import com.jobmatch.module.interview.service.InterviewService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

/**
 * REST controller for candidate AI interview sessions.
 */
@Tag(name = "Interviews", description = "AI Interview Session management")
@RestController
@RequestMapping("/api/v1/interviews")
@RequiredArgsConstructor
public class InterviewController {

    private final InterviewService interviewService;

    @Operation(summary = "Create or start a new AI interview practice session")
    @PostMapping({"/session", "/practice"})
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    public ResponseEntity<InterviewSessionResponse> createSession(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKeyHeader,
            @Valid @RequestBody CreateInterviewSessionRequest request
    ) {
        // If idempotency key was supplied via header, prioritize or fallback to request body
        CreateInterviewSessionRequest finalRequest = request;
        if (idempotencyKeyHeader != null && !idempotencyKeyHeader.isBlank() && (request.idempotencyKey() == null || request.idempotencyKey().isBlank())) {
            finalRequest = new CreateInterviewSessionRequest(
                    request.jobId(),
                    request.cvId(),
                    request.withoutCv(),
                    idempotencyKeyHeader.trim(),
                    request.mode(),
                    request.language(),
                    request.maxQuestions(),
                    request.voiceProvider()
            );
        }
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(interviewService.createSession(principal.getId(), finalRequest));
    }

    @Operation(summary = "Get an interview session by ID")
    @GetMapping("/{sessionId}")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    public ResponseEntity<InterviewSessionResponse> getSession(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID sessionId
    ) {
        return ResponseEntity.ok(interviewService.getSession(principal.getId(), sessionId));
    }

    @Operation(summary = "Get list of candidate's interview sessions")
    @GetMapping("/me")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    public ResponseEntity<Page<InterviewSessionResponse>> getMySessions(
            @AuthenticationPrincipal UserPrincipal principal,
            @PageableDefault(size = 10) Pageable pageable
    ) {
        return ResponseEntity.ok(interviewService.getMySessions(principal.getId(), pageable));
    }

    @Operation(summary = "Get the final evaluation report of an interview session")
    @GetMapping("/{sessionId}/report")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    public ResponseEntity<InterviewReportResponse> getReport(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID sessionId
    ) {
        return ResponseEntity.ok(interviewService.getInterviewReport(principal.getId(), sessionId));
    }
}
