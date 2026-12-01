package com.jobmatch.module.candidate.controller;

import com.jobmatch.core.security.UserPrincipal;
import com.jobmatch.module.candidate.dto.CandidateProfileRequest;
import com.jobmatch.module.candidate.dto.CandidateProfileResponse;
import com.jobmatch.module.candidate.dto.CertificateRequest;
import com.jobmatch.module.candidate.dto.CertificateResponse;
import com.jobmatch.module.candidate.dto.CvResponse;
import com.jobmatch.module.candidate.dto.EducationRequest;
import com.jobmatch.module.candidate.dto.EducationResponse;
import com.jobmatch.module.candidate.dto.ExperienceRequest;
import com.jobmatch.module.candidate.dto.ExperienceResponse;
import com.jobmatch.module.candidate.dto.LanguageRequest;
import com.jobmatch.module.candidate.dto.LanguageResponse;
import com.jobmatch.module.candidate.dto.RecommendedJobResponse;
import com.jobmatch.module.candidate.dto.SkillRequest;
import com.jobmatch.module.candidate.dto.SkillResponse;
import com.jobmatch.module.candidate.service.CandidateService;
import com.jobmatch.module.candidate.service.RecommendationQueryService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Tag(name = "Candidate", description = "Endpoints for candidate profile, CV management, and CV details")
@RestController
@RequestMapping("/api/v1/candidates/me")
@RequiredArgsConstructor
@SecurityRequirement(name = "BearerAuth")
@PreAuthorize("hasRole('CANDIDATE')")
public class CandidateController {

    private final CandidateService candidateService;
    private final RecommendationQueryService recommendationQueryService;

    // ==========================================
    // PROFILE
    // ==========================================

    @Operation(summary = "Get candidate profile")
    @GetMapping("/profile")
    public ResponseEntity<CandidateProfileResponse> getProfile(@AuthenticationPrincipal UserPrincipal principal) {
        CandidateProfileResponse response = candidateService.getProfile(principal.getId());
        return ResponseEntity.ok(response);
    }

    @Operation(summary = "Update candidate profile headline, location, summary")
    @PutMapping("/profile")
    public ResponseEntity<CandidateProfileResponse> updateProfile(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody CandidateProfileRequest request
    ) {
        CandidateProfileResponse response = candidateService.updateProfile(principal.getId(), request);
        return ResponseEntity.ok(response);
    }

    @Operation(summary = "Get recommended jobs for the candidate (direct PostgreSQL read)")
    @GetMapping("/recommendations")
    public ResponseEntity<List<RecommendedJobResponse>> getRecommendations(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(defaultValue = "10") int limit
    ) {
        return ResponseEntity.ok(recommendationQueryService.getRecommendations(principal.getId(), limit));
    }

    @Operation(summary = "Get paginated recommended jobs for the candidate (direct PostgreSQL read)")
    @GetMapping("/recommendations/paged")
    public ResponseEntity<Page<RecommendedJobResponse>> getRecommendationsPaged(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size
    ) {
        return ResponseEntity.ok(
                recommendationQueryService.getRecommendationsPaged(principal.getId(), PageRequest.of(page, size))
        );
    }

    // ==========================================
    // CVS
    // ==========================================

