package com.jobmatch.module.billing.repository;

import com.jobmatch.module.billing.entity.QuotaReservation;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface QuotaReservationRepository extends JpaRepository<QuotaReservation, Long> {

    Optional<QuotaReservation> findBySessionRef(String sessionRef);

    Optional<QuotaReservation> findByIdempotencyKey(String idempotencyKey);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM QuotaReservation r WHERE r.sessionRef = :sessionRef")
    Optional<QuotaReservation> findBySessionRefForUpdate(@Param("sessionRef") String sessionRef);
}
