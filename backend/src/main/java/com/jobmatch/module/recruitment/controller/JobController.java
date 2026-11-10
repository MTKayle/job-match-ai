package com.jobmatch.module.recruitment.controller;

import com.jobmatch.core.client.dto.CandidateDeepMatchResult;
import com.jobmatch.core.security.UserPrincipal;
import com.jobmatch.module.application.dto.ApplicationResponse;
import com.jobmatch.module.application.dto.MatchResultResponse;
import com.jobmatch.module.application.service.ApplicationService;
import com.jobmatch.module.application.service.MatchService;
import com.jobmatch.module.recruitment.dto.JobRequest;
import com.jobmatch.module.recruitment.dto.JobRequirementRequest;
import com.jobmatch.module.recruitment.dto.JobRequirementResponse;
import com.jobmatch.module.recruitment.dto.JobResponse;
import com.jobmatch.module.recruitment.service.RecruitmentService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import com.jobmatch.core.util.LocaleResolver;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@Tag(name = "Jobs", description = "Job listing and management endpoints")
@RestController
@RequestMapping("/api/v1/jobs")
@RequiredArgsConstructor
public class JobController {

    private final RecruitmentService recruitmentService;
    private final ApplicationService applicationService;
    private final MatchService matchService;

    // ==========================================
    // PUBLIC ENDPOINTS (no auth required)
    // ==========================================

    @Operation(summary = "List published jobs (public, with pagination and filtering)")
    @GetMapping
    public ResponseEntity<Page<JobResponse>> listPublicJobs(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String location,
            @RequestParam(required = false) UUID companyId,
            @PageableDefault(size = 20, sort = "createdAt") Pageable pageable
    ) {
        return ResponseEntity.ok(recruitmentService.listPublicJobs(keyword, location, companyId, pageable));
    }

    @Operation(summary = "Get a published job by ID (public)")
    @GetMapping("/{id}")
    public ResponseEntity<JobResponse> getPublicJob(@PathVariable("id") UUID jobId) {
        return ResponseEntity.ok(recruitmentService.getPublicJob(jobId));
    }

    @Operation(summary = "Get requirements for a job")
    @GetMapping("/{id}/requirements")
    public ResponseEntity<List<JobRequirementResponse>> listRequirements(@PathVariable("id") UUID jobId) {
        return ResponseEntity.ok(recruitmentService.listRequirements(jobId));
    }

    // ==========================================
    // RECRUITER-ONLY ENDPOINTS
    // ==========================================

    @Operation(summary = "Create a new job (DRAFT)")
    @PostMapping
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('RECRUITER')")
    public ResponseEntity<JobResponse> createJob(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody JobRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(recruitmentService.createJob(principal.getId(), request));
    }

    @Operation(summary = "Update a job (owner only)")
    @PutMapping("/{id}")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('RECRUITER')")
    public ResponseEntity<JobResponse> updateJob(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID jobId,
            @Valid @RequestBody JobRequest request
    ) {
        return ResponseEntity.ok(recruitmentService.updateJob(principal.getId(), jobId, request));
    }

    @Operation(summary = "Publish a job (DRAFT → PUBLISHED). Triggers AI JD processing.")
    @PostMapping("/{id}/publish")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('RECRUITER')")
    public ResponseEntity<JobResponse> publishJob(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID jobId
    ) {
        return ResponseEntity.ok(recruitmentService.publishJob(principal.getId(), jobId));
    }

    @Operation(summary = "Close a job (PUBLISHED → CLOSED)")
    @PostMapping("/{id}/close")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('RECRUITER')")
    public ResponseEntity<JobResponse> closeJob(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID jobId
    ) {
        return ResponseEntity.ok(recruitmentService.closeJob(principal.getId(), jobId));
    }