    @Operation(summary = "Upload a CV (PDF only, max 10MB)")
    @PostMapping(value = "/cvs", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<CvResponse> uploadCv(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "metadata", required = false) String metadata
    ) throws IOException {
        CvResponse response = candidateService.uploadCv(principal.getId(), file, metadata);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @Operation(summary = "Update an existing CV file and studio metadata")
    @PutMapping(value = "/cvs/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<CvResponse> updateCv(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID cvId,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "metadata", required = false) String metadata
    ) throws IOException {
        CvResponse response = candidateService.updateCv(principal.getId(), cvId, file, metadata);
        return ResponseEntity.ok(response);
    }

    @Operation(summary = "Rename a CV")
    @PatchMapping("/cvs/{id}/rename")
    public ResponseEntity<CvResponse> renameCv(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID cvId,
            @RequestBody Map<String, String> body
    ) {
        String title = body != null ? body.get("title") : null;
        CvResponse response = candidateService.renameCv(principal.getId(), cvId, title);
        return ResponseEntity.ok(response);
    }

    @Operation(summary = "List all uploaded CVs")
    @GetMapping("/cvs")
    public ResponseEntity<List<CvResponse>> listCvs(@AuthenticationPrincipal UserPrincipal principal) {
        List<CvResponse> response = candidateService.listCvs(principal.getId());
        return ResponseEntity.ok(response);
    }

    @Operation(summary = "Get single CV metadata")
    @GetMapping("/cvs/{id}")
    public ResponseEntity<CvResponse> getCv(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID cvId
    ) {
        CvResponse response = candidateService.getCv(principal.getId(), cvId);
        return ResponseEntity.ok(response);
    }

    @Operation(summary = "Get raw CV PDF file")
    @GetMapping(value = "/cvs/{id}/file", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> getCvFile(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID cvId
    ) {
        CvResponse meta = candidateService.getCv(principal.getId(), cvId);
        byte[] pdfBytes = candidateService.getCvFile(principal.getId(), cvId);
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_PDF);
        headers.setContentDisposition(ContentDisposition.inline()
                .filename(meta.getOriginalFilename())
                .build());
        return new ResponseEntity<>(pdfBytes, headers, HttpStatus.OK);
    }

    @Operation(summary = "Delete CV (Forbidden if CV was used in job applications)")
    @DeleteMapping("/cvs/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteCv(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID cvId
    ) {
        candidateService.deleteCv(principal.getId(), cvId);
    }

    @Operation(summary = "Set CV as ACTIVE default")
    @PutMapping("/cvs/{id}/activate")
    public ResponseEntity<CvResponse> activateCv(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID cvId
    ) {
        CvResponse response = candidateService.activateCv(principal.getId(), cvId);
        return ResponseEntity.ok(response);
    }

    @Operation(summary = "Archive CV")
    @PutMapping("/cvs/{id}/archive")
    public ResponseEntity<CvResponse> archiveCv(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID cvId
    ) {
        CvResponse response = candidateService.archiveCv(principal.getId(), cvId);
        return ResponseEntity.ok(response);
    }

    @Operation(summary = "Get AI processing status of CV")
    @GetMapping("/cvs/{id}/processing-status")
    public ResponseEntity<Map<String, String>> getCvProcessingStatus(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID cvId
    ) {
        CvResponse cv = candidateService.getCv(principal.getId(), cvId);
        return ResponseEntity.ok(Map.of(
                "cvId", cv.getId().toString(),
                "status", cv.getStatus().name(),
                "aiProcessingStatus", cv.getAiProcessingStatus()
        ));
    }

    // ==========================================
    // EXPERIENCES
    // ==========================================

    @Operation(summary = "List candidate work experiences")
    @GetMapping("/experiences")
    public ResponseEntity<List<ExperienceResponse>> getExperiences(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(candidateService.getExperiences(principal.getId()));
    }

    @Operation(summary = "Add work experience")
    @PostMapping("/experiences")
    public ResponseEntity<ExperienceResponse> addExperience(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody ExperienceRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(candidateService.addExperience(principal.getId(), request));
    }

    @Operation(summary = "Update work experience")
    @PutMapping("/experiences/{id}")
    public ResponseEntity<ExperienceResponse> updateExperience(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID id,
            @Valid @RequestBody ExperienceRequest request
    ) {
        return ResponseEntity.ok(candidateService.updateExperience(principal.getId(), id, request));
    }

    @Operation(summary = "Delete work experience")
    @DeleteMapping("/experiences/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteExperience(@AuthenticationPrincipal UserPrincipal principal, @PathVariable("id") UUID id) {
        candidateService.deleteExperience(principal.getId(), id);
    }

    // ==========================================
    // EDUCATIONS
    // ==========================================

    @Operation(summary = "List educations")
    @GetMapping("/educations")
    public ResponseEntity<List<EducationResponse>> getEducations(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(candidateService.getEducations(principal.getId()));
    }

    @Operation(summary = "Add education")
    @PostMapping("/educations")
    public ResponseEntity<EducationResponse> addEducation(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody EducationRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(candidateService.addEducation(principal.getId(), request));
    }

    @Operation(summary = "Update education")
    @PutMapping("/educations/{id}")
    public ResponseEntity<EducationResponse> updateEducation(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID id,
            @Valid @RequestBody EducationRequest request
    ) {
        return ResponseEntity.ok(candidateService.updateEducation(principal.getId(), id, request));
    }

    @Operation(summary = "Delete education")
    @DeleteMapping("/educations/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteEducation(@AuthenticationPrincipal UserPrincipal principal, @PathVariable("id") UUID id) {
        candidateService.deleteEducation(principal.getId(), id);
    }

    // ==========================================
    // SKILLS
    // ==========================================

    @Operation(summary = "List candidate skills")
    @GetMapping("/skills")
    public ResponseEntity<List<SkillResponse>> getSkills(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(candidateService.getSkills(principal.getId()));
    }

    @Operation(summary = "Add skill")
    @PostMapping("/skills")
    public ResponseEntity<SkillResponse> addSkill(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody SkillRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(candidateService.addSkill(principal.getId(), request));
    }

    @Operation(summary = "Update skill")
    @PutMapping("/skills/{id}")
    public ResponseEntity<SkillResponse> updateSkill(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID id,
            @Valid @RequestBody SkillRequest request
    ) {
        return ResponseEntity.ok(candidateService.updateSkill(principal.getId(), id, request));
    }

    @Operation(summary = "Delete skill")
    @DeleteMapping("/skills/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteSkill(@AuthenticationPrincipal UserPrincipal principal, @PathVariable("id") UUID id) {
        candidateService.deleteSkill(principal.getId(), id);
    }

    // ==========================================
    // CERTIFICATES
    // ==========================================

    @Operation(summary = "List certificates")
    @GetMapping("/certificates")
    public ResponseEntity<List<CertificateResponse>> getCertificates(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(candidateService.getCertificates(principal.getId()));
    }

    @Operation(summary = "Add certificate")
    @PostMapping("/certificates")
    public ResponseEntity<CertificateResponse> addCertificate(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody CertificateRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(candidateService.addCertificate(principal.getId(), request));
    }

    @Operation(summary = "Update certificate")
    @PutMapping("/certificates/{id}")
    public ResponseEntity<CertificateResponse> updateCertificate(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID id,
            @Valid @RequestBody CertificateRequest request
    ) {
        return ResponseEntity.ok(candidateService.updateCertificate(principal.getId(), id, request));
    }

    @Operation(summary = "Delete certificate")
    @DeleteMapping("/certificates/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteCertificate(@AuthenticationPrincipal UserPrincipal principal, @PathVariable("id") UUID id) {
        candidateService.deleteCertificate(principal.getId(), id);
    }

    // ==========================================
    // LANGUAGES
    // ==========================================

    @Operation(summary = "List languages")
    @GetMapping("/languages")
    public ResponseEntity<List<LanguageResponse>> getLanguages(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(candidateService.getLanguages(principal.getId()));
    }

    @Operation(summary = "Add language")
    @PostMapping("/languages")
    public ResponseEntity<LanguageResponse> addLanguage(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody LanguageRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(candidateService.addLanguage(principal.getId(), request));
    }

    @Operation(summary = "Update language")
    @PutMapping("/languages/{id}")
    public ResponseEntity<LanguageResponse> updateLanguage(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable("id") UUID id,
            @Valid @RequestBody LanguageRequest request
    ) {
        return ResponseEntity.ok(candidateService.updateLanguage(principal.getId(), id, request));
    }

    @Operation(summary = "Delete language")
    @DeleteMapping("/languages/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteLanguage(@AuthenticationPrincipal UserPrincipal principal, @PathVariable("id") UUID id) {
        candidateService.deleteLanguage(principal.getId(), id);
    }
}
