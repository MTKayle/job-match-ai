package com.jobmatch.module.admin.controller;

import com.jobmatch.core.security.UserPrincipal;
import com.jobmatch.module.admin.dto.*;
import com.jobmatch.module.admin.service.AdminService;
import com.jobmatch.module.application.entity.ApplicationStatus;
import com.jobmatch.module.auth.entity.UserRole;
import com.jobmatch.module.recruitment.entity.JobStatus;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@Tag(name = "Admin", description = "System Administration and Moderation API")
@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
@SecurityRequirement(name = "BearerAuth")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {

    private final AdminService adminService;

    @Operation(summary = "Get system overall metrics & statistics")
    @GetMapping("/stats")
    public ResponseEntity<AdminStatsResponse> getStats(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(adminService.getDashboardStats());
    }

    @Operation(summary = "List users with role, active status, and search filters")
    @GetMapping("/users")
    public ResponseEntity<Page<AdminUserResponse>> listUsers(
            @RequestParam(required = false) UserRole role,
            @RequestParam(required = false) Boolean active,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return ResponseEntity.ok(adminService.listUsers(role, active, search, pageable));
    }

    @Operation(summary = "Get detailed profile of user (Candidate CVs, Skills, Educations or Recruiter Company)")
    @GetMapping("/users/{id}/details")
    public ResponseEntity<AdminUserProfileResponse> getUserProfile(@PathVariable UUID id) {
        return ResponseEntity.ok(adminService.getUserProfile(id));
    }

    @Operation(summary = "Lock or Unlock user account")
    @PutMapping("/users/{id}/status")
    public ResponseEntity<AdminUserResponse> toggleUserStatus(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody UpdateUserStatusRequest request
    ) {
        UUID actorId = principal != null ? principal.getId() : null;
        return ResponseEntity.ok(adminService.toggleUserStatus(actorId, id, request.getActive()));
    }

    @Operation(summary = "Change user role (e.g. promote to Admin)")
    @PutMapping("/users/{id}/role")
    public ResponseEntity<AdminUserResponse> updateUserRole(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody UpdateUserRoleRequest request
    ) {
        UUID actorId = principal != null ? principal.getId() : null;
        return ResponseEntity.ok(adminService.updateUserRole(actorId, id, request.getRole()));
    }

    @Operation(summary = "List all jobs for moderation")
    @GetMapping("/jobs")
    public ResponseEntity<Page<AdminJobResponse>> listJobs(
            @RequestParam(required = false) JobStatus status,
            @RequestParam(required = false) UUID companyId,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return ResponseEntity.ok(adminService.listJobs(status, companyId, search, pageable));
    }

    @Operation(summary = "Get job details and requirements for admin inspection")
    @GetMapping("/jobs/{id}")
    public ResponseEntity<AdminJobDetailResponse> getJobDetail(@PathVariable UUID id) {
        return ResponseEntity.ok(adminService.getJobDetail(id));
    }

    @Operation(summary = "Moderate job status (Publish, Close, or Archive)")
    @PutMapping("/jobs/{id}/status")
    public ResponseEntity<AdminJobResponse> updateJobStatus(
            @PathVariable UUID id,
            @Valid @RequestBody UpdateJobStatusRequest request
    ) {
        return ResponseEntity.ok(adminService.updateJobStatus(id, request.getStatus()));
    }

    @Operation(summary = "Delete job posting")
    @DeleteMapping("/jobs/{id}")
    public ResponseEntity<Void> deleteJob(@PathVariable UUID id) {
        adminService.deleteJob(id);
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "List all applications for moderation")
    @GetMapping("/applications")
    public ResponseEntity<Page<AdminApplicationResponse>> listApplications(
            @RequestParam(required = false) ApplicationStatus status,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return ResponseEntity.ok(adminService.listApplications(status, search, pageable));
    }

    @Operation(summary = "Moderate application status")
    @PutMapping("/applications/{id}/status")
    public ResponseEntity<AdminApplicationResponse> updateApplicationStatus(
            @PathVariable UUID id,
            @Valid @RequestBody UpdateApplicationStatusRequest request
    ) {
        return ResponseEntity.ok(adminService.updateApplicationStatus(id, request.getStatus()));
    }

    @Operation(summary = "Delete an application submission")
    @DeleteMapping("/applications/{id}")
    public ResponseEntity<Void> deleteApplication(@PathVariable UUID id) {
        adminService.deleteApplication(id);
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "List all registered companies")
    @GetMapping("/companies")
    public ResponseEntity<Page<AdminCompanyResponse>> listCompanies(
            @RequestParam(required = false) String search,
            @PageableDefault(size = 20, sort = "name") Pageable pageable
    ) {
        return ResponseEntity.ok(adminService.listCompanies(search, pageable));
    }

    @Operation(summary = "Create partner company")
    @PostMapping("/companies")
    public ResponseEntity<AdminCompanyResponse> createCompany(@Valid @RequestBody CompanyRequest request) {
        return ResponseEntity.ok(adminService.createCompany(request));
    }

    @Operation(summary = "Update partner company")
    @PutMapping("/companies/{id}")
    public ResponseEntity<AdminCompanyResponse> updateCompany(
            @PathVariable UUID id,
            @Valid @RequestBody CompanyRequest request
    ) {
        return ResponseEntity.ok(adminService.updateCompany(id, request));
    }

    @Operation(summary = "Delete company")
    @DeleteMapping("/companies/{id}")
    public ResponseEntity<Void> deleteCompany(@PathVariable UUID id) {
        adminService.deleteCompany(id);
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Get market skills analytics comparing demand vs supply")
    @GetMapping("/analytics/skills")
    public ResponseEntity<List<AdminSkillMarketResponse>> getSkillMarketAnalytics() {
        return ResponseEntity.ok(adminService.getSkillMarketAnalytics());
    }

    @Operation(summary = "Probe live health of all core services and infrastructure")
    @GetMapping("/system/health")
    public ResponseEntity<AdminSystemHealthResponse> getSystemHealth() {
        return ResponseEntity.ok(adminService.getSystemHealth());
    }
}
