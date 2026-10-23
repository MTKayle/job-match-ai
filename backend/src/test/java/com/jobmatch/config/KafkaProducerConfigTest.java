package com.jobmatch.config;

import com.jobmatch.core.event.KafkaTopics;
import org.apache.kafka.clients.admin.NewTopic;
import org.apache.kafka.clients.producer.ProducerConfig;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.kafka.core.DefaultKafkaProducerFactory;
import org.springframework.kafka.core.KafkaAdmin;
import org.springframework.kafka.core.ProducerFactory;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class KafkaProducerConfigTest {

    private KafkaProducerConfig config;

    @BeforeEach
    void setUp() {
        config = new KafkaProducerConfig();
        ReflectionTestUtils.setField(config, "bootstrapServers", "localhost:9092");
    }

    @Test
    @DisplayName("producerFactory has resilience timeouts and idempotence configured")
    void producerFactory_resilienceConfigured() {
        ProducerFactory<String, Object> factory = config.producerFactory();

        assertThat(factory).isInstanceOf(DefaultKafkaProducerFactory.class);
        Map<String, Object> props = ((DefaultKafkaProducerFactory<String, Object>) factory).getConfigurationProperties();

        assertThat(props.get(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG)).isEqualTo("localhost:9092");
        assertThat(props.get(ProducerConfig.ACKS_CONFIG)).isEqualTo("all");
        assertThat(props.get(ProducerConfig.ENABLE_IDEMPOTENCE_CONFIG)).isEqualTo(true);
        assertThat(props.get(ProducerConfig.RETRIES_CONFIG)).isEqualTo(3);
        assertThat(props.get(ProducerConfig.MAX_BLOCK_MS_CONFIG)).isEqualTo(1500);
        assertThat(props.get(ProducerConfig.DELIVERY_TIMEOUT_MS_CONFIG)).isEqualTo(3000);
        assertThat(props.get(ProducerConfig.REQUEST_TIMEOUT_MS_CONFIG)).isEqualTo(1000);
    }

    @Test
    @DisplayName("kafkaAdmin has fatalIfBrokerNotAvailable set to false for local dev fallback")
    void kafkaAdmin_nonFatalOfflineStartup() {
        KafkaAdmin admin = config.kafkaAdmin();

        assertThat(admin).isNotNull();
        Boolean fatal = (Boolean) ReflectionTestUtils.getField(admin, "fatalIfBrokerNotAvailable");
        assertThat(fatal).isFalse();
    }

    @Test
    @DisplayName("domain topics are defined with 3 partitions and 1 replica")
    void topicDefinitions_validPartitionsAndReplicas() {
        NewTopic cvTopic = config.cvEventsTopic();
        assertThat(cvTopic.name()).isEqualTo(KafkaTopics.CV_EVENTS);
        assertThat(cvTopic.numPartitions()).isEqualTo(3);
        assertThat(cvTopic.replicationFactor()).isEqualTo((short) 1);

        NewTopic jobTopic = config.jobEventsTopic();
        assertThat(jobTopic.name()).isEqualTo(KafkaTopics.JOB_EVENTS);
        assertThat(jobTopic.numPartitions()).isEqualTo(3);
        assertThat(jobTopic.replicationFactor()).isEqualTo((short) 1);

        NewTopic appTopic = config.applicationEventsTopic();
        assertThat(appTopic.name()).isEqualTo(KafkaTopics.APPLICATION_EVENTS);
        assertThat(appTopic.numPartitions()).isEqualTo(3);
        assertThat(appTopic.replicationFactor()).isEqualTo((short) 1);
    }
}
