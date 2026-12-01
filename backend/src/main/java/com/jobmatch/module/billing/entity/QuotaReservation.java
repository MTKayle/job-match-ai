package com.jobmatch.module.billing.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "quota_reservations")
@Getter
@Setter
public class QuotaReservation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "feature_key", nullable = false, length = 50)
    private String featureKey;

    @Column(name = "session_ref", nullable = false, unique = true, length = 100)
    private String sessionRef;

    @Column(name = "idempotency_key", unique = true, length = 100)
    private String idempotencyKey;

    @Column(name = "status", nullable = false, length = 20)
    private String status = "RESERVED"; // RESERVED | COMMITTED | REFUNDED

    @Column(name = "reserved_count", nullable = false)
    private int reservedCount = 1;

    @Column(name = "source", nullable = false, length = 10)
    private String source = "PERIOD"; // PERIOD | ADDON

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "committed_at")
    private Instant committedAt;

    @Column(name = "refunded_at")
    private Instant refundedAt;
}
