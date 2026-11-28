package com.jobmatch.module.billing.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

@Entity
@Table(name = "ai_model_pricing")
@Getter
@Setter
public class AiModelPricing {

    @Id
    @Column(name = "model_id", length = 100)
    private String modelId;

    @Column(name = "display_name", nullable = false, length = 120)
    private String displayName;

    @Column(name = "provider", nullable = false, length = 50)
    private String provider = "GOOGLE_GEMINI";

    @Column(name = "modality_type", nullable = false, length = 30)
    private String modalityType = "MULTIMODAL";

    @Column(name = "input_micro_per_1m", nullable = false)
    private long inputMicroPer1m;

    @Column(name = "output_micro_per_1m", nullable = false)
    private long outputMicroPer1m;

    @Column(name = "audio_input_micro_per_1m", nullable = false)
    private long audioInputMicroPer1m;

    @Column(name = "audio_output_micro_per_1m", nullable = false)
    private long audioOutputMicroPer1m;

    @Column(name = "cached_input_micro_per_1m", nullable = false)
    private long cachedInputMicroPer1m;

    @Column(name = "is_active", nullable = false)
    private boolean isActive = true;

    @Column(name = "notes", length = 500)
    private String notes;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = Instant.now();
    }
}
