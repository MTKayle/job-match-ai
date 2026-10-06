package com.jobmatch.module.candidate.repository;

import com.jobmatch.module.candidate.entity.Experience;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ExperienceRepository extends JpaRepository<Experience, UUID> {

    List<Experience> findByCandidateIdOrderByStartedOnDesc(UUID candidateId);

    Optional<Experience> findByIdAndCandidateId(UUID id, UUID candidateId);
}
