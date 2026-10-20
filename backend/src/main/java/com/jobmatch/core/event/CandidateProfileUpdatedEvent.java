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

import java.util.List;
import java.util.UUID;

/**
 * Event published when a candidate modifies AI-relevant profile information
 * (e.g. skills, summary, headline, or work experience history).
 * Triggers refresh of candidate embeddings and 2-way recommendations.
 */
@Data
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode(callSuper = true)
@ToString(callSuper = true)
public class CandidateProfileUpdatedEvent extends BaseEvent {

    public static final String EVENT_TYPE = "CANDIDATE_PROFILE_UPDATED";

    @JsonProperty("candidate_id")
    @JsonAlias({"candidateId", "candidate_id"})
    private UUID candidateId;

    @JsonProperty("headline")
    @JsonAlias({"headline"})
    private String headline;

    @JsonProperty("summary")
    @JsonAlias({"summary"})
    private String summary;

    @JsonProperty("skills")
    @JsonAlias({"skills"})
    private List<String> skills;

    @JsonProperty("total_experience_months")
    @JsonAlias({"totalExperienceMonths", "total_experience_months"})
    private Integer totalExperienceMonths;

    @Builder.Default
    @JsonProperty("event_type")
    @JsonAlias({"eventType", "event_type"})
    private String eventType = EVENT_TYPE;
}
