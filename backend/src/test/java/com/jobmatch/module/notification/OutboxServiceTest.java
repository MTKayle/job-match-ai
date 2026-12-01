package com.jobmatch.module.notification;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.jobmatch.core.event.ApplicationStatusChangedEvent;
import com.jobmatch.module.notification.entity.OutboxEvent;
import com.jobmatch.module.notification.repository.OutboxEventRepository;
import com.jobmatch.module.notification.service.OutboxService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.kafka.core.KafkaTemplate;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class OutboxServiceTest {

    @Mock
    private OutboxEventRepository outboxEventRepository;

    @Mock
    private KafkaTemplate<String, Object> kafkaTemplate;

    private OutboxService outboxService;

    @BeforeEach
    void setUp() {
        outboxService = new OutboxService(outboxEventRepository, kafkaTemplate, new ObjectMapper().findAndRegisterModules());
    }

    @Test
    @DisplayName("recordEvent persists PENDING OutboxEvent JSON payload")
    void recordEvent_SavesPendingRow() {
        UUID appId = UUID.randomUUID();
        UUID outboxId = UUID.randomUUID();
        ApplicationStatusChangedEvent event = ApplicationStatusChangedEvent.builder()
                .applicationId(appId)
                .oldStatus("APPLIED")
                .newStatus("INTERVIEW")
                .changedAt(Instant.now())
                .build();

        when(outboxEventRepository.save(any(OutboxEvent.class))).thenAnswer(inv -> {
            OutboxEvent row = inv.getArgument(0);
            row.setId(outboxId);
            return row;
        });

        UUID savedId = outboxService.recordEvent("Application", appId, event, "jobmatch.application-events", "job-1");
        assertThat(savedId).isEqualTo(outboxId);

        ArgumentCaptor<OutboxEvent> captor = ArgumentCaptor.forClass(OutboxEvent.class);
        verify(outboxEventRepository).save(captor.capture());
        assertThat(captor.getValue().getStatus()).isEqualTo("PENDING");
        assertThat(captor.getValue().getEventType()).isEqualTo("APPLICATION_STATUS_CHANGED");
    }

    @Test
    @DisplayName("relayPendingEvents publishes stale rows as JSON map and marks PUBLISHED")
    void relayPendingEvents_PublishesAndMarksPublished() {
        OutboxEvent stale = OutboxEvent.builder()
                .id(UUID.randomUUID())
                .aggregateType("Application")
                .aggregateId(UUID.randomUUID())
                .eventType("APPLICATION_STATUS_CHANGED")
                .topic("jobmatch.application-events")
                .partitionKey("job-1")
                .payloadJson("{\"event_type\":\"APPLICATION_STATUS_CHANGED\"}")
                .status("PENDING")
                .retryCount(0)
                .createdAt(Instant.now().minusSeconds(20))
                .build();

        when(outboxEventRepository.findStalePendingEvents(any(), any())).thenReturn(List.of(stale));
        when(kafkaTemplate.send(eq("jobmatch.application-events"), eq("job-1"), any(Map.class)))
                .thenReturn(CompletableFuture.completedFuture(null));

        outboxService.relayPendingEvents();

        assertThat(stale.getStatus()).isEqualTo("PUBLISHED");
        assertThat(stale.getPublishedAt()).isNotNull();
        verify(outboxEventRepository).save(stale);
    }
}
