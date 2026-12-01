package com.jobmatch.module.candidate;

import com.jobmatch.core.exception.ConflictException;
import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.auth.entity.UserRole;
import com.jobmatch.module.candidate.dto.CandidateProfileRequest;
import com.jobmatch.module.candidate.dto.CandidateProfileResponse;
import com.jobmatch.module.candidate.dto.CvResponse;
import com.jobmatch.module.candidate.dto.ExperienceRequest;
import com.jobmatch.module.candidate.dto.ExperienceResponse;
import com.jobmatch.module.candidate.dto.SkillRequest;
import com.jobmatch.module.candidate.dto.SkillResponse;
import com.jobmatch.module.candidate.entity.CV;
import com.jobmatch.module.candidate.entity.CvStatus;
import com.jobmatch.module.candidate.entity.CandidateProfile;
import com.jobmatch.module.candidate.entity.CandidateSkill;
import com.jobmatch.module.candidate.entity.Experience;
import com.jobmatch.module.candidate.repository.CVRepository;
import com.jobmatch.module.candidate.repository.CandidateProfileRepository;
import com.jobmatch.module.candidate.repository.CandidateSkillRepository;
import com.jobmatch.module.candidate.repository.CertificateRepository;
import com.jobmatch.module.candidate.repository.EducationRepository;
import com.jobmatch.module.candidate.repository.ExperienceRepository;
import com.jobmatch.module.candidate.repository.LanguageRepository;
import com.jobmatch.module.candidate.service.CandidateService;
import com.jobmatch.module.candidate.service.StorageService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;

