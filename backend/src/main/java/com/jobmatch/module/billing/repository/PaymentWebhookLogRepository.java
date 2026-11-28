package com.jobmatch.module.billing.repository;

import com.jobmatch.module.billing.entity.PaymentWebhookLog;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface PaymentWebhookLogRepository extends JpaRepository<PaymentWebhookLog, Long> {

    List<PaymentWebhookLog> findByOrderCodeOrderByReceivedAtDesc(Long orderCode);

    Optional<PaymentWebhookLog> findByGatewayAndTransactionId(String gateway, String transactionId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT w FROM PaymentWebhookLog w WHERE w.gateway = :gateway AND w.transactionId = :transactionId")
    Optional<PaymentWebhookLog> findByGatewayAndTransactionIdForUpdate(
            @Param("gateway") String gateway,
            @Param("transactionId") String transactionId);

    @Modifying
    @Query(value = """
            INSERT INTO payment_webhook_logs (
                gateway, transaction_id, order_code, status, raw_payload, processed, received_at
            ) VALUES (
                :gateway, :transactionId, :orderCode, :status, CAST(:rawPayload AS jsonb), FALSE, NOW()
            )
            ON CONFLICT (gateway, transaction_id) DO NOTHING
            """, nativeQuery = true)
    void insertIfAbsent(
            @Param("gateway") String gateway,
            @Param("transactionId") String transactionId,
            @Param("orderCode") Long orderCode,
            @Param("status") String status,
            @Param("rawPayload") String rawPayload);
}
