package com.jobmatch.core.event;

import org.apache.kafka.clients.producer.RecordMetadata;
import org.apache.kafka.common.TopicPartition;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.SendResult;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class EventPublisherTest {

    @Mock
    private KafkaTemplate<String, Object> kafkaTemplate;

    private EventPublisher eventPublisher;

    @BeforeEach
    void setUp() {
        eventPublisher = new EventPublisher(kafkaTemplate);
    }

    private CompletableFuture<SendResult<String, Object>> mockSuccessFuture(String topic, int partition, long offset) {
        RecordMetadata metadata = new RecordMetadata(new TopicPartition(topic, partition), offset, 0, 0, 0, 0);
        SendResult<String, Object> sendResult = new SendResult<>(null, metadata);
        return CompletableFuture.completedFuture(sendResult);
    }

    @Test
    @DisplayName("publishCvUploaded sends message to jobmatch.cv-events with candidateId key")
    void publishCvUploaded_success() {
        UUID cvId = UUID.randomUUID();
        UUID candidateId = UUID.randomUUID();

        when(kafkaTemplate.send(eq(KafkaTopics.CV_EVENTS), eq(candidateId.toString()), any(CvUploadedEvent.class)))
                .thenReturn(mockSuccessFuture(KafkaTopics.CV_EVENTS, 0, 100L));

        CvUploadedEvent event = CvUploadedEvent.builder()
                .cvId(cvId)
                .candidateId(candidateId)
                .objectKey("cvs/" + candidateId + "/resume.pdf")
                .originalFilename("resume.pdf")
                .build();

        CompletableFuture<SendResult<String, Object>> future = eventPublisher.publishCvUploaded(event);

        assertThat(future).isCompleted();
        verify(kafkaTemplate).send(eq(KafkaTopics.CV_EVENTS), eq(candidateId.toString()), eq(event));
    }

    @Test
    @DisplayName("publishCandidateProfileUpdated sends message to jobmatch.cv-events with candidateId key")
    void publishCandidateProfileUpdated_success() {
        UUID candidateId = UUID.randomUUID();

        when(kafkaTemplate.send(eq(KafkaTopics.CV_EVENTS), eq(candidateId.toString()), any(CandidateProfileUpdatedEvent.class)))
                .thenReturn(mockSuccessFuture(KafkaTopics.CV_EVENTS, 1, 101L));

        CandidateProfileUpdatedEvent event = CandidateProfileUpdatedEvent.builder()
                .candidateId(candidateId)
                .headline("Senior Java Engineer")
                .summary("5+ years experience with Spring & Cloud")
                .skills(List.of("Java", "Spring Boot", "Kafka"))
                .totalExperienceMonths(60)
                .build();

        CompletableFuture<SendResult<String, Object>> future = eventPublisher.publishCandidateProfileUpdated(event);

        assertThat(future).isCompleted();
        verify(kafkaTemplate).send(eq(KafkaTopics.CV_EVENTS), eq(candidateId.toString()), eq(event));
    }

    @Test
    @DisplayName("publishJobPublished sends message to jobmatch.job-events with jobId key")
    void publishJobPublished_success() {
        UUID jobId = UUID.randomUUID();
        UUID companyId = UUID.randomUUID();

        when(kafkaTemplate.send(eq(KafkaTopics.JOB_EVENTS), eq(jobId.toString()), any(JobPublishedEvent.class)))
                .thenReturn(mockSuccessFuture(KafkaTopics.JOB_EVENTS, 0, 200L));

        JobPublishedEvent event = JobPublishedEvent.builder()
                .jobId(jobId)
                .companyId(companyId)
                .title("Staff Backend Architect")
                .description("Build scalable microservices with Kafka")
                .requiredSkills(List.of("Java", "Kafka", "PostgreSQL"))
                .minExperienceYears(7)
                .location("Ho Chi Minh City")
                .build();

        CompletableFuture<SendResult<String, Object>> future = eventPublisher.publishJobPublished(event);

        assertThat(future).isCompleted();
        verify(kafkaTemplate).send(eq(KafkaTopics.JOB_EVENTS), eq(jobId.toString()), eq(event));
    }

    @Test
    @DisplayName("publishJobUpdated sends message to jobmatch.job-events with jobId key")
    void publishJobUpdated_success() {
        UUID jobId = UUID.randomUUID();

        when(kafkaTemplate.send(eq(KafkaTopics.JOB_EVENTS), eq(jobId.toString()), any(JobUpdatedEvent.class)))
                .thenReturn(mockSuccessFuture(KafkaTopics.JOB_EVENTS, 2, 205L));

        JobUpdatedEvent event = JobUpdatedEvent.builder()
                .jobId(jobId)
                .title("Lead Backend Architect")
                .description("Updated JD with Kubernetes requirements")
                .requiredSkills(List.of("Java", "Kafka", "Kubernetes"))
                .minExperienceYears(8)
                .location("Remote")
                .build();

        CompletableFuture<SendResult<String, Object>> future = eventPublisher.publishJobUpdated(event);

        assertThat(future).isCompleted();
        verify(kafkaTemplate).send(eq(KafkaTopics.JOB_EVENTS), eq(jobId.toString()), eq(event));
    }

    @Test
    @DisplayName("publishApplicationCreated sends message to jobmatch.application-events with jobId key")
    void publishApplicationCreated_success() {
        UUID applicationId = UUID.randomUUID();
        UUID candidateId = UUID.randomUUID();
        UUID jobId = UUID.randomUUID();
        UUID cvId = UUID.randomUUID();

        when(kafkaTemplate.send(eq(KafkaTopics.APPLICATION_EVENTS), eq(jobId.toString()), any(ApplicationCreatedEvent.class)))
                .thenReturn(mockSuccessFuture(KafkaTopics.APPLICATION_EVENTS, 1, 300L));

        ApplicationCreatedEvent event = ApplicationCreatedEvent.builder()
                .applicationId(applicationId)
                .candidateId(candidateId)
                .jobId(jobId)
                .cvId(cvId)
                .matchScore(new BigDecimal("0.8800"))
                .status("APPLIED")
                .appliedAt(Instant.now())
                .build();

        CompletableFuture<SendResult<String, Object>> future = eventPublisher.publishApplicationCreated(event);

        assertThat(future).isCompleted();
        verify(kafkaTemplate).send(eq(KafkaTopics.APPLICATION_EVENTS), eq(jobId.toString()), eq(event));
    }

    @Test
    @DisplayName("publishApplicationStatusChanged sends message to jobmatch.application-events with jobId key")
    void publishApplicationStatusChanged_success() {
        UUID applicationId = UUID.randomUUID();
        UUID candidateId = UUID.randomUUID();
        UUID jobId = UUID.randomUUID();
        UUID recruiterUserId = UUID.randomUUID();

        when(kafkaTemplate.send(eq(KafkaTopics.APPLICATION_EVENTS), eq(jobId.toString()), any(ApplicationStatusChangedEvent.class)))
                .thenReturn(mockSuccessFuture(KafkaTopics.APPLICATION_EVENTS, 1, 305L));

        ApplicationStatusChangedEvent event = ApplicationStatusChangedEvent.builder()
                .applicationId(applicationId)
                .candidateId(candidateId)
                .jobId(jobId)
                .oldStatus("APPLIED")
                .newStatus("INTERVIEW_SCHEDULED")
                .changedBy(recruiterUserId)
                .note("Candidate passed screening, schedule technical interview")
                .changedAt(Instant.now())
                .build();

        CompletableFuture<SendResult<String, Object>> future = eventPublisher.publishApplicationStatusChanged(event);

        assertThat(future).isCompleted();
        verify(kafkaTemplate).send(eq(KafkaTopics.APPLICATION_EVENTS), eq(jobId.toString()), eq(event));
    }

    @Test
    @DisplayName("publish handles synchronous Kafka exceptions gracefully without crashing caller")
    void publish_syncExceptionHandledGracefully() {
        UUID candidateId = UUID.randomUUID();

        when(kafkaTemplate.send(any(), any(), any()))
                .thenThrow(new RuntimeException("Kafka Broker unavailable"));

        CvUploadedEvent event = CvUploadedEvent.builder()
                .cvId(UUID.randomUUID())
                .candidateId(candidateId)
                .objectKey("cvs/resume.pdf")
                .build();

        assertThatCode(() -> {
            CompletableFuture<SendResult<String, Object>> future = eventPublisher.publishCvUploaded(event);
            assertThat(future).isCompletedExceptionally();
        }).doesNotThrowAnyException();
    }

    @Test
    @DisplayName("publish handles async delivery failures gracefully")
    void publish_asyncDeliveryFailure_handledGracefully() {
        UUID candidateId = UUID.randomUUID();
        CompletableFuture<SendResult<String, Object>> failedFuture = new CompletableFuture<>();
        failedFuture.completeExceptionally(new RuntimeException("Network timeout during delivery"));

        when(kafkaTemplate.send(any(), any(), any())).thenReturn(failedFuture);

        CvUploadedEvent event = CvUploadedEvent.builder()
                .cvId(UUID.randomUUID())
                .candidateId(candidateId)
                .objectKey("cvs/resume.pdf")
                .build();

        CompletableFuture<SendResult<String, Object>> future = eventPublisher.publishCvUploaded(event);

        assertThat(future).isCompletedExceptionally();
    }
}
