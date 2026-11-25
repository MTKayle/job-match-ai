package com.jobmatch.module.billing.repository;

import com.jobmatch.module.billing.entity.UserQuotaBalance;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface UserQuotaBalanceRepository extends JpaRepository<UserQuotaBalance, Long> {

    Optional<UserQuotaBalance> findByUserIdAndFeatureKey(UUID userId, String featureKey);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT q FROM UserQuotaBalance q WHERE q.userId = :userId AND q.featureKey = :featureKey")
    Optional<UserQuotaBalance> findByUserIdAndFeatureKeyForUpdate(
            @Param("userId") UUID userId,
            @Param("featureKey") String featureKey);

    List<UserQuotaBalance> findByUserId(UUID userId);
}
