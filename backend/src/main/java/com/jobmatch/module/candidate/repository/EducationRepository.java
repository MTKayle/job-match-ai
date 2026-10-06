package com.jobmatch.module.candidate.repository;

import com.jobmatch.module.candidate.entity.Education;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface EducationRepository extends JpaRepository<Education, UUID> {

    List<Education> findByCandidateIdOrderByStartedOnDesc(UUID candidateId);

    Optional<Education> findByIdAndCandidateId(UUID id, UUID candidateId);
}
