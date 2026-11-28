package com.jobmatch.module.billing.kafka;

import com.jobmatch.core.event.KafkaTopics;
import org.apache.kafka.clients.consumer.ConsumerConfig;
import org.apache.kafka.common.TopicPartition;
import org.apache.kafka.common.serialization.StringDeserializer;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.ConcurrentKafkaListenerContainerFactory;
import org.springframework.kafka.core.ConsumerFactory;
import org.springframework.kafka.core.DefaultKafkaConsumerFactory;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.listener.ContainerProperties;
import org.springframework.kafka.listener.DeadLetterPublishingRecoverer;
import org.springframework.kafka.listener.DefaultErrorHandler;
import org.springframework.util.backoff.FixedBackOff;

import java.util.HashMap;
import java.util.Map;

/**
 * Kafka Batch Consumer Configuration cho topic jobmatch.ai-usage-events:
 * - max.poll.records = 100 (tối đa 100 events / batch)
 * - fetch.max.wait.ms = 5000 (chờ gom tối đa 5 giây)
 * - fetch.min.bytes = 16384 (16 KB)
 * - concurrency = 3 (đọc song song 3 partitions)
 * - AckMode.MANUAL_IMMEDIATE + DLT fallback
 */
@Configuration
public class AiUsageKafkaConsumerConfig {

    @Value("${spring.kafka.bootstrap-servers:localhost:9092}")
    private String bootstrapServers;

    @Value("${app.kafka.ai-usage.consumer-enabled:true}")
    private boolean consumerEnabled;

    @Value("${app.kafka.ai-usage.max-poll-records:100}")
    private int maxPollRecords;

    @Value("${app.kafka.ai-usage.fetch-max-wait-ms:5000}")
    private int fetchMaxWaitMs;

    @Value("${app.kafka.ai-usage.fetch-min-bytes:16384}")
    private int fetchMinBytes;

    @Bean
    public ConsumerFactory<String, String> aiUsageConsumerFactory() {
        Map<String, Object> props = new HashMap<>();
        props.put(ConsumerConfig.BOOTSTRAP_SERVERS_CONFIG, bootstrapServers);
        props.put(ConsumerConfig.GROUP_ID_CONFIG, "jobmatch-ai-usage-batch-consumer");
        props.put(ConsumerConfig.KEY_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class);
        props.put(ConsumerConfig.VALUE_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class);
        props.put(ConsumerConfig.ENABLE_AUTO_COMMIT_CONFIG, false);
        props.put(ConsumerConfig.AUTO_OFFSET_RESET_CONFIG, "earliest");
        props.put(ConsumerConfig.MAX_POLL_RECORDS_CONFIG, maxPollRecords);
        props.put(ConsumerConfig.FETCH_MAX_WAIT_MS_CONFIG, fetchMaxWaitMs);
        props.put(ConsumerConfig.FETCH_MIN_BYTES_CONFIG, fetchMinBytes);
        return new DefaultKafkaConsumerFactory<>(props);
    }

    @Bean
    public ConcurrentKafkaListenerContainerFactory<String, String> aiUsageBatchListenerFactory(
            ConsumerFactory<String, String> aiUsageConsumerFactory,
            KafkaTemplate<String, Object> kafkaTemplate
    ) {
        ConcurrentKafkaListenerContainerFactory<String, String> factory =
                new ConcurrentKafkaListenerContainerFactory<>();
        factory.setConsumerFactory(aiUsageConsumerFactory);
        factory.setBatchListener(true);
        factory.setConcurrency(3);
        factory.setAutoStartup(consumerEnabled);
        factory.setMissingTopicsFatal(false);
        factory.getContainerProperties().setAckMode(ContainerProperties.AckMode.MANUAL_IMMEDIATE);

        DeadLetterPublishingRecoverer recoverer = new DeadLetterPublishingRecoverer(
                kafkaTemplate,
                (record, ex) -> new TopicPartition(KafkaTopics.AI_USAGE_EVENTS_DLT, 0)
        );
        factory.setCommonErrorHandler(new DefaultErrorHandler(recoverer, new FixedBackOff(2000L, 2L)));
        return factory;
    }
}
