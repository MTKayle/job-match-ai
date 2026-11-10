package com.jobmatch.module.application.repository;

import com.jobmatch.module.application.entity.Application;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface ApplicationRepository extends JpaRepository<Application, UUID> {
    boolean existsByCandidateIdAndJobId(UUID candidateId, UUID jobId);

    @Query("SELECT a FROM Application a LEFT JOIN FETCH a.cv WHERE a.candidate.id = :candidateId AND a.job.id = :jobId")
    Optional<Application> findByCandidateIdAndJobId(@Param("candidateId") UUID candidateId, @Param("jobId") UUID jobId);
    
    Page<Application> findByCandidateId(UUID candidateId, Pageable pageable);
    
    Page<Application> findByJobId(UUID jobId, Pageable pageable);

    long countByJobId(UUID jobId);

    @Query("SELECT a FROM Application a WHERE a.job.company.id = :companyId ORDER BY a.createdAt DESC")
    Page<Application> findByCompanyId(@Param("companyId") UUID companyId, Pageable pageable);
}
