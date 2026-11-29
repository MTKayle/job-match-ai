package com.jobmatch.module.candidate.repository;

import com.jobmatch.module.candidate.entity.CV;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface CVRepository extends JpaRepository<CV, UUID> {

    List<CV> findByCandidateIdOrderByCreatedAtDesc(UUID candidateId);

    Optional<CV> findByIdAndCandidateId(UUID id, UUID candidateId);

    int countByCandidateId(UUID candidateId);

    long countByAiProcessingStatus(String aiProcessingStatus);

    @Modifying
    @Query("UPDATE CV c SET c.status = :status WHERE c.candidate.id = :candidateId AND c.id <> :excludeId")
    int updateOtherStatuses(
            @Param("candidateId") UUID candidateId,
            @Param("excludeId") UUID excludeId,
            @Param("status") com.jobmatch.module.candidate.entity.CvStatus status
    );

    @Query(value = "SELECT COUNT(*) FROM applications WHERE cv_id = :cvId", nativeQuery = true)
    long countApplicationsUsingCv(@Param("cvId") UUID cvId);
}
