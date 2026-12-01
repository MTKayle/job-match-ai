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
 * Event published when an already PUBLISHED Job is modified in AI-relevant fields
 * (title, description, skills, experience, location).
 * Triggers re-embedding and 2-way recommendation refresh.
 */
@Data
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode(callSuper = true)
@ToString(callSuper = true)
public class JobUpdatedEvent extends BaseEvent {

    public static final String EVENT_TYPE = "JOB_UPDATED";

    @JsonProperty("job_id")
    @JsonAlias({"jobId", "job_id"})
    private UUID jobId;

    @JsonProperty("title")
    @JsonAlias({"title"})
    private String title;

    @JsonProperty("description")
    @JsonAlias({"description"})
    private String description;

    @JsonProperty("required_skills")
    @JsonAlias({"requiredSkills", "required_skills"})
    private List<String> requiredSkills;

    @JsonProperty("min_experience_years")
    @JsonAlias({"minExperienceYears", "min_experience_years"})
    private Integer minExperienceYears;

    @JsonProperty("location")
    @JsonAlias({"location"})
    private String location;

    @Builder.Default
    @JsonProperty("event_type")
    @JsonAlias({"eventType", "event_type"})
    private String eventType = EVENT_TYPE;
}
