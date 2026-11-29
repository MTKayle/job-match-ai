package com.jobmatch.module.recruitment.repository;

import com.jobmatch.module.recruitment.entity.Job;
import com.jobmatch.module.recruitment.entity.JobStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface JobRepository extends JpaRepository<Job, UUID> {

    // Public listing: only PUBLISHED jobs
    @Query("""
            SELECT j FROM Job j
            WHERE j.jobStatus = :status
              AND j.isActive = true
              AND (cast(:keyword as String) IS NULL 
                   OR LOWER(j.title) LIKE CONCAT('%', LOWER(cast(:keyword as String)), '%')
                   OR LOWER(j.company.name) LIKE CONCAT('%', LOWER(cast(:keyword as String)), '%'))
              AND (cast(:location as String) IS NULL OR LOWER(j.location) LIKE CONCAT('%', LOWER(cast(:location as String)), '%'))
              AND (cast(:companyId as java.util.UUID) IS NULL OR j.company.id = :companyId)
            """)
    Page<Job> findPublicJobs(
            @Param("status") JobStatus status,
            @Param("keyword") String keyword,
            @Param("location") String location,
            @Param("companyId") UUID companyId,
            Pageable pageable
    );

    // Recruiter: get all jobs belonging to their company
    List<Job> findByCompanyIdOrderByCreatedAtDesc(UUID companyId);

    // Ownership check
    Optional<Job> findByIdAndCompanyId(UUID jobId, UUID companyId);

    // Admin queries
    long countByJobStatus(JobStatus jobStatus);

    long countByCompanyIdAndJobStatus(UUID companyId, JobStatus jobStatus);

    long countByJobStatusAndIsActiveTrue(JobStatus jobStatus);

    long countByCompanyId(UUID companyId);

    long countByCompanyIdAndJobStatusAndIsActiveTrue(UUID companyId, JobStatus jobStatus);

    Page<Job> findByJobStatus(JobStatus jobStatus, Pageable pageable);

    Page<Job> findByTitleContainingIgnoreCase(String title, Pageable pageable);

    Page<Job> findByJobStatusAndTitleContainingIgnoreCase(JobStatus jobStatus, String title, Pageable pageable);

    @Query("""
            SELECT j FROM Job j
            LEFT JOIN j.company c
            WHERE (cast(:companyId as java.util.UUID) IS NULL OR c.id = :companyId)
              AND (cast(:search as String) IS NULL
                   OR LOWER(j.title) LIKE CONCAT('%', LOWER(cast(:search as String)), '%')
                   OR LOWER(c.name) LIKE CONCAT('%', LOWER(cast(:search as String)), '%')
                   OR LOWER(j.location) LIKE CONCAT('%', LOWER(cast(:search as String)), '%'))
            """)
    Page<Job> findAdminJobsAllStatuses(
            @Param("companyId") UUID companyId,
            @Param("search") String search,
            Pageable pageable
    );

    @Query("""
            SELECT j FROM Job j
            LEFT JOIN j.company c
            WHERE j.jobStatus = :status
              AND (cast(:companyId as java.util.UUID) IS NULL OR c.id = :companyId)
              AND (cast(:search as String) IS NULL
                   OR LOWER(j.title) LIKE CONCAT('%', LOWER(cast(:search as String)), '%')
                   OR LOWER(c.name) LIKE CONCAT('%', LOWER(cast(:search as String)), '%')
                   OR LOWER(j.location) LIKE CONCAT('%', LOWER(cast(:search as String)), '%'))
            """)
    Page<Job> findAdminJobsByStatus(
            @Param("status") JobStatus status,
            @Param("companyId") UUID companyId,
            @Param("search") String search,
            Pageable pageable
    );
}
