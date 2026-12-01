package com.jobmatch.core.event;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.experimental.SuperBuilder;

import java.time.Instant;
import java.util.UUID;

/**
 * Base envelope for all domain events in JobMatch AI.
 * Ensures consistent event metadata across Python and Java services.
 */
@Data
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
public abstract class BaseEvent {

    @Builder.Default
    @JsonProperty("event_id")
    @JsonAlias({"eventId", "event_id"})
    private UUID eventId = UUID.randomUUID();

    @JsonProperty("event_type")
    @JsonAlias({"eventType", "event_type"})
    private String eventType;

    @Builder.Default
    @JsonProperty("timestamp")
    @JsonAlias({"timestamp"})
    private Instant timestamp = Instant.now();
}
