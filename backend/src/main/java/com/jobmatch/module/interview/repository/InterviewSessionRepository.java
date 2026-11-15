package com.jobmatch.module.interview.repository;

import com.jobmatch.module.interview.entity.InterviewSession;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface InterviewSessionRepository extends JpaRepository<InterviewSession, UUID> {

    @Query("SELECT s FROM InterviewSession s LEFT JOIN FETCH s.exchanges WHERE s.id = :id")
    Optional<InterviewSession> findByIdWithExchanges(@Param("id") UUID id);

    @Query("SELECT s FROM InterviewSession s WHERE s.candidate.id = :candidateId ORDER BY s.createdAt DESC")
    List<InterviewSession> findByCandidateId(@Param("candidateId") UUID candidateId);

    @Query("SELECT s FROM InterviewSession s WHERE s.job.id = :jobId ORDER BY s.createdAt DESC")
    List<InterviewSession> findByJobId(@Param("jobId") UUID jobId);
}

