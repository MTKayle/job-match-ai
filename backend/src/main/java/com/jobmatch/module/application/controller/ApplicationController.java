package com.jobmatch.module.application.controller;

import com.jobmatch.core.client.dto.RecruiterDeepMatchResult;
import com.jobmatch.core.security.UserPrincipal;
import com.jobmatch.module.application.dto.ApplicationRequest;
import com.jobmatch.module.application.dto.ApplicationResponse;
import com.jobmatch.module.application.dto.ApplicationStatusHistoryResponse;
import com.jobmatch.module.application.dto.ApplicationStatusUpdateRequest;
import com.jobmatch.module.application.dto.UpdateApplicationCvRequest;
import com.jobmatch.module.application.service.ApplicationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import com.jobmatch.core.util.LocaleResolver;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

@Tag(name = "Applications", description = "Application submission and management")
@RestController
@RequestMapping("/api/v1/applications")
@RequiredArgsConstructor
public class ApplicationController {

    private final ApplicationService applicationService;

    @Operation(summary = "Apply for a job")
    @PostMapping
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    public ResponseEntity<ApplicationResponse> apply(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody ApplicationRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(applicationService.apply(principal.getId(), request));
    }

    @Operation(summary = "Get my applications (Candidate)")
    @GetMapping("/me")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasAnyRole('CANDIDATE', 'ADMIN')")
    public ResponseEntity<Page<ApplicationResponse>> listCandidateApplications(
            @AuthenticationPrincipal UserPrincipal principal,
            @PageableDefault(size = 20, sort = "createdAt") Pageable pageable
    ) {
        return ResponseEntity.ok(applicationService.listCandidateApplications(principal.getId(), pageable));
    }

    @Operation(summary = "Get all applications submitted to recruiter's company")
    @GetMapping("/company")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('RECRUITER')")
    public ResponseEntity<Page<ApplicationResponse>> listCompanyApplications(
            @AuthenticationPrincipal UserPrincipal principal,
            @PageableDefault(size = 30, sort = "createdAt") Pageable pageable
    ) {
        return ResponseEntity.ok(applicationService.listCompanyApplications(principal.getId(), pageable));
    }

    @Operation(summary = "Get application details (Owner - Candidate or Recruiter)")
    @GetMapping("/{id}")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasAnyRole('CANDIDATE', 'RECRUITER')")
    public ResponseEntity<ApplicationResponse> getApplication(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID id
    ) {
        return ResponseEntity.ok(applicationService.getApplication(principal.getId(), id));
    }

    @Operation(summary = "Get application status history (Owner)")
    @GetMapping("/{id}/history")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasAnyRole('CANDIDATE', 'RECRUITER')")
    public ResponseEntity<List<ApplicationStatusHistoryResponse>> getApplicationHistory(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID id
    ) {
        return ResponseEntity.ok(applicationService.getApplicationHistory(principal.getId(), id));
    }

    @Operation(summary = "Update application status (Recruiter)")
    @PutMapping("/{id}/status")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('RECRUITER')")
    public ResponseEntity<ApplicationResponse> updateStatus(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody ApplicationStatusUpdateRequest request
    ) {
        return ResponseEntity.ok(applicationService.updateStatus(principal.getId(), id, request));
    }

    @Operation(summary = "Update CV for an application (Candidate only, while status is APPLIED)")
    @PutMapping("/{id}/cv")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('CANDIDATE')")
    public ResponseEntity<ApplicationResponse> updateCv(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody UpdateApplicationCvRequest request,
            @RequestParam(value = "locale", required = false) String localeParam,
            @RequestHeader(value = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage
    ) {
        String locale = LocaleResolver.resolveLocale(localeParam, acceptLanguage);
        return ResponseEntity.ok(applicationService.updateCv(principal.getId(), id, request, locale));
    }

    @Operation(summary = "Download or view candidate CV PDF for an application (Recruiter/Admin)")
    @GetMapping(value = "/{applicationId}/cv/file", produces = MediaType.APPLICATION_PDF_VALUE)
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasAnyRole('RECRUITER', 'ADMIN')")
    public ResponseEntity<byte[]> getApplicationCvFile(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID applicationId
    ) {
        ApplicationService.CvFileData fileData = applicationService.getApplicationCvFile(
                principal.getId(), principal.getRole(), applicationId);
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_PDF);
        headers.setContentDisposition(ContentDisposition.inline()
                .filename(fileData.filename(), StandardCharsets.UTF_8)
                .build());
        return new ResponseEntity<>(fileData.content(), headers, HttpStatus.OK);
    }

    @Operation(summary = "Get AI candidate screening & risk assessment (Bar-Raiser B2B Deep Match)")
    @GetMapping("/{id}/screening")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('RECRUITER')")
    public ResponseEntity<RecruiterDeepMatchResult> getApplicationScreening(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID id,
            @RequestParam(required = false, defaultValue = "false") boolean forceRefresh,
            @RequestParam(value = "locale", required = false) String localeParam,
            @RequestHeader(value = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage
    ) {
        String locale = LocaleResolver.resolveLocale(localeParam, acceptLanguage);
        RecruiterDeepMatchResult result = applicationService.getApplicationScreening(principal.getId(), id, forceRefresh, locale);
        if (result == null) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).build();
        }
        return ResponseEntity.ok(result);
    }
}
