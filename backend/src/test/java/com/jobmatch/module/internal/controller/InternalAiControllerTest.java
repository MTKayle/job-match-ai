package com.jobmatch.module.internal.controller;

import com.jobmatch.module.candidate.entity.CandidateProfile;
import com.jobmatch.module.candidate.repository.*;
import com.jobmatch.core.security.InternalApiAuthenticationFilter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Collections;
import java.util.Optional;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jobmatch.core.exception.GlobalExceptionHandler;
import org.springframework.context.annotation.Import;

@WebMvcTest(
    controllers = InternalAiController.class,
    excludeFilters = @ComponentScan.Filter(type = FilterType.ASSIGNABLE_TYPE, classes = InternalApiAuthenticationFilter.class)
)
@Import(GlobalExceptionHandler.class)
@AutoConfigureMockMvc(addFilters = false)
class InternalAiControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private com.jobmatch.core.security.JwtAuthenticationFilter jwtAuthenticationFilter;

    @MockBean
    private InternalApiAuthenticationFilter internalApiAuthenticationFilter;

    @MockBean
    private CandidateProfileRepository candidateProfileRepository;
    @MockBean
    private ExperienceRepository experienceRepository;
    @MockBean
    private EducationRepository educationRepository;
    @MockBean
    private CandidateSkillRepository candidateSkillRepository;
    @MockBean
    private LanguageRepository languageRepository;
    @MockBean
    private CertificateRepository certificateRepository;
    @MockBean
    private com.jobmatch.module.recruitment.repository.JobRepository jobRepository;
    @MockBean
    private com.jobmatch.module.recruitment.repository.JobRequirementRepository jobRequirementRepository;

    private UUID candidateId;

    @BeforeEach
    void setUp() {
        candidateId = UUID.randomUUID();
        
        CandidateProfile mockProfile = new CandidateProfile();
        mockProfile.setId(candidateId);
        mockProfile.setHeadline("Software Engineer");
        mockProfile.setLocation("Remote");
        
        when(candidateProfileRepository.findById(candidateId)).thenReturn(Optional.of(mockProfile));
        when(experienceRepository.findByCandidateIdOrderByStartedOnDesc(any())).thenReturn(Collections.emptyList());
        when(educationRepository.findByCandidateIdOrderByStartedOnDesc(any())).thenReturn(Collections.emptyList());
        when(candidateSkillRepository.findByCandidateIdOrderByNameAsc(any())).thenReturn(Collections.emptyList());
        when(languageRepository.findByCandidateIdOrderByNameAsc(any())).thenReturn(Collections.emptyList());
        when(certificateRepository.findByCandidateIdOrderByIssuedOnDesc(any())).thenReturn(Collections.emptyList());
    }

    @Test
    void getCandidateAiContext_Success() throws Exception {
        mockMvc.perform(get("/internal/candidates/" + candidateId + "/ai-context"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.candidateId").value(candidateId.toString()))
                .andExpect(jsonPath("$.profile.headline").value("Software Engineer"))
                .andExpect(jsonPath("$.profile.location").value("Remote"));
    }

    @Test
    void getCandidateAiContext_NotFound() throws Exception {
        when(candidateProfileRepository.findById(any())).thenReturn(Optional.empty());

        mockMvc.perform(get("/internal/candidates/" + UUID.randomUUID() + "/ai-context"))
                .andExpect(status().isNotFound());
    }
}