import java.io.IOException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CandidateServiceTest {

    @Mock
    private CandidateProfileRepository profileRepository;

    @Mock
    private CVRepository cvRepository;

    @Mock
    private ExperienceRepository experienceRepository;

    @Mock
    private EducationRepository educationRepository;

    @Mock
    private CandidateSkillRepository skillRepository;

    @Mock
    private CertificateRepository certificateRepository;

    @Mock
    private LanguageRepository languageRepository;

    @Mock
    private StorageService storageService;

    @Mock
    private com.jobmatch.core.client.AiServiceClient aiServiceClient;

    @Mock
    private com.jobmatch.core.event.EventPublisher eventPublisher;

    @Mock
    private com.jobmatch.module.application.repository.MatchResultRepository matchResultRepository;

    @InjectMocks
    private CandidateService candidateService;

    private UUID userId;
    private UUID candidateId;
    private User user;
    private CandidateProfile profile;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        candidateId = UUID.randomUUID();
        user = User.builder()
                .id(userId)
                .email("candidate@example.com")
                .fullName("Jane Doe")
                .role(UserRole.CANDIDATE)
                .build();

        profile = CandidateProfile.builder()
                .id(candidateId)
                .user(user)
                .headline("Software Engineer")
                .location("Hanoi")
                .summary("Passionate developer")
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
    }

    @Test
    @DisplayName("getProfile: returns profile details")
    void getProfile_Success() {
        when(profileRepository.findByUserId(userId)).thenReturn(Optional.of(profile));

        CandidateProfileResponse response = candidateService.getProfile(userId);

        assertThat(response).isNotNull();
        assertThat(response.getHeadline()).isEqualTo("Software Engineer");
        assertThat(response.getLocation()).isEqualTo("Hanoi");
    }

    @Test
    @DisplayName("updateProfile: updates profile information")
    void updateProfile_Success() {
        CandidateProfileRequest request = CandidateProfileRequest.builder()
                .headline("Senior Backend Engineer")
                .location("Ho Chi Minh City")
                .summary("Updated summary")
                .build();

        when(profileRepository.findByUserId(userId)).thenReturn(Optional.of(profile));
        when(profileRepository.save(any(CandidateProfile.class))).thenReturn(profile);

        CandidateProfileResponse response = candidateService.updateProfile(userId, request);

        assertThat(response).isNotNull();
        verify(profileRepository).save(profile);
        assertThat(profile.getHeadline()).isEqualTo("Senior Backend Engineer");
    }

    @Test
    @DisplayName("uploadCv: successfully stores CV and sets ACTIVE if first CV")
    void uploadCv_Success() throws IOException {
        MockMultipartFile file = new MockMultipartFile(
                "file", "resume.pdf", "application/pdf", "dummy pdf content".getBytes()
        );

        when(profileRepository.findByUserId(userId)).thenReturn(Optional.of(profile));
        when(storageService.store(file, candidateId)).thenReturn("cvs/" + candidateId + "/resume.pdf");
        when(cvRepository.countByCandidateId(candidateId)).thenReturn(0);

        CV savedCv = CV.builder()
                .id(UUID.randomUUID())
                .candidate(profile)
                .objectKey("cvs/" + candidateId + "/resume.pdf")
                .originalFilename("resume.pdf")
                .contentType("application/pdf")
                .version(1)
                .status(CvStatus.ACTIVE)
                .aiProcessingStatus("PENDING")
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        when(cvRepository.save(any(CV.class))).thenReturn(savedCv);

        CvResponse response = candidateService.uploadCv(userId, file);

        assertThat(response).isNotNull();
        assertThat(response.getStatus()).isEqualTo(CvStatus.ACTIVE);
        assertThat(response.getVersion()).isEqualTo(1);
        verify(storageService).store(file, candidateId);
        verify(cvRepository).save(any(CV.class));
        verify(eventPublisher).publishCvUploaded(any(com.jobmatch.core.event.CvUploadedEvent.class));
    }

    @Test
    @DisplayName("deleteCv: successful delete when not used in applications")
    void deleteCv_Success() {
        UUID cvId = UUID.randomUUID();
        CV cv = CV.builder()
                .id(cvId)
                .candidate(profile)
                .objectKey("cvs/" + candidateId + "/cv.pdf")
                .build();

        when(profileRepository.findByUserId(userId)).thenReturn(Optional.of(profile));
        when(cvRepository.findByIdAndCandidateId(cvId, candidateId)).thenReturn(Optional.of(cv));
        when(cvRepository.countApplicationsUsingCv(cvId)).thenReturn(0L);

        candidateService.deleteCv(userId, cvId);

        verify(storageService).delete("cvs/" + candidateId + "/cv.pdf");
        verify(cvRepository).delete(cv);
    }

    @Test
    @DisplayName("deleteCv: throws 409 Conflict when CV is linked to applications")
    void deleteCv_ConflictWhenUsedInApplications() {
        UUID cvId = UUID.randomUUID();
        CV cv = CV.builder()
                .id(cvId)
                .candidate(profile)
                .objectKey("cvs/" + candidateId + "/cv.pdf")
                .build();

        when(profileRepository.findByUserId(userId)).thenReturn(Optional.of(profile));
        when(cvRepository.findByIdAndCandidateId(cvId, candidateId)).thenReturn(Optional.of(cv));
        when(cvRepository.countApplicationsUsingCv(cvId)).thenReturn(2L);

        assertThatThrownBy(() -> candidateService.deleteCv(userId, cvId))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("submitted job application");

        verify(storageService, never()).delete(any());
        verify(cvRepository, never()).delete(any());
    }

    @Test
    @DisplayName("activateCv: sets status to ACTIVE and resets other CVs")
    void activateCv_Success() {
        UUID cvId = UUID.randomUUID();
        CV cv = CV.builder()
                .id(cvId)
                .candidate(profile)
                .status(CvStatus.UPLOADED)
                .build();

        when(profileRepository.findByUserId(userId)).thenReturn(Optional.of(profile));
        when(cvRepository.findByIdAndCandidateId(cvId, candidateId)).thenReturn(Optional.of(cv));
        when(cvRepository.save(any(CV.class))).thenReturn(cv);

        CvResponse response = candidateService.activateCv(userId, cvId);

        verify(cvRepository).updateOtherStatuses(candidateId, cvId, CvStatus.UPLOADED);
        assertThat(cv.getStatus()).isEqualTo(CvStatus.ACTIVE);
    }

    @Test
    @DisplayName("addSkill: successful addition")
    void addSkill_Success() {
        SkillRequest request = SkillRequest.builder()
                .name("Java")
                .proficiency("EXPERT")
                .yearsExperience(5)
                .build();

        when(profileRepository.findByUserId(userId)).thenReturn(Optional.of(profile));
        when(skillRepository.existsByCandidateIdAndNameIgnoreCase(candidateId, "Java")).thenReturn(false);

        CandidateSkill savedSkill = CandidateSkill.builder()
                .id(UUID.randomUUID())
                .candidate(profile)
                .name("Java")
                .proficiency("EXPERT")
                .yearsExperience(5)
                .build();

        when(skillRepository.save(any(CandidateSkill.class))).thenReturn(savedSkill);

        SkillResponse response = candidateService.addSkill(userId, request);

        assertThat(response).isNotNull();
        assertThat(response.getName()).isEqualTo("Java");
        assertThat(response.getYearsExperience()).isEqualTo(5);
    }

    @Test
    @DisplayName("addSkill: duplicate skill throws ConflictException")
    void addSkill_DuplicateThrowsConflict() {
        SkillRequest request = SkillRequest.builder()
                .name("Java")
                .proficiency("EXPERT")
                .yearsExperience(5)
                .build();

        when(profileRepository.findByUserId(userId)).thenReturn(Optional.of(profile));
        when(skillRepository.existsByCandidateIdAndNameIgnoreCase(candidateId, "Java")).thenReturn(true);

        assertThatThrownBy(() -> candidateService.addSkill(userId, request))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("already added");

        verify(skillRepository, never()).save(any());
    }

    @Test
    @DisplayName("addExperience: adds experience and calculates years")
    void addExperience_Success() {
        ExperienceRequest request = ExperienceRequest.builder()
                .companyName("Tech Corp")
                .title("Backend Dev")
                .startedOn(LocalDate.of(2022, 1, 1))
                .endedOn(LocalDate.of(2024, 1, 1))
                .description("Built microservices")
                .build();

        when(profileRepository.findByUserId(userId)).thenReturn(Optional.of(profile));

        Experience savedExp = Experience.builder()
                .id(UUID.randomUUID())
                .candidate(profile)
                .companyName("Tech Corp")
                .title("Backend Dev")
                .startedOn(LocalDate.of(2022, 1, 1))
                .endedOn(LocalDate.of(2024, 1, 1))
                .description("Built microservices")
                .build();

        when(experienceRepository.save(any(Experience.class))).thenReturn(savedExp);

        ExperienceResponse response = candidateService.addExperience(userId, request);

        assertThat(response).isNotNull();
        assertThat(response.getCompanyName()).isEqualTo("Tech Corp");
        assertThat(response.getYears()).isEqualTo(2.0);
    }

    @Test
    @DisplayName("uploadCv with metadata: persists metadata JSON and extracts fileSize")
    void uploadCv_WithMetadata_PersistsMetadataAndFileSize() throws IOException {
        MockMultipartFile file = new MockMultipartFile(
                "file", "studio_cv.pdf", "application/pdf", new byte[2048]
        );
        String meta = "{\"studio\":{\"templateId\":\"it-tech-modern\",\"accentColor\":\"#18181b\",\"cvTitle\":\"CV Tech Lead\"}}";

        when(profileRepository.findByUserId(userId)).thenReturn(Optional.of(profile));
        when(storageService.store(file, candidateId)).thenReturn("cvs/" + candidateId + "/studio_cv.pdf");
        when(cvRepository.countByCandidateId(candidateId)).thenReturn(1);
        when(cvRepository.save(any(CV.class))).thenAnswer(inv -> {
            CV arg = inv.getArgument(0);
            arg.setId(UUID.randomUUID());
            return arg;
        });

        CvResponse response = candidateService.uploadCv(userId, file, meta);

        assertThat(response).isNotNull();
        assertThat(response.getFileSize()).isEqualTo(2048L);
        assertThat(response.getMetadata()).contains("it-tech-modern");
        assertThat(response.getMetadata()).contains("CV Tech Lead");
        verify(eventPublisher).publishCvUploaded(any(com.jobmatch.core.event.CvUploadedEvent.class));
    }

    @Test
    @DisplayName("updateCv: replaces file, increments version, merges metadata and keeps ACTIVE status")
    void updateCv_Success() throws IOException {
        UUID cvId = UUID.randomUUID();
        CV existing = CV.builder()
                .id(cvId)
                .candidate(profile)
                .objectKey("cvs/" + candidateId + "/old.pdf")
                .originalFilename("old.pdf")
                .contentType("application/pdf")
                .version(1)
                .status(CvStatus.ACTIVE)
                .metadata("{\"studio\":{\"templateId\":\"simple-dung\",\"cvTitle\":\"Old Title\"}}")
                .build();

        MockMultipartFile newFile = new MockMultipartFile(
                "file", "updated.pdf", "application/pdf", new byte[4096]
        );
        String newMeta = "{\"skills\":[\"React\",\"Spring Boot\"],\"studio\":{\"templateId\":\"harvard-classic\",\"cvTitle\":\"Updated Title\"}}";

        when(profileRepository.findByUserId(userId)).thenReturn(Optional.of(profile));
        when(cvRepository.findByIdAndCandidateId(cvId, candidateId)).thenReturn(Optional.of(existing));
        when(storageService.store(newFile, candidateId)).thenReturn("cvs/" + candidateId + "/updated.pdf");
        when(cvRepository.save(any(CV.class))).thenAnswer(inv -> inv.getArgument(0));

        CvResponse response = candidateService.updateCv(userId, cvId, newFile, newMeta);

        assertThat(response.getVersion()).isEqualTo(2);
        assertThat(response.getStatus()).isEqualTo(CvStatus.ACTIVE);
        assertThat(response.getFileSize()).isEqualTo(4096L);
        assertThat(response.getMetadata()).contains("harvard-classic");
        assertThat(response.getMetadata()).contains("Spring Boot");
        verify(storageService).delete("cvs/" + candidateId + "/old.pdf");
        verify(eventPublisher).publishCvUploaded(any(com.jobmatch.core.event.CvUploadedEvent.class));
    }

    @Test
    @DisplayName("renameCv: updates filename and studio cvTitle metadata")
    void renameCv_Success() {
        UUID cvId = UUID.randomUUID();
        CV existing = CV.builder()
                .id(cvId)
                .candidate(profile)
                .objectKey("cvs/" + candidateId + "/old.pdf")
                .originalFilename("old.pdf")
                .status(CvStatus.UPLOADED)
                .metadata("{\"studio\":{\"templateId\":\"simple-dung\",\"cvTitle\":\"Old\"}}")
                .build();

        when(profileRepository.findByUserId(userId)).thenReturn(Optional.of(profile));
        when(cvRepository.findByIdAndCandidateId(cvId, candidateId)).thenReturn(Optional.of(existing));
        when(cvRepository.save(any(CV.class))).thenAnswer(inv -> inv.getArgument(0));

        CvResponse response = candidateService.renameCv(userId, cvId, "CV Backend Senior 2026");

        assertThat(response.getOriginalFilename()).isEqualTo("CV Backend Senior 2026.pdf");
        assertThat(response.getMetadata()).contains("CV Backend Senior 2026");
    }
}
