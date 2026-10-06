package com.jobmatch.module.internal.controller;

import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.candidate.entity.CandidateProfile;
import com.jobmatch.module.candidate.repository.CandidateProfileRepository;
import com.jobmatch.module.candidate.repository.CandidateSkillRepository;
import com.jobmatch.module.candidate.repository.CertificateRepository;
import com.jobmatch.module.candidate.repository.EducationRepository;
import com.jobmatch.module.candidate.repository.ExperienceRepository;
import com.jobmatch.module.candidate.repository.LanguageRepository;
import com.jobmatch.module.internal.dto.CandidateAiContextDto;
import com.jobmatch.module.internal.dto.JobAiContextDto;
import com.jobmatch.module.recruitment.entity.Job;
import com.jobmatch.module.recruitment.repository.JobRepository;
import com.jobmatch.module.recruitment.repository.JobRequirementRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;
import java.util.stream.Collectors;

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
    private final JobRepository jobRepository;
    private final JobRequirementRepository jobRequirementRepository;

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
        Job job = jobRepository.findById(jobId)
                .orElseThrow(() -> new ResourceNotFoundException("Job", "id", jobId));

        return JobAiContextDto.builder()
                .jobId(job.getId())
                .title(job.getTitle())
                .description(job.getDescription())
                .location(job.getLocation())
                .requirements(jobRequirementRepository.findByJobIdOrderByCategoryAscNameAsc(jobId).stream()
                        .map(r -> JobAiContextDto.Requirement.builder()
                                .category(r.getCategory())
                                .name(r.getName())
                                .minimumYears(r.getMinimumYears())
                                .minimumProficiency(r.getMinimumProficiency())
                                .isRequired(r.getIsRequired())
                                .build())
                        .collect(Collectors.toList()))
                .build();
    }
}

