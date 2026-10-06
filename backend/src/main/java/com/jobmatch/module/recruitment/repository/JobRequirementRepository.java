package com.jobmatch.module.recruitment.repository;

import com.jobmatch.module.recruitment.entity.JobRequirement;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface JobRequirementRepository extends JpaRepository<JobRequirement, UUID> {

    List<JobRequirement> findByJobIdOrderByCategoryAscNameAsc(UUID jobId);

    Optional<JobRequirement> findByIdAndJobId(UUID id, UUID jobId);

    void deleteByJobId(UUID jobId);
}
