package com.jobmatch.module.billing.repository;

import com.jobmatch.module.billing.entity.UserQuotaBalance;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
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

    @Modifying
    @Query(value = """
            INSERT INTO user_quota_balances (
                user_id, feature_key, period_remaining, addon_remaining,
                period_type, period_reset_at, plan_id_at_reset, created_at, updated_at
            ) VALUES (
                :userId, :featureKey, :periodRemaining, 0,
                :periodType, :periodResetAt, :planIdAtReset, NOW(), NOW()
            )
            ON CONFLICT (user_id, feature_key) DO NOTHING
            """, nativeQuery = true)
    void insertIfAbsent(
            @Param("userId") UUID userId,
            @Param("featureKey") String featureKey,
            @Param("periodRemaining") int periodRemaining,
            @Param("periodType") String periodType,
            @Param("periodResetAt") Instant periodResetAt,
            @Param("planIdAtReset") String planIdAtReset);

    List<UserQuotaBalance> findByUserId(UUID userId);
}
