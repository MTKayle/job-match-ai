package com.jobmatch.core.event;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.ToString;
import lombok.experimental.SuperBuilder;

import java.time.Instant;
import java.util.UUID;

/**
 * Event published when a candidate updates their submitted CV for an application
 * while status is APPLIED.
 */
@Data
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode(callSuper = true)
@ToString(callSuper = true)
public class ApplicationCvUpdatedEvent extends BaseEvent {

    public static final String EVENT_TYPE = "APPLICATION_CV_UPDATED";

    @JsonProperty("application_id")
    @JsonAlias({"applicationId", "application_id"})
    private UUID applicationId;

    @JsonProperty("candidate_id")
    @JsonAlias({"candidateId", "candidate_id"})
    private UUID candidateId;

    @JsonProperty("job_id")
    @JsonAlias({"jobId", "job_id"})
    private UUID jobId;

    @JsonProperty("cv_id")
    @JsonAlias({"cvId", "cv_id"})
    private UUID cvId;

    @JsonProperty("old_cv_id")
    @JsonAlias({"oldCvId", "old_cv_id"})
    private UUID oldCvId;

    @JsonProperty("updated_at")
    @JsonAlias({"updatedAt", "updated_at"})
    private Instant updatedAt;

    @Builder.Default
    @JsonProperty("event_type")
    @JsonAlias({"eventType", "event_type"})
    private String eventType = EVENT_TYPE;
}
