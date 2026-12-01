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
 * Event published when an application status is updated by a recruiter
 * (e.g. APPLIED -> REVIEWING -> INTERVIEW_SCHEDULED -> OFFERED / REJECTED).
 *
 * Domain responsibilities of subscribers:
 *  - Notification Worker: Dispatches status update notification / email directly to Candidate.
 *  - Analytics Worker: Records funnel conversion times and pipeline velocity.
 */
@Data
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode(callSuper = true)
@ToString(callSuper = true)
public class ApplicationStatusChangedEvent extends BaseEvent {

    public static final String EVENT_TYPE = "APPLICATION_STATUS_CHANGED";

    @JsonProperty("application_id")
    @JsonAlias({"applicationId", "application_id"})
    private UUID applicationId;

    @JsonProperty("candidate_id")
    @JsonAlias({"candidateId", "candidate_id"})
    private UUID candidateId;

    @JsonProperty("job_id")
    @JsonAlias({"jobId", "job_id"})
    private UUID jobId;

    @JsonProperty("old_status")
    @JsonAlias({"oldStatus", "old_status"})
    private String oldStatus;

    @JsonProperty("new_status")
    @JsonAlias({"newStatus", "new_status"})
    private String newStatus;

    @JsonProperty("changed_by")
    @JsonAlias({"changedBy", "changed_by"})
    private UUID changedBy;

    @JsonProperty("note")
    @JsonAlias({"note"})
    private String note;

    @JsonProperty("changed_at")
    @JsonAlias({"changedAt", "changed_at"})
    private Instant changedAt;

    @Builder.Default
    @JsonProperty("event_type")
    @JsonAlias({"eventType", "event_type"})
    private String eventType = EVENT_TYPE;
}
