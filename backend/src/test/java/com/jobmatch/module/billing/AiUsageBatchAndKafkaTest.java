package com.jobmatch.module.billing;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.jobmatch.module.billing.kafka.AiUsageKafkaConsumer;
import com.jobmatch.module.billing.service.AiUsageBatchIngestionService;
import com.jobmatch.module.billing.service.AiUsageBatchIngestionService.BatchIngestResult;
import com.jobmatch.module.billing.service.AiUsageService;
import com.jobmatch.module.billing.service.AiUsageService.PricingRates;
import com.jobmatch.module.billing.service.AiUsageService.RecordUsageCommand;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.ParameterizedPreparedStatementSetter;
import org.springframework.kafka.support.Acknowledgment;

import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AiUsageBatchAndKafkaTest {

    @Mock
    private JdbcTemplate jdbcTemplate;
    @Mock
    private AiUsageService aiUsageService;
    @Spy
    private ObjectMapper objectMapper = new ObjectMapper();

    @InjectMocks
    private AiUsageBatchIngestionService ingestionService;

    @Test
    @DisplayName("Batch ingestion deduplicates idempotency keys, inserts raw logs, and upserts sorted rollups")
    @SuppressWarnings("unchecked")
    void ingestBatchDedupsAndUpdatesRollups() {
        UUID userId = UUID.randomUUID();
        when(aiUsageService.loadPricingRatesMap()).thenReturn(Map.of(
                "gemini-3.5-flash-lite", new PricingRates(300_000L, 2_500_000L, 1_000_000L, 0L, 30_000L),
                "gemini-3.8-live", new PricingRates(750_000L, 4_500_000L, 3_000_000L, 12_000_000L, 0L)
        ));
        when(aiUsageService.calculateModalityCostUsdMicroWithCache(
                anyMap(), anyString(), anyInt(), anyInt(), anyInt(), anyInt(), anyInt(), anyInt(), anyInt(), anyInt(), anyString()
        )).thenReturn(1500L, 4200L);

        // Simulate key "dup-already-in-db" already present in DB
        when(jdbcTemplate.queryForList(contains("FROM ai_usage_logs WHERE idempotency_key IN"), eq(String.class), any(Object[].class)))
                .thenReturn(List.of("dup-already-in-db"));
        when(jdbcTemplate.batchUpdate(anyString(), anyList(), eq(100), any(ParameterizedPreparedStatementSetter.class)))
                .thenReturn(new int[][]{{1}});

        List<RecordUsageCommand> batch = List.of(
                new RecordUsageCommand(userId, null, null, null, "DEEP_MATCH", "job-1",
                        1000, 300, 0, 0, 0, 0, 0, 0, null, "gemini-3.5-flash-lite", "EXACT", null, "dup-already-in-db"),
                new RecordUsageCommand(userId, null, null, null, "DEEP_MATCH", "job-2",
                        2000, 400, 0, 0, 0, 0, 0, 0, null, "gemini-3.5-flash-lite", "EXACT", null, "key-new-1"),
                // In-batch duplicate of key-new-1 must be filtered out too!
                new RecordUsageCommand(userId, null, null, null, "DEEP_MATCH", "job-2",
                        2000, 400, 0, 0, 0, 0, 0, 0, null, "gemini-3.5-flash-lite", "EXACT", null, "key-new-1"),
                new RecordUsageCommand(userId, null, null, null, "INTERVIEW_S2S", "iv-1:flush",
                        900, 420, 0, 60, 0, 380, 0, 8, null, "gemini-3.8-live", "EXACT", null, "key-new-2")
        );

        BatchIngestResult result = ingestionService.ingestBatch(batch);

        assertThat(result.insertedCount()).isEqualTo(2);
        assertThat(result.totalCostUsdMicro()).isEqualTo(5700L);

        // Expect 3 batchUpdate calls: raw ai_usage_logs + ai_usage_daily_summary + ai_usage_user_daily_summary
        verify(jdbcTemplate, times(3)).batchUpdate(anyString(), anyList(), eq(100), any(ParameterizedPreparedStatementSetter.class));
        verify(jdbcTemplate).batchUpdate(contains("INSERT INTO ai_usage_logs"), anyList(), eq(100), any(ParameterizedPreparedStatementSetter.class));
        verify(jdbcTemplate).batchUpdate(contains("INSERT INTO ai_usage_daily_summary"), anyList(), eq(100), any(ParameterizedPreparedStatementSetter.class));
        verify(jdbcTemplate).batchUpdate(contains("INSERT INTO ai_usage_user_daily_summary"), anyList(), eq(100), any(ParameterizedPreparedStatementSetter.class));
    }

    @Test
    @DisplayName("AiUsageKafkaConsumer unpacks batch envelopes, calls ingestion service once, and commits offset")
    void kafkaConsumerProcessesBatchEnvelopeAndAcks() {
        AiUsageBatchIngestionService mockIngestion = mock(AiUsageBatchIngestionService.class);
        AiUsageKafkaConsumer consumer = new AiUsageKafkaConsumer(mockIngestion, new ObjectMapper());
        Acknowledgment ack = mock(Acknowledgment.class);

        String envelopeJson = """
                {
                  "eventId": "evt-1",
                  "items": [
                    {"featureKey": "CV_EMBEDDING", "inputTokens": 500, "modelId": "gemini-embedding-001", "idempotencyKey": "k1"},
                    {"featureKey": "CV_EXTRACTION", "inputTokens": 1200, "outputTokens": 300, "modelId": "gemini-3.5-flash-lite", "idempotencyKey": "k2"}
                  ]
                }
                """;
        String flatJson = """
                {"feature_key": "INTERVIEW_S2S", "input_tokens": 900, "output_tokens": 400, "thoughts_tokens": 50, "model_id": "gemini-3.8-live", "idempotency_key": "k3"}
                """;

        consumer.onAiUsageBatch(List.of(envelopeJson, "invalid-json", flatJson), ack);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<RecordUsageCommand>> captor = ArgumentCaptor.forClass(List.class);
        verify(mockIngestion).ingestBatch(captor.capture());
        assertThat(captor.getValue()).hasSize(3);
        assertThat(captor.getValue().get(2).featureKey()).isEqualTo("INTERVIEW_S2S");
        assertThat(captor.getValue().get(2).thoughtsTokens()).isEqualTo(50);
        verify(ack).acknowledge();
    }
}
