package com.jobmatch.module.notification.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.jobmatch.core.event.BaseEvent;
import com.jobmatch.module.notification.entity.OutboxEvent;
import com.jobmatch.module.notification.repository.OutboxEventRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class OutboxService {

    private static final int MAX_RETRIES = 10;

    private final OutboxEventRepository outboxEventRepository;
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final ObjectMapper objectMapper;

    /**
     * Persist an outbox row inside the caller's active database transaction.
     */
    public UUID recordEvent(
            String aggregateType,
            UUID aggregateId,
            BaseEvent event,
            String topic,
            String partitionKey
    ) {
        try {
            String json = objectMapper.writeValueAsString(event);
            OutboxEvent row = OutboxEvent.builder()
                    .aggregateType(aggregateType)
                    .aggregateId(aggregateId)
                    .eventType(event.getEventType())
                    .topic(topic)
                    .partitionKey(partitionKey)
                    .payloadJson(json)
                    .status("PENDING")
                    .build();
            OutboxEvent saved = outboxEventRepository.save(row);
            return saved.getId();
        } catch (Exception ex) {
            log.warn("[Outbox] Failed to serialize/save outbox event type={} aggId={}: {}",
                    event.getEventType(), aggregateId, ex.getMessage());
            return null;
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void markPublished(UUID outboxId) {
        if (outboxId == null) {
            return;
        }
        outboxEventRepository.findById(outboxId).ifPresent(row -> {
            if (!"PUBLISHED".equals(row.getStatus())) {
                row.setStatus("PUBLISHED");
                row.setPublishedAt(Instant.now());
                if ("PASSWORD_RESET_OTP_REQUESTED".equals(row.getEventType())) {
                    row.setPayloadJson("{\"redacted\":true}");
                }
                outboxEventRepository.save(row);
            }
        });
    }

    /**
     * Relay stale PENDING outbox events that failed immediate async delivery.
     */
    @Scheduled(fixedDelay = 10000)
    @Transactional
    public void relayPendingEvents() {
        Instant cutoff = Instant.now().minusSeconds(5);
        List<OutboxEvent> stale = outboxEventRepository.findStalePendingEvents(cutoff, PageRequest.of(0, 50));
        if (stale.isEmpty()) {
            return;
        }

        for (OutboxEvent event : stale) {
            try {
                Map<String, Object> payload = objectMapper.readValue(
                        event.getPayloadJson(),
                        new TypeReference<Map<String, Object>>() {}
                );
                kafkaTemplate.send(event.getTopic(), event.getPartitionKey(), payload).get();
                event.setStatus("PUBLISHED");
                event.setPublishedAt(Instant.now());
                if ("PASSWORD_RESET_OTP_REQUESTED".equals(event.getEventType())) {
                    event.setPayloadJson("{\"redacted\":true}");
                }
                outboxEventRepository.save(event);
                log.info("[Outbox] Relayed pending event id={} type={}", event.getId(), event.getEventType());
            } catch (Exception ex) {
                int attempts = (event.getRetryCount() == null ? 0 : event.getRetryCount()) + 1;
                event.setRetryCount(attempts);
                event.setLastError(ex.getMessage());
                if (attempts >= MAX_RETRIES) {
                    event.setStatus("DEAD");
                    log.error("[Outbox] Marked outbox event id={} DEAD after {} retries", event.getId(), attempts);
                }
                outboxEventRepository.save(event);
            }
        }
    }
}
