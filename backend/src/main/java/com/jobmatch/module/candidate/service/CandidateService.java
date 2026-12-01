package com.jobmatch.module.candidate.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.jobmatch.core.client.AiServiceClient;
import com.jobmatch.core.event.CandidateProfileUpdatedEvent;
import com.jobmatch.core.event.CvUploadedEvent;
import com.jobmatch.core.event.EventPublisher;
import com.jobmatch.core.exception.BadRequestException;
import com.jobmatch.core.exception.ConflictException;
import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.auth.repository.UserRepository;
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
import com.jobmatch.module.candidate.dto.SkillRequest;
import com.jobmatch.module.candidate.dto.SkillResponse;
import com.jobmatch.module.recruitment.dto.JobResponse;
import com.jobmatch.module.candidate.entity.CV;
import com.jobmatch.module.candidate.entity.CandidateProfile;
import com.jobmatch.module.candidate.entity.CandidateSkill;
import com.jobmatch.module.candidate.entity.Certificate;
import com.jobmatch.module.candidate.entity.CvStatus;
import com.jobmatch.module.candidate.entity.Education;
import com.jobmatch.module.candidate.entity.Experience;
import com.jobmatch.module.candidate.entity.Language;
import com.jobmatch.module.application.repository.MatchResultRepository;
import com.jobmatch.module.candidate.repository.CVRepository;
import com.jobmatch.module.candidate.repository.CandidateProfileRepository;
import com.jobmatch.module.candidate.repository.CandidateSkillRepository;
import com.jobmatch.module.candidate.repository.CertificateRepository;
import com.jobmatch.module.candidate.repository.EducationRepository;
import com.jobmatch.module.candidate.repository.ExperienceRepository;
import com.jobmatch.module.candidate.repository.LanguageRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class CandidateService {

    private final CandidateProfileRepository profileRepository;
    private final CVRepository cvRepository;
    private final ExperienceRepository experienceRepository;
    private final EducationRepository educationRepository;
    private final CandidateSkillRepository skillRepository;
    private final CertificateRepository certificateRepository;
    private final LanguageRepository languageRepository;
    private final UserRepository userRepository;
    private final StorageService storageService;
    private final AiServiceClient aiServiceClient;
    private final EventPublisher eventPublisher;
    private final MatchResultRepository matchResultRepository;

    // ==========================================
    // PROFILE
    // ==========================================

    @Transactional(readOnly = true)
    public Optional<CandidateProfile> findProfileEntity(UUID userId) {
        return profileRepository.findByUserId(userId);
    }

    @Transactional
    public CandidateProfile getOrCreateProfileEntity(UUID userId) {
        return profileRepository.findByUserId(userId)
                .orElseGet(() -> {
                    User user = userRepository.findById(userId)
                            .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));
                    CandidateProfile newProfile = CandidateProfile.builder()
                            .user(user)
                            .build();
                    return profileRepository.save(newProfile);
                });
    }

    @Transactional
    public CandidateProfileResponse getProfile(UUID userId) {
        CandidateProfile profile = getOrCreateProfileEntity(userId);
        return CandidateProfileResponse.fromEntity(profile);
    }

    @Transactional
    public CandidateProfileResponse updateProfile(UUID userId, CandidateProfileRequest request) {
        CandidateProfile profile = getOrCreateProfileEntity(userId);
        if (request.getHeadline() != null) {
            profile.setHeadline(request.getHeadline());
        }
        if (request.getLocation() != null) {
            profile.setLocation(request.getLocation());
        }
        if (request.getSummary() != null) {
            profile.setSummary(request.getSummary());
        }
        profile = profileRepository.save(profile);

        // J5-3: Publish CandidateProfileUpdatedEvent so AI service can refresh candidate embedding
        publishCandidateProfileUpdatedEvent(profile);

        return CandidateProfileResponse.fromEntity(profile);
    }

    @Transactional(readOnly = true)
    public List<JobResponse> getRecommendations(UUID userId, int limit) {
        CandidateProfile profile = profileRepository.findByUserId(userId)
                .orElseThrow(() -> new ResourceNotFoundException("CandidateProfile", "userId", userId));
        return aiServiceClient.getRecommendations(profile.getId(), limit);
    }

    // ==========================================
    // CVS
    // ==========================================

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    @Transactional
    public CvResponse uploadCv(UUID userId, MultipartFile file) throws IOException {
        return uploadCv(userId, file, null);
    }

    @Transactional
    public CvResponse uploadCv(UUID userId, MultipartFile file, String metadataJson) throws IOException {
        CandidateProfile candidate = getOrCreateProfileEntity(userId);

        String objectKey = storageService.store(file, candidate.getId());
        int existingCount = cvRepository.countByCandidateId(candidate.getId());

        CvStatus initialStatus = existingCount == 0 ? CvStatus.ACTIVE : CvStatus.UPLOADED;
        String mergedMetadata = mergeCvMetadata(null, metadataJson, file.getSize());

        CV cv = CV.builder()
                .candidate(candidate)
                .objectKey(objectKey)
                .originalFilename(file.getOriginalFilename() != null ? file.getOriginalFilename() : "cv.pdf")
                .contentType(file.getContentType() != null ? file.getContentType() : "application/pdf")
                .metadata(mergedMetadata)
                .version(existingCount + 1)
                .status(initialStatus)
                .aiProcessingStatus("PENDING")
                .build();

        cv = cvRepository.save(cv);
        log.info("Uploaded new CV with id: {} for candidate: {}", cv.getId(), candidate.getId());

        // J5-3: Publish CvUploadedEvent — replaces direct aiServiceClient.processCv call
        CvUploadedEvent event = CvUploadedEvent.builder()
                .cvId(cv.getId())
                .candidateId(candidate.getId())
                .objectKey(objectKey)
                .originalFilename(cv.getOriginalFilename())
                .build();
        eventPublisher.publishCvUploaded(event);

        return CvResponse.fromEntity(cv);
    }

    @Transactional
    public CvResponse updateCv(UUID userId, UUID cvId, MultipartFile file, String metadataJson) throws IOException {
        CandidateProfile candidate = getOrCreateProfileEntity(userId);
        CV cv = cvRepository.findByIdAndCandidateId(cvId, candidate.getId())
                .orElseThrow(() -> new ResourceNotFoundException("CV", "id", cvId));

        String newObjectKey = storageService.store(file, candidate.getId());
        String oldObjectKey = cv.getObjectKey();

        cv.setObjectKey(newObjectKey);
        if (file.getOriginalFilename() != null && !file.getOriginalFilename().isBlank()) {
            cv.setOriginalFilename(file.getOriginalFilename());
        }
        if (file.getContentType() != null && !file.getContentType().isBlank()) {
            cv.setContentType(file.getContentType());
        }
        cv.setVersion((cv.getVersion() != null ? cv.getVersion() : 1) + 1);
        cv.setMetadata(mergeCvMetadata(cv.getMetadata(), metadataJson, file.getSize()));
        cv.setAiProcessingStatus("PENDING");

        cv = cvRepository.save(cv);
        if (oldObjectKey != null && !oldObjectKey.equals(newObjectKey)) {
            storageService.delete(oldObjectKey);
        }

        CvUploadedEvent event = CvUploadedEvent.builder()
                .cvId(cv.getId())
                .candidateId(candidate.getId())
                .objectKey(newObjectKey)
                .originalFilename(cv.getOriginalFilename())
                .build();
        eventPublisher.publishCvUploaded(event);

        log.info("Updated CV {} to version {} for candidate {}", cvId, cv.getVersion(), candidate.getId());
        return CvResponse.fromEntity(cv);
    }

    @Transactional
    public CvResponse renameCv(UUID userId, UUID cvId, String newTitle) {
        if (newTitle == null || newTitle.trim().isEmpty()) {
            throw new BadRequestException("CV title must not be blank", "INVALID_CV_TITLE");
        }
        String cleanTitle = newTitle.trim();
        if (cleanTitle.length() > 120) {
            cleanTitle = cleanTitle.substring(0, 120).trim();
        }

        CandidateProfile candidate = getOrCreateProfileEntity(userId);
        CV cv = cvRepository.findByIdAndCandidateId(cvId, candidate.getId())
                .orElseThrow(() -> new ResourceNotFoundException("CV", "id", cvId));

        String safeFilename = cleanTitle.replaceAll("[\\\\/:*?\"<>|]+", "_") + ".pdf";
        cv.setOriginalFilename(safeFilename);

        try {
            ObjectNode root = parseObjectNode(cv.getMetadata());
            root.put("cv_title", cleanTitle);
            JsonNode studioNode = root.get("studio");
            if (studioNode instanceof ObjectNode studioObj) {
                studioObj.put("cvTitle", cleanTitle);
            }
            cv.setMetadata(OBJECT_MAPPER.writeValueAsString(root));
        } catch (Exception e) {
            log.warn("Failed to update metadata title for CV {}: {}", cvId, e.getMessage());
        }

        cv = cvRepository.save(cv);
        log.info("Renamed CV {} to '{}' for candidate {}", cvId, cleanTitle, candidate.getId());
        return CvResponse.fromEntity(cv);
    }

    private String mergeCvMetadata(String existingJson, String incomingJson, long fileSize) {
        try {
            ObjectNode merged = parseObjectNode(existingJson);
            if (incomingJson != null && !incomingJson.isBlank()) {
                JsonNode incomingNode = OBJECT_MAPPER.readTree(incomingJson);
                if (incomingNode instanceof ObjectNode incomingObj) {
                    incomingObj.fields().forEachRemaining(entry -> merged.set(entry.getKey(), entry.getValue()));
                }
            }
            merged.put("file_size", fileSize);
            return OBJECT_MAPPER.writeValueAsString(merged);
        } catch (Exception e) {
            log.warn("Failed to parse CV metadata JSON, keeping safe fallback: {}", e.getMessage());
            ObjectNode fallback = parseObjectNode(existingJson);
            fallback.put("file_size", fileSize);
            try {
                return OBJECT_MAPPER.writeValueAsString(fallback);
            } catch (Exception ignored) {
                return "{\"file_size\":" + fileSize + "}";
            }
        }
    }

    private ObjectNode parseObjectNode(String rawJson) {
        if (rawJson != null && !rawJson.isBlank()) {
            try {
                JsonNode node = OBJECT_MAPPER.readTree(rawJson);
                if (node instanceof ObjectNode obj) {
                    return obj.deepCopy();
                }
            } catch (Exception ignored) {
                // Fall back to empty object
            }
        }
        return OBJECT_MAPPER.createObjectNode();
    }

    @Transactional(readOnly = true)
    public List<CvResponse> listCvs(UUID userId) {
        return findProfileEntity(userId)
                .map(candidate -> cvRepository.findByCandidateIdOrderByCreatedAtDesc(candidate.getId())
                        .stream()
                        .map(CvResponse::fromEntity)
                        .toList())
                .orElseGet(List::of);
    }

    @Transactional(readOnly = true)
    public CvResponse getCv(UUID userId, UUID cvId) {
        CandidateProfile candidate = findProfileEntity(userId)
                .orElseThrow(() -> new ResourceNotFoundException("CV", "id", cvId));
        CV cv = cvRepository.findByIdAndCandidateId(cvId, candidate.getId())
                .orElseThrow(() -> new ResourceNotFoundException("CV", "id", cvId));
        return CvResponse.fromEntity(cv);
    }

    @Transactional(readOnly = true)
    public byte[] getCvFile(UUID userId, UUID cvId) {
        CandidateProfile candidate = findProfileEntity(userId)
                .orElseThrow(() -> new ResourceNotFoundException("CV", "id", cvId));
        CV cv = cvRepository.findByIdAndCandidateId(cvId, candidate.getId())
                .orElseThrow(() -> new ResourceNotFoundException("CV", "id", cvId));
        try {
            return storageService.load(cv.getObjectKey());
        } catch (Exception e) {
            log.error("Failed to load CV file for cvId={}: {}", cvId, e.getMessage());
            throw new ResourceNotFoundException("CV file not found on disk");
        }
    }

    @Transactional
    public void deleteCv(UUID userId, UUID cvId) {
        CandidateProfile candidate = getOrCreateProfileEntity(userId);
        CV cv = cvRepository.findByIdAndCandidateId(cvId, candidate.getId())
                .orElseThrow(() -> new ResourceNotFoundException("CV", "id", cvId));

        // Protection: Cannot delete CV used in submitted job applications
        long applicationCount = cvRepository.countApplicationsUsingCv(cvId);
        if (applicationCount > 0) {
            throw new ConflictException(
                    "Cannot delete CV because it is linked to " + applicationCount + " submitted job application(s). You may archive it instead.",
                    "CV_IN_USE"
            );
        }

        storageService.delete(cv.getObjectKey());
        cvRepository.delete(cv);
        log.info("Deleted CV: {} for candidate: {}", cvId, candidate.getId());
    }

    @Transactional
    public CvResponse activateCv(UUID userId, UUID cvId) {
        CandidateProfile candidate = getOrCreateProfileEntity(userId);
        CV cv = cvRepository.findByIdAndCandidateId(cvId, candidate.getId())
                .orElseThrow(() -> new ResourceNotFoundException("CV", "id", cvId));

        // Reset others to UPLOADED
        cvRepository.updateOtherStatuses(candidate.getId(), cvId, CvStatus.UPLOADED);
        cv.setStatus(CvStatus.ACTIVE);
        cv = cvRepository.save(cv);

        return CvResponse.fromEntity(cv);
    }

    @Transactional
    public CvResponse archiveCv(UUID userId, UUID cvId) {
        CandidateProfile candidate = getOrCreateProfileEntity(userId);
        CV cv = cvRepository.findByIdAndCandidateId(cvId, candidate.getId())
                .orElseThrow(() -> new ResourceNotFoundException("CV", "id", cvId));

        cv.setStatus(CvStatus.ARCHIVED);
        cv = cvRepository.save(cv);
        return CvResponse.fromEntity(cv);
    }

    // ==========================================
    // EXPERIENCES
    // ==========================================

    @Transactional(readOnly = true)
    public List<ExperienceResponse> getExperiences(UUID userId) {
        return findProfileEntity(userId)
                .map(candidate -> experienceRepository.findByCandidateIdOrderByStartedOnDesc(candidate.getId())
                        .stream()
                        .map(ExperienceResponse::fromEntity)
                        .toList())
                .orElseGet(List::of);
    }

    @Transactional
    public ExperienceResponse addExperience(UUID userId, ExperienceRequest request) {
        CandidateProfile candidate = getOrCreateProfileEntity(userId);
        Experience exp = Experience.builder()
                .candidate(candidate)
                .companyName(request.getCompanyName())
                .title(request.getTitle())
                .startedOn(request.getStartedOn())
                .endedOn(request.getEndedOn())
                .description(request.getDescription())
                .build();

        exp = experienceRepository.save(exp);

        // J5-3: Publish CandidateProfileUpdatedEvent — experience affects AI embedding
        publishCandidateProfileUpdatedEvent(candidate);

        return ExperienceResponse.fromEntity(exp);
    }

    @Transactional
    public ExperienceResponse updateExperience(UUID userId, UUID expId, ExperienceRequest request) {
        CandidateProfile candidate = getOrCreateProfileEntity(userId);
        Experience exp = experienceRepository.findByIdAndCandidateId(expId, candidate.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Experience", "id", expId));

        exp.setCompanyName(request.getCompanyName());
        exp.setTitle(request.getTitle());
        exp.setStartedOn(request.getStartedOn());
        exp.setEndedOn(request.getEndedOn());
        exp.setDescription(request.getDescription());

        exp = experienceRepository.save(exp);

        // J5-3: Publish CandidateProfileUpdatedEvent — experience affects AI embedding
        publishCandidateProfileUpdatedEvent(candidate);

        return ExperienceResponse.fromEntity(exp);
    }

    @Transactional
    public void deleteExperience(UUID userId, UUID expId) {
        CandidateProfile candidate = getOrCreateProfileEntity(userId);
        Experience exp = experienceRepository.findByIdAndCandidateId(expId, candidate.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Experience", "id", expId));
        experienceRepository.delete(exp);

        // J5-3: Publish CandidateProfileUpdatedEvent — experience removal affects AI embedding
        publishCandidateProfileUpdatedEvent(candidate);
    }

    // ==========================================
    // EDUCATIONS
    // ==========================================

    @Transactional(readOnly = true)
    public List<EducationResponse> getEducations(UUID userId) {
        return findProfileEntity(userId)
                .map(candidate -> educationRepository.findByCandidateIdOrderByStartedOnDesc(candidate.getId())
                        .stream()
                        .map(EducationResponse::fromEntity)
                        .toList())
                .orElseGet(List::of);
    }

    @Transactional
    public EducationResponse addEducation(UUID userId, EducationRequest request) {
        CandidateProfile candidate = getOrCreateProfileEntity(userId);
        Education edu = Education.builder()
                .candidate(candidate)
                .institution(request.getInstitution())
                .degree(request.getDegree())
                .fieldOfStudy(request.getFieldOfStudy())
                .startedOn(request.getStartedOn())
                .endedOn(request.getEndedOn())
                .build();

        edu = educationRepository.save(edu);
        publishCandidateProfileUpdatedEvent(candidate);
        return EducationResponse.fromEntity(edu);
    }

    @Transactional
    public EducationResponse updateEducation(UUID userId, UUID eduId, EducationRequest request) {
        CandidateProfile candidate = getOrCreateProfileEntity(userId);
        Education edu = educationRepository.findByIdAndCandidateId(eduId, candidate.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Education", "id", eduId));

        edu.setInstitution(request.getInstitution());
        edu.setDegree(request.getDegree());
        edu.setFieldOfStudy(request.getFieldOfStudy());
        edu.setStartedOn(request.getStartedOn());
        edu.setEndedOn(request.getEndedOn());

        edu = educationRepository.save(edu);
        publishCandidateProfileUpdatedEvent(candidate);
        return EducationResponse.fromEntity(edu);
    }

    @Transactional
    public void deleteEducation(UUID userId, UUID eduId) {
        CandidateProfile candidate = getOrCreateProfileEntity(userId);
        Education edu = educationRepository.findByIdAndCandidateId(eduId, candidate.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Education", "id", eduId));
        educationRepository.delete(edu);
        publishCandidateProfileUpdatedEvent(candidate);
    }

    // ==========================================
    // SKILLS
    // ==========================================

    @Transactional(readOnly = true)
    public List<SkillResponse> getSkills(UUID userId) {
        return findProfileEntity(userId)
                .map(candidate -> skillRepository.findByCandidateIdOrderByNameAsc(candidate.getId())
                        .stream()
                        .map(SkillResponse::fromEntity)
                        .toList())
                .orElseGet(List::of);
    }

    @Transactional
    public SkillResponse addSkill(UUID userId, SkillRequest request) {
        CandidateProfile candidate = getOrCreateProfileEntity(userId);

        if (skillRepository.existsByCandidateIdAndNameIgnoreCase(candidate.getId(), request.getName().trim())) {
            throw new ConflictException("Skill '" + request.getName() + "' is already added to profile", "SKILL_ALREADY_EXISTS");
        }

        CandidateSkill skill = CandidateSkill.builder()
                .candidate(candidate)
                .name(request.getName().trim())
                .proficiency(request.getProficiency())
                .yearsExperience(request.getYearsExperience())
                .build();

        skill = skillRepository.save(skill);

        // J5-3: Publish CandidateProfileUpdatedEvent — skills are core AI matching features
        publishCandidateProfileUpdatedEvent(candidate);

        return SkillResponse.fromEntity(skill);
    }

    @Transactional
    public SkillResponse updateSkill(UUID userId, UUID skillId, SkillRequest request) {
        CandidateProfile candidate = getOrCreateProfileEntity(userId);
        CandidateSkill skill = skillRepository.findByIdAndCandidateId(skillId, candidate.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Skill", "id", skillId));

        skill.setName(request.getName().trim());
        skill.setProficiency(request.getProficiency());
        skill.setYearsExperience(request.getYearsExperience());

        skill = skillRepository.save(skill);

        // J5-3: Publish CandidateProfileUpdatedEvent — skills are core AI matching features
        publishCandidateProfileUpdatedEvent(candidate);

        return SkillResponse.fromEntity(skill);
    }

    @Transactional
    public void deleteSkill(UUID userId, UUID skillId) {
        CandidateProfile candidate = getOrCreateProfileEntity(userId);
        CandidateSkill skill = skillRepository.findByIdAndCandidateId(skillId, candidate.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Skill", "id", skillId));
        skillRepository.delete(skill);

        // J5-3: Publish CandidateProfileUpdatedEvent — skill removal affects AI embedding
        publishCandidateProfileUpdatedEvent(candidate);
    }

    // ==========================================
    // CERTIFICATES
    // ==========================================

    @Transactional(readOnly = true)
    public List<CertificateResponse> getCertificates(UUID userId) {
        return findProfileEntity(userId)
                .map(candidate -> certificateRepository.findByCandidateIdOrderByIssuedOnDesc(candidate.getId())
                        .stream()
                        .map(CertificateResponse::fromEntity)
                        .toList())
                .orElseGet(List::of);
    }

    @Transactional
    public CertificateResponse addCertificate(UUID userId, CertificateRequest request) {
        CandidateProfile candidate = getOrCreateProfileEntity(userId);
        Certificate cert = Certificate.builder()
                .candidate(candidate)
                .name(request.getName().trim())
                .issuer(request.getIssuer())
                .issuedOn(request.getIssuedOn())
                .expiryDate(request.getExpiryDate())
                .credentialId(request.getCredentialId())
                .credentialUrl(request.getCredentialUrl())
                .build();

        cert = certificateRepository.save(cert);
        publishCandidateProfileUpdatedEvent(candidate);
        return CertificateResponse.fromEntity(cert);
    }

    @Transactional
    public CertificateResponse updateCertificate(UUID userId, UUID certId, CertificateRequest request) {
        CandidateProfile candidate = getOrCreateProfileEntity(userId);
        Certificate cert = certificateRepository.findByIdAndCandidateId(certId, candidate.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Certificate", "id", certId));

        cert.setName(request.getName().trim());
        cert.setIssuer(request.getIssuer());
        cert.setIssuedOn(request.getIssuedOn());
        cert.setExpiryDate(request.getExpiryDate());
        cert.setCredentialId(request.getCredentialId());
        cert.setCredentialUrl(request.getCredentialUrl());

        cert = certificateRepository.save(cert);
        publishCandidateProfileUpdatedEvent(candidate);
        return CertificateResponse.fromEntity(cert);
    }

    @Transactional
    public void deleteCertificate(UUID userId, UUID certId) {
        CandidateProfile candidate = getOrCreateProfileEntity(userId);
        Certificate cert = certificateRepository.findByIdAndCandidateId(certId, candidate.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Certificate", "id", certId));
        certificateRepository.delete(cert);
        publishCandidateProfileUpdatedEvent(candidate);
    }

    // ==========================================
    // LANGUAGES
    // ==========================================

    @Transactional(readOnly = true)
    public List<LanguageResponse> getLanguages(UUID userId) {
        return findProfileEntity(userId)
                .map(candidate -> languageRepository.findByCandidateIdOrderByNameAsc(candidate.getId())
                        .stream()
                        .map(LanguageResponse::fromEntity)
                        .toList())
                .orElseGet(List::of);
    }

    @Transactional
    public LanguageResponse addLanguage(UUID userId, LanguageRequest request) {
        CandidateProfile candidate = getOrCreateProfileEntity(userId);

        if (languageRepository.existsByCandidateIdAndNameIgnoreCase(candidate.getId(), request.getName().trim())) {
            throw new ConflictException("Language '" + request.getName() + "' is already added to profile", "LANGUAGE_ALREADY_EXISTS");
        }

        Language lang = Language.builder()
                .candidate(candidate)
                .name(request.getName().trim())
                .proficiency(request.getProficiency().trim().toUpperCase())
                .build();

        lang = languageRepository.save(lang);
        publishCandidateProfileUpdatedEvent(candidate);
        return LanguageResponse.fromEntity(lang);
    }

    @Transactional
    public LanguageResponse updateLanguage(UUID userId, UUID langId, LanguageRequest request) {
        CandidateProfile candidate = getOrCreateProfileEntity(userId);
        Language lang = languageRepository.findByIdAndCandidateId(langId, candidate.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Language", "id", langId));

        lang.setName(request.getName().trim());
        lang.setProficiency(request.getProficiency().trim().toUpperCase());

        lang = languageRepository.save(lang);
        publishCandidateProfileUpdatedEvent(candidate);
        return LanguageResponse.fromEntity(lang);
    }

    @Transactional
    public void deleteLanguage(UUID userId, UUID langId) {
        CandidateProfile candidate = getOrCreateProfileEntity(userId);
        Language lang = languageRepository.findByIdAndCandidateId(langId, candidate.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Language", "id", langId));
        languageRepository.delete(lang);
        publishCandidateProfileUpdatedEvent(candidate);
    }

    // ==========================================
    // PRIVATE HELPERS
    // ==========================================

    /**
     * J5-3: Build and publish a CandidateProfileUpdatedEvent for the given candidate profile.
     * Collects current skills and computes total experience months from persisted data.
     * Called after any mutation that affects the candidate's AI embedding.
     */
    private void publishCandidateProfileUpdatedEvent(CandidateProfile candidate) {
        List<String> skillNames = skillRepository.findByCandidateIdOrderByNameAsc(candidate.getId())
                .stream()
                .map(CandidateSkill::getName)
                .toList();

        List<Experience> experiences = experienceRepository
                .findByCandidateIdOrderByStartedOnDesc(candidate.getId());

        int totalExperienceMonths = experiences.stream()
                .mapToInt(exp -> {
                    LocalDate start = exp.getStartedOn();
                    LocalDate end = exp.getEndedOn() != null ? exp.getEndedOn() : LocalDate.now();
                    return start != null ? (int) ChronoUnit.MONTHS.between(start, end) : 0;
                })
                .sum();

        CandidateProfileUpdatedEvent event = CandidateProfileUpdatedEvent.builder()
                .candidateId(candidate.getId())
                .headline(candidate.getHeadline())
                .summary(candidate.getSummary())
                .skills(skillNames)
                .totalExperienceMonths(totalExperienceMonths)
                .build();

        eventPublisher.publishCandidateProfileUpdated(event);

        // Invalidate stale match results so candidate gets fresh scores on viewing jobs
        try {
            matchResultRepository.deleteByCandidateId(candidate.getId());
        } catch (Exception e) {
            log.warn("Failed to invalidate stale match results for candidate {}: {}", candidate.getId(), e.getMessage());
        }
    }
}
