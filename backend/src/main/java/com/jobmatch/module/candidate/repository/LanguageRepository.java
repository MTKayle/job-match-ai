package com.jobmatch.module.candidate.repository;

import com.jobmatch.module.candidate.entity.Language;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface LanguageRepository extends JpaRepository<Language, UUID> {

    List<Language> findByCandidateIdOrderByNameAsc(UUID candidateId);

    Optional<Language> findByIdAndCandidateId(UUID id, UUID candidateId);

    boolean existsByCandidateIdAndNameIgnoreCase(UUID candidateId, String name);
}
