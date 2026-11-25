package com.jobmatch.module.billing.repository;

import com.jobmatch.module.billing.entity.PaymentWebhookLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface PaymentWebhookLogRepository extends JpaRepository<PaymentWebhookLog, Long> {

    Optional<PaymentWebhookLog> findByGatewayAndTransactionId(String gateway, String transactionId);
}
