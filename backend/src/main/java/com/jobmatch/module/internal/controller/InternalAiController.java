package com.jobmatch.module.internal.controller;

import com.jobmatch.module.candidate.entity.CandidateProfile;
import com.jobmatch.module.candidate.repository.*;
import com.jobmatch.module.internal.dto.CandidateAiContextDto;
import com.jobmatch.module.internal.dto.JobAiContextDto;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;
import java.util.stream.Collectors;

import com.jobmatch.core.exception.ResourceNotFoundException;

@RestController
@RequestMapping("/internal")
@RequiredArgsConstructor
public class InternalAiController {

    private final CandidateProfileRepository candidateProfileRepository;
    private final ExperienceRepository experienceRepository;
    private final EducationRepository educationRepository;
    private final CandidateSkillRepository candidateSkillRepository;
    private final LanguageRepository languageRepository;
    private final CertificateRepository certificateRepository;

    @GetMapping("/candidates/{candidateId}/ai-context")
    public CandidateAiContextDto getCandidateAiContext(@PathVariable UUID candidateId) {
        CandidateProfile profile = candidateProfileRepository.findById(candidateId)
                .orElseThrow(() -> new ResourceNotFoundException("Candidate not found"));

        return CandidateAiContextDto.builder()
                .candidateId(profile.getId())
                .profile(CandidateAiContextDto.Profile.builder()
                        .headline(profile.getHeadline())
                        .location(profile.getLocation())
                        .summary(profile.getSummary())
                        .build())
                .experiences(experienceRepository.findByCandidateIdOrderByStartedOnDesc(candidateId).stream()
                        .map(e -> CandidateAiContextDto.Experience.builder()
                                .position(e.getTitle())
                                .company(e.getCompanyName())
                                .description(e.getDescription())
                                .build())
                        .collect(Collectors.toList()))
                .education(educationRepository.findByCandidateIdOrderByStartedOnDesc(candidateId).stream()
                        .map(e -> CandidateAiContextDto.Education.builder()
                                .degree(e.getDegree())
                                .field(e.getFieldOfStudy())
                                .institution(e.getInstitution())
                                .build())
                        .collect(Collectors.toList()))
                .skills(candidateSkillRepository.findByCandidateIdOrderByNameAsc(candidateId).stream()
                        .map(s -> CandidateAiContextDto.Skill.builder()
                                .name(s.getName())
                                .proficiency(s.getProficiency())
                                .yearsExperience(s.getYearsExperience())
                                .build())
                        .collect(Collectors.toList()))
                .languages(languageRepository.findByCandidateIdOrderByNameAsc(candidateId).stream()
                        .map(l -> CandidateAiContextDto.Language.builder()
                                .name(l.getName())
                                .proficiency(l.getProficiency())
                                .build())
                        .collect(Collectors.toList()))
                .certificates(certificateRepository.findByCandidateIdOrderByIssuedOnDesc(candidateId).stream()
                        .map(c -> CandidateAiContextDto.Certificate.builder()
                                .name(c.getName())
                                .issuer(c.getIssuer())
                                .build())
                        .collect(Collectors.toList()))
                .build();
    }

    @GetMapping("/jobs/{jobId}/ai-context")
    public JobAiContextDto getJobAiContext(@PathVariable UUID jobId) {
        // Mock implementation for now, as Job entity is not yet fully implemented in Java Core
        // Will be updated in Phase 3
        throw new ResponseStatusException(HttpStatus.NOT_IMPLEMENTED, "Job module not yet available in Java Core");
    }
}
