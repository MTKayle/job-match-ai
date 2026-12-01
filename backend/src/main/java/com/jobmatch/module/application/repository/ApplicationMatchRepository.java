package com.jobmatch.module.application.repository;

import com.jobmatch.module.application.entity.ApplicationMatch;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ApplicationMatchRepository extends JpaRepository<ApplicationMatch, UUID> {
    Optional<ApplicationMatch> findByApplicationId(UUID applicationId);
    List<ApplicationMatch> findByApplicationIdIn(Collection<UUID> applicationIds);

    @Query("SELECT AVG(am.overallScore) FROM ApplicationMatch am WHERE am.overallScore IS NOT NULL")
    Double findAverageOverallScore();
}
