package com.jobmatch.module.application.repository;

import com.jobmatch.module.application.entity.MatchResult;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface MatchResultRepository extends JpaRepository<MatchResult, UUID> {
    Optional<MatchResult> findByCandidateIdAndJobId(UUID candidateId, UUID jobId);
    
    Page<MatchResult> findByJobIdOrderByOverallScoreDesc(UUID jobId, Pageable pageable);

    @Modifying
    @Transactional
    @Query("DELETE FROM MatchResult m WHERE m.candidate.id = :candidateId")
    void deleteByCandidateId(@Param("candidateId") UUID candidateId);

    @Query(value = """
            SELECT EXISTS(
                SELECT 1 FROM candidate_job_insights
                WHERE candidate_id = :candidateId
                  AND cv_id = :cvId
                  AND job_id = :jobId
                  AND jd_version = :jdVersion
                  AND (locale = :locale OR jsonb_exists(translations, :locale))
            )
            """, nativeQuery = true)
    boolean existsCachedCandidateInsight(
            @Param("candidateId") UUID candidateId,
            @Param("cvId") UUID cvId,
            @Param("jobId") UUID jobId,
            @Param("jdVersion") int jdVersion,
            @Param("locale") String locale
    );
}
