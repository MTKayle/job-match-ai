package com.jobmatch.module.billing;

import com.jobmatch.module.billing.entity.AiModelPricing;
import com.jobmatch.module.billing.entity.AiUsageLog;
import com.jobmatch.module.billing.repository.AiModelPricingRepository;
import com.jobmatch.module.billing.repository.AiUsageLogRepository;
import com.jobmatch.module.billing.repository.QuotaReservationRepository;
import com.jobmatch.module.billing.service.AiUsageService;
import com.jobmatch.module.billing.service.AiUsageService.RecordUsageCommand;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AiUsageServiceTest {

    @Mock
    private AiUsageLogRepository aiUsageLogRepository;

    @Mock
    private AiModelPricingRepository pricingRepository;

    @Mock
    private QuotaReservationRepository reservationRepository;

    @InjectMocks
    private AiUsageService aiUsageService;

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(aiUsageService, "usdToVndRate", 25_400L);
        ReflectionTestUtils.setField(aiUsageService, "pricingRepository", pricingRepository);
        ReflectionTestUtils.setField(aiUsageService, "reservationRepository", reservationRepository);
    }

    @Test
    @DisplayName("Calculates Gemini 3.5 Flash-Lite modality cost including thoughts & cached tokens")
    void calculateFlashLiteCostWithThoughtsAndCache() {
        when(pricingRepository.findById("gemini-3.5-flash-lite")).thenReturn(Optional.empty());
        // 1M input (of which 500k cached -> 500k full * $0.30 + 500k cached * $0.03 = $0.165)
        // + 500k output + 500k thoughts = 1M output * $2.50 = $2.50
        // Total = $2.665 = 2,665,000 micro-USD
        long costMicro = aiUsageService.calculateModalityCostUsdMicro(
                "gemini-3.5-flash-lite",
                1_000_000, 500_000, 500_000, 500_000, 0, 0, 0, 0
        );
        assertThat(costMicro).isEqualTo(2_665_000L);
        assertThat(aiUsageService.usdMicroToVnd(costMicro)).isEqualTo(67_691L);
    }

    @Test
    @DisplayName("Calculates Gemini 3.8 Live text vs audio modality cost separately using DB catalog")
    void calculateLive38ModalityCostFromDbPricing() {
        AiModelPricing livePricing = new AiModelPricing();
        livePricing.setModelId("gemini-3.8-live");
        livePricing.setInputMicroPer1m(750_000L);
        livePricing.setOutputMicroPer1m(4_500_000L);
        livePricing.setAudioInputMicroPer1m(3_000_000L);
        livePricing.setAudioOutputMicroPer1m(12_000_000L);
        livePricing.setCachedInputMicroPer1m(0L);
        when(pricingRepository.findById("gemini-3.8-live")).thenReturn(Optional.of(livePricing));

        // 1M total input (500k text * $0.75 = $0.375, 500k audio * $3.00 = $1.50)
        // 1M total output (500k text * $4.50 = $2.25, 500k audio * $12.00 = $6.00)
        // Total = $10.125 = 10,125,000 micro-USD
        long costMicro = aiUsageService.calculateModalityCostUsdMicro(
                "gemini-3.8-live",
                1_000_000, 1_000_000, 0, 0, 500_000, 500_000, 0, 120
        );
        assertThat(costMicro).isEqualTo(10_125_000L);

        // When tokenSource=EXACT has 900 text input & 0 audioInputTokens even with durationSecs=8 output audio,
        // it must NOT synthesize extra audio input tokens on top of exact usage_metadata.
        long liveS2sTurnCost = aiUsageService.calculateModalityCostUsdMicro(
                "gemini-3.8-live",
                900, 420, 0, 60, 0, 380, 0, 8, "EXACT"
        );
        // 900*0.75 + 100*4.50 + 380*12 = 675 + 450 + 4560 = 5685 micro-USD
        assertThat(liveS2sTurnCost).isEqualTo(5_685L);
    }

    @Test
    @DisplayName("Allows nullable userId for anonymous/system calls and preserves exact modality fields")
    void recordUsageAllowsNullUserIdAndSavesModalityFields() {
        when(pricingRepository.findById("gemini-embedding-001")).thenReturn(Optional.empty());
        when(aiUsageLogRepository.save(any(AiUsageLog.class))).thenAnswer(inv -> {
            AiUsageLog saved = inv.getArgument(0);
            saved.setId(99L);
            return saved;
        });

        AiUsageLog log = aiUsageService.recordUsage(new RecordUsageCommand(
                null, null, null, null,
                " jd_embedding ", "job-123",
                10_000, 0, 0, 0, 0, 0, 0, 0,
                null, "gemini-embedding-001", "EXACT", null
        ));

        ArgumentCaptor<AiUsageLog> captor = ArgumentCaptor.forClass(AiUsageLog.class);
        verify(aiUsageLogRepository).save(captor.capture());

        assertThat(log).isNotNull();
        assertThat(captor.getValue().getUserId()).isNull();
        assertThat(captor.getValue().getFeatureKey()).isEqualTo("JD_EMBEDDING");
        assertThat(captor.getValue().getTokenSource()).isEqualTo("EXACT");
        assertThat(captor.getValue().getCostUsdMicro()).isEqualTo(1500L);
    }

    @Test
    @DisplayName("Skips logging gracefully when featureKey is blank")
    void skipsWhenMissingFeatureKey() {
        assertThat(aiUsageService.recordUsage(UUID.randomUUID(), "  ", "s1", 10, 10, 0, null, null)).isNull();
        verifyNoInteractions(aiUsageLogRepository);
    }
}
