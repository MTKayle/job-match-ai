package com.jobmatch.module.billing.repository;

import com.jobmatch.module.billing.entity.UserSubscription;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface UserSubscriptionRepository extends JpaRepository<UserSubscription, Long> {

    @Query("SELECT s FROM UserSubscription s JOIN FETCH s.plan WHERE s.userId = :userId AND s.status = 'ACTIVE'")
    Optional<UserSubscription> findActiveByUserId(@Param("userId") UUID userId);

    @Query("SELECT s FROM UserSubscription s JOIN FETCH s.plan WHERE s.userId IN :userIds AND s.status = 'ACTIVE'")
    List<UserSubscription> findActiveByUserIdIn(@Param("userIds") Collection<UUID> userIds);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM UserSubscription s WHERE s.userId = :userId AND s.status = 'ACTIVE'")
    Optional<UserSubscription> findActiveByUserIdForUpdate(@Param("userId") UUID userId);
}