    @Operation(summary = "List all jobs for the recruiter's company")
    @GetMapping("/my")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('RECRUITER')")
    public ResponseEntity<List<JobResponse>> listMyCompanyJobs(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(recruitmentService.listMyCompanyJobs(principal.getId()));
    }

    @Operation(summary = "List applications for a job (Owner only)")
    @GetMapping("/{id}/applications")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('RECRUITER')")
    public ResponseEntity<Page<ApplicationResponse>> listJobApplications(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID jobId,
            @PageableDefault(size = 20, sort = "createdAt") Pageable pageable
    ) {
        return ResponseEntity.ok(applicationService.listJobApplications(principal.getId(), jobId, pageable));
    }

    @Operation(summary = "Get candidate rankings for a job (Recruiter)")
    @GetMapping("/{id}/candidates/ranking")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('RECRUITER')")
    public ResponseEntity<Page<MatchResultResponse>> getJobCandidatesRanking(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID jobId,
            @PageableDefault(size = 20) Pageable pageable
    ) {
        return ResponseEntity.ok(matchService.getJobCandidatesRanking(principal.getId(), jobId, pageable));
    }

    // ==========================================
    // CANDIDATE ENDPOINTS
    // ==========================================

    @Operation(summary = "Get match result for a job (Candidate)")
    @GetMapping("/{id}/match")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    public ResponseEntity<MatchResultResponse> getMatchResult(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID jobId,
            @RequestParam(name = "cvId", required = false) UUID cvId,
            @RequestParam(name = "refresh", defaultValue = "false") boolean refresh,
            @RequestParam(value = "locale", required = false) String localeParam,
            @RequestHeader(value = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage
    ) {
        String locale = LocaleResolver.resolveLocale(localeParam, acceptLanguage);
        MatchResultResponse response = matchService.getMatchResult(principal.getId(), jobId, cvId, refresh, locale);
        if (response == null) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).build();
        }
        return ResponseEntity.ok(response);
    }

    @Operation(summary = "Get AI Career Coaching & Interview Tips for a job (Candidate B2C Deep Match)")
    @GetMapping("/{id}/coaching")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    public ResponseEntity<CandidateDeepMatchResult> getCandidateCoaching(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID jobId,
            @RequestParam(required = false) UUID cvId,
            @RequestParam(required = false, defaultValue = "false") boolean forceRefresh,
            @RequestParam(value = "locale", required = false) String localeParam,
            @RequestHeader(value = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage
    ) {
        String locale = LocaleResolver.resolveLocale(localeParam, acceptLanguage);
        CandidateDeepMatchResult response = matchService.getCandidateCoaching(principal.getId(), jobId, cvId, forceRefresh, locale);
        if (response == null) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).build();
        }
        return ResponseEntity.ok(response);
    }

    // ==========================================
    // JOB REQUIREMENTS (owner only)
    // ==========================================

    @Operation(summary = "Add a requirement to a job")
    @PostMapping("/{id}/requirements")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('RECRUITER')")
    public ResponseEntity<JobRequirementResponse> addRequirement(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID jobId,
            @Valid @RequestBody JobRequirementRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(recruitmentService.addRequirement(principal.getId(), jobId, request));
    }

    @Operation(summary = "Update a job requirement")
    @PutMapping("/{id}/requirements/{reqId}")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('RECRUITER')")
    public ResponseEntity<JobRequirementResponse> updateRequirement(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID jobId,
            @PathVariable("reqId") UUID reqId,
            @Valid @RequestBody JobRequirementRequest request
    ) {
        return ResponseEntity.ok(recruitmentService.updateRequirement(principal.getId(), jobId, reqId, request));
    }

    @Operation(summary = "Delete a job requirement")
    @DeleteMapping("/{id}/requirements/{reqId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('RECRUITER')")
    public void deleteRequirement(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID jobId,
            @PathVariable("reqId") UUID reqId
    ) {
        recruitmentService.deleteRequirement(principal.getId(), jobId, reqId);
    }
}
