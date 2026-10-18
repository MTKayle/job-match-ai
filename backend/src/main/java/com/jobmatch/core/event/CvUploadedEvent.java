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

import java.util.UUID;

/**
 * Event published immediately after a candidate uploads a new CV file.
 * Triggers asynchronous CV text extraction, parsing, embedding, and 2-way recommendations.
 */
@Data
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode(callSuper = true)
@ToString(callSuper = true)
public class CvUploadedEvent extends BaseEvent {

    public static final String EVENT_TYPE = "CV_UPLOADED";

    @JsonProperty("cv_id")
    @JsonAlias({"cvId", "cv_id"})
    private UUID cvId;

    @JsonProperty("candidate_id")
    @JsonAlias({"candidateId", "candidate_id"})
    private UUID candidateId;

    @JsonProperty("object_key")
    @JsonAlias({"objectKey", "object_key"})
    private String objectKey;

    @JsonProperty("original_filename")
    @JsonAlias({"originalFilename", "original_filename"})
    private String originalFilename;

    @Builder.Default
    @JsonProperty("event_type")
    @JsonAlias({"eventType", "event_type"})
    private String eventType = EVENT_TYPE;
}
