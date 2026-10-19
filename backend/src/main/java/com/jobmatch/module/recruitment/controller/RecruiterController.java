package com.jobmatch.module.recruitment.controller;

import com.jobmatch.core.security.UserPrincipal;
import com.jobmatch.module.recruitment.dto.RecruiterProfileRequest;
import com.jobmatch.module.recruitment.dto.RecruiterProfileResponse;
import com.jobmatch.module.recruitment.service.RecruitmentService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Recruiters", description = "Recruiter profile management")
@RestController
@RequestMapping("/api/v1/recruiters/me")
@RequiredArgsConstructor
@SecurityRequirement(name = "BearerAuth")
@PreAuthorize("hasRole('RECRUITER')")
public class RecruiterController {

    private final RecruitmentService recruitmentService;

    @Operation(summary = "Get recruiter profile")
    @GetMapping("/profile")
    public ResponseEntity<RecruiterProfileResponse> getProfile(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(recruitmentService.getRecruiterProfile(principal.getId()));
    }

    @Operation(summary = "Update or create recruiter profile (link to company, set title)")
    @PutMapping("/profile")
    public ResponseEntity<RecruiterProfileResponse> updateProfile(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody RecruiterProfileRequest request
    ) {
        return ResponseEntity.ok(recruitmentService.upsertRecruiterProfile(principal.getId(), request));
    }
}
