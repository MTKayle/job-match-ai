package com.jobmatch.config;

import com.jobmatch.core.event.KafkaTopics;
import org.apache.kafka.clients.admin.AdminClientConfig;
import org.apache.kafka.clients.admin.NewTopic;
import org.apache.kafka.clients.producer.ProducerConfig;
import org.apache.kafka.common.serialization.StringSerializer;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;
import org.springframework.kafka.core.DefaultKafkaProducerFactory;
import org.springframework.kafka.core.KafkaAdmin;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.core.ProducerFactory;
import org.springframework.kafka.support.serializer.JsonSerializer;

import java.util.HashMap;
import java.util.Map;

/**
 * J5-2 & J5-4: Kafka Producer Configuration.
 *
 * Configures:
 *  - Idempotent producer with acks=all to prevent duplicate message publishing.
 *  - Fail-fast timeouts (max.block.ms=1500, delivery.timeout.ms=3000) for graceful
 *    local dev fallback when Kafka broker is offline.
 *  - StringSerializer for Partition Keys (entity IDs).
 *  - JsonSerializer without Java class headers (ADD_TYPE_INFO_HEADERS = false)
 *    to ensure clean Polyglot interoperability with Python FastAPI consumers.
 *  - Pre-defined domain topics with 3 partitions and non-fatal admin initialization.
 */
@Configuration
public class KafkaProducerConfig {

    @Value("${spring.kafka.bootstrap-servers:localhost:9092}")
    private String bootstrapServers;

    @Bean
    public KafkaAdmin kafkaAdmin() {
        Map<String, Object> configs = new HashMap<>();
        configs.put(AdminClientConfig.BOOTSTRAP_SERVERS_CONFIG, bootstrapServers);
        KafkaAdmin admin = new KafkaAdmin(configs);
        // Do not crash Spring Boot startup if Kafka broker is unavailable in local dev
        admin.setFatalIfBrokerNotAvailable(false);
        admin.setAutoCreate(true);
        return admin;
    }

    @Bean
    public ProducerFactory<String, Object> producerFactory() {
        Map<String, Object> configProps = new HashMap<>();
        configProps.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, bootstrapServers);
        configProps.put(ProducerConfig.KEY_SERIALIZER_CLASS_CONFIG, StringSerializer.class);
        configProps.put(ProducerConfig.VALUE_SERIALIZER_CLASS_CONFIG, JsonSerializer.class);

        // Reliability & Idempotency
        configProps.put(ProducerConfig.ACKS_CONFIG, "all");
        configProps.put(ProducerConfig.ENABLE_IDEMPOTENCE_CONFIG, true);
        configProps.put(ProducerConfig.RETRIES_CONFIG, 3);
        configProps.put(ProducerConfig.MAX_IN_FLIGHT_REQUESTS_PER_CONNECTION, 5);

        // Fail-fast timeout for local dev resilience (graceful degradation)
        // If Kafka is offline, avoid blocking worker threads for standard 60 seconds
        configProps.put(ProducerConfig.MAX_BLOCK_MS_CONFIG, 1500);
        configProps.put(ProducerConfig.DELIVERY_TIMEOUT_MS_CONFIG, 3000);
        configProps.put(ProducerConfig.REQUEST_TIMEOUT_MS_CONFIG, 1000);

        // Polyglot compatibility: Disable Java class name in message headers
        configProps.put(JsonSerializer.ADD_TYPE_INFO_HEADERS, false);

        return new DefaultKafkaProducerFactory<>(configProps);
    }

    @Bean
    public KafkaTemplate<String, Object> kafkaTemplate(ProducerFactory<String, Object> producerFactory) {
        return new KafkaTemplate<>(producerFactory);
    }

    // =========================================================================
    // Topic Definitions
    // =========================================================================

    @Bean
    public NewTopic cvEventsTopic() {
        return TopicBuilder.name(KafkaTopics.CV_EVENTS)
                .partitions(3)
                .replicas(1)
                .build();
    }

    @Bean
    public NewTopic jobEventsTopic() {
        return TopicBuilder.name(KafkaTopics.JOB_EVENTS)
                .partitions(3)
                .replicas(1)
                .build();
    }

    @Bean
    public NewTopic applicationEventsTopic() {
        return TopicBuilder.name(KafkaTopics.APPLICATION_EVENTS)
                .partitions(3)
                .replicas(1)
                .build();
    }

    @Bean
    public NewTopic aiUsageEventsTopic() {
        return TopicBuilder.name(KafkaTopics.AI_USAGE_EVENTS)
                .partitions(3)
                .replicas(1)
                .build();
    }

    @Bean
    public NewTopic aiUsageEventsDltTopic() {
        return TopicBuilder.name(KafkaTopics.AI_USAGE_EVENTS_DLT)
                .partitions(1)
                .replicas(1)
                .build();
    }
}
