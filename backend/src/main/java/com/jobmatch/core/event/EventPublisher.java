package com.jobmatch.core.event;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.SendResult;
import org.springframework.stereotype.Service;

import java.util.concurrent.CompletableFuture;

/**
 * J5-2: Central Event Publisher service for pushing domain events to Kafka.
 *
 * Characteristics:
 *  - Partition keys: Entity IDs (candidateId or jobId) to guarantee strict in-order processing.
 *  - Non-blocking asynchronous delivery: Uses CompletableFuture callback.
 *  - Fault-tolerant / Graceful: When Kafka broker is temporarily offline (e.g. in local dev),
 *    the exception is logged without interrupting or crashing the user's business transaction.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class EventPublisher {

    private final KafkaTemplate<String, Object> kafkaTemplate;

    /**
     * Publish CV_UPLOADED event to topic jobmatch.cv-events.
     * Partition key: candidateId
     */
    public CompletableFuture<SendResult<String, Object>> publishCvUploaded(CvUploadedEvent event) {
        String key = event.getCandidateId() != null ? event.getCandidateId().toString() : null;
        return sendEvent(KafkaTopics.CV_EVENTS, key, event);
    }

    /**
     * Publish CANDIDATE_PROFILE_UPDATED event to topic jobmatch.cv-events.
     * Partition key: candidateId
     */
    public CompletableFuture<SendResult<String, Object>> publishCandidateProfileUpdated(CandidateProfileUpdatedEvent event) {
        String key = event.getCandidateId() != null ? event.getCandidateId().toString() : null;
        return sendEvent(KafkaTopics.CV_EVENTS, key, event);
    }

    /**
     * Publish JOB_PUBLISHED event to topic jobmatch.job-events.
     * Partition key: jobId
     */
    public CompletableFuture<SendResult<String, Object>> publishJobPublished(JobPublishedEvent event) {
        String key = event.getJobId() != null ? event.getJobId().toString() : null;
        return sendEvent(KafkaTopics.JOB_EVENTS, key, event);
    }

    /**
     * Publish JOB_UPDATED event to topic jobmatch.job-events.
     * Partition key: jobId
     */
    public CompletableFuture<SendResult<String, Object>> publishJobUpdated(JobUpdatedEvent event) {
        String key = event.getJobId() != null ? event.getJobId().toString() : null;
        return sendEvent(KafkaTopics.JOB_EVENTS, key, event);
    }

    /**
     * Publish APPLICATION_CREATED event to topic jobmatch.application-events.
     * Partition key: jobId (groups applications of the same job on the same partition)
     */
    public CompletableFuture<SendResult<String, Object>> publishApplicationCreated(ApplicationCreatedEvent event) {
        String key = event.getJobId() != null ? event.getJobId().toString() : null;
        return sendEvent(KafkaTopics.APPLICATION_EVENTS, key, event);
    }

    /**
     * Publish APPLICATION_STATUS_CHANGED event to topic jobmatch.application-events.
     * Partition key: jobId
     */
    public CompletableFuture<SendResult<String, Object>> publishApplicationStatusChanged(ApplicationStatusChangedEvent event) {
        String key = event.getJobId() != null ? event.getJobId().toString() : null;
        return sendEvent(KafkaTopics.APPLICATION_EVENTS, key, event);
    }

    /**
     * Publish APPLICATION_CV_UPDATED event to topic jobmatch.application-events.
     * Partition key: jobId
     */
    public CompletableFuture<SendResult<String, Object>> publishApplicationCvUpdated(ApplicationCvUpdatedEvent event) {
        String key = event.getJobId() != null ? event.getJobId().toString() : null;
        return sendEvent(KafkaTopics.APPLICATION_EVENTS, key, event);
    }

    /**
     * Publish PAYMENT_SUCCEEDED event to topic jobmatch.notification-events.
     * Partition key: userId
     */
    public CompletableFuture<SendResult<String, Object>> publishPaymentSucceeded(PaymentSucceededEvent event) {
        String key = event.getUserId() != null ? event.getUserId().toString() : null;
        return sendEvent(KafkaTopics.NOTIFICATION_EVENTS, key, event);
    }

    /**
     * Publish PASSWORD_RESET_OTP_REQUESTED event to topic jobmatch.notification-events.
     * Partition key: userId (or normalized email)
     */
    public CompletableFuture<SendResult<String, Object>> publishPasswordResetOtpRequested(
            PasswordResetOtpRequestedEvent event) {
        String key = event.getUserId() != null
                ? event.getUserId().toString()
                : event.getEmail();
        return sendEvent(KafkaTopics.NOTIFICATION_EVENTS, key, event);
    }

    // =========================================================================
    // Internal Helper
    // =========================================================================

    private CompletableFuture<SendResult<String, Object>> sendEvent(String topic, String key, BaseEvent event) {
        try {
            log.info("[Kafka] Publishing {} [id={}] to topic={} with key={}",
                    event.getEventType(), event.getEventId(), topic, key);

            CompletableFuture<SendResult<String, Object>> future = kafkaTemplate.send(topic, key, event);

            future.whenComplete((result, ex) -> {
                if (ex != null) {
                    log.warn("[Kafka] Failed to deliver event {} [id={}] to topic {}. Reason: {}",
                            event.getEventType(), event.getEventId(), topic, ex.getMessage());
                } else if (result != null && result.getRecordMetadata() != null) {
                    log.info("[Kafka] Successfully delivered {} [id={}] to topic={} partition={} offset={}",
                            event.getEventType(), event.getEventId(),
                            result.getRecordMetadata().topic(),
                            result.getRecordMetadata().partition(),
                            result.getRecordMetadata().offset());
                }
            });

            return future;
        } catch (Exception ex) {
            log.warn("[Kafka] Exception while attempting to publish {} to topic {}. Reason: {}",
                    event.getEventType(), topic, ex.getMessage());
            return CompletableFuture.failedFuture(ex);
        }
    }
}
