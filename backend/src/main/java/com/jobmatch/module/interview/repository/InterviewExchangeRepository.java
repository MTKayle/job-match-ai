package com.jobmatch.module.interview.repository;

import com.jobmatch.module.interview.entity.InterviewExchange;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface InterviewExchangeRepository extends JpaRepository<InterviewExchange, UUID> {
    List<InterviewExchange> findBySessionIdOrderBySequenceNumberAsc(UUID sessionId);
}

