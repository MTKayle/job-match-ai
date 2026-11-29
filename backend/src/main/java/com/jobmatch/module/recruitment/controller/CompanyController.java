package com.jobmatch.module.recruitment.controller;

import com.jobmatch.core.security.UserPrincipal;
import com.jobmatch.module.recruitment.dto.CompanyRequest;
import com.jobmatch.module.recruitment.dto.CompanyResponse;
import com.jobmatch.module.recruitment.service.RecruitmentService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@Tag(name = "Companies", description = "Company management endpoints")
@RestController
@RequestMapping("/api/v1/companies")
@RequiredArgsConstructor
public class CompanyController {

    private final RecruitmentService recruitmentService;

    @Operation(summary = "Create a new company")
    @PostMapping
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('RECRUITER')")
    public ResponseEntity<CompanyResponse> createCompany(@Valid @RequestBody CompanyRequest request) {
        CompanyResponse response = recruitmentService.createCompany(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @Operation(summary = "List all companies")
    @GetMapping
    public ResponseEntity<List<CompanyResponse>> listCompanies() {
        return ResponseEntity.ok(recruitmentService.listCompanies());
    }

    @Operation(summary = "Get a company by ID")
    @GetMapping("/{id}")
    public ResponseEntity<CompanyResponse> getCompany(@PathVariable("id") UUID companyId) {
        return ResponseEntity.ok(recruitmentService.getCompany(companyId));
    }

    @Operation(summary = "Update a company owned by current recruiter")
    @PutMapping("/{id}")
    @SecurityRequirement(name = "BearerAuth")
    @PreAuthorize("hasRole('RECRUITER')")
    public ResponseEntity<CompanyResponse> updateCompany(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID companyId,
            @Valid @RequestBody CompanyRequest request
    ) {
        return ResponseEntity.ok(recruitmentService.updateCompany(principal.getId(), companyId, request));
    }
}
