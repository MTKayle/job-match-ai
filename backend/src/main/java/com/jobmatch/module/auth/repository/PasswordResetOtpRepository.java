package com.jobmatch.module.auth.repository;

import com.jobmatch.module.auth.entity.PasswordResetOtp;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface PasswordResetOtpRepository extends JpaRepository<PasswordResetOtp, UUID> {

    Optional<PasswordResetOtp> findTopByEmailAndConsumedAtIsNullAndInvalidatedAtIsNullOrderByCreatedAtDesc(String email);

    Optional<PasswordResetOtp> findTopByEmailOrderByCreatedAtDesc(String email);

    List<PasswordResetOtp> findByEmailAndCreatedAtAfterOrderByCreatedAtAsc(String email, Instant since);

    @Modifying
    @Query("UPDATE PasswordResetOtp o SET o.invalidatedAt = :now " +
           "WHERE o.email = :email AND o.consumedAt IS NULL AND o.invalidatedAt IS NULL")
    int invalidateAllActiveByEmail(@Param("email") String email, @Param("now") Instant now);
}
