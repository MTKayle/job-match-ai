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

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Event published when a candidate submits a job application.
 *
 * Domain responsibilities of subscribers:
 *  - Notification Worker: Updates in-app badge count; queues batch email digest.
 *  - Background AI Matcher: Computes missing match score for this single applicant if needed.
 *    (Does NOT trigger full re-ranking of all applicants).
 *  - Analytics Worker: Records recruitment conversion metrics.
 */
@Data
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode(callSuper = true)
@ToString(callSuper = true)
public class ApplicationCreatedEvent extends BaseEvent {

    public static final String EVENT_TYPE = "APPLICATION_CREATED";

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

    @JsonProperty("match_score")
    @JsonAlias({"matchScore", "match_score"})
    private BigDecimal matchScore; // Existing match score snapshot if available

    @JsonProperty("status")
    @JsonAlias({"status"})
    private String status;

    @JsonProperty("applied_at")
    @JsonAlias({"appliedAt", "applied_at"})
    private Instant appliedAt;

    @Builder.Default
    @JsonProperty("event_type")
    @JsonAlias({"eventType", "event_type"})
    private String eventType = EVENT_TYPE;
}
