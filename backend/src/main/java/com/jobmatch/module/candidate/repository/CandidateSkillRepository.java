package com.jobmatch.module.candidate.repository;

import com.jobmatch.module.candidate.entity.CandidateSkill;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface CandidateSkillRepository extends JpaRepository<CandidateSkill, UUID> {

    List<CandidateSkill> findByCandidateIdOrderByNameAsc(UUID candidateId);

    Optional<CandidateSkill> findByIdAndCandidateId(UUID id, UUID candidateId);

    boolean existsByCandidateIdAndNameIgnoreCase(UUID candidateId, String name);

    Optional<CandidateSkill> findByCandidateIdAndNameIgnoreCase(UUID candidateId, String name);
}
