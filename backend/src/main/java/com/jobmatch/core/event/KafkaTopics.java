package com.jobmatch.core.event;

/**
 * Standard topic constants for Kafka messaging across JobMatch AI.
 * Domain-partitioned topics to allow consumers to subscribe only to relevant event streams.
 */
public final class KafkaTopics {

    private KafkaTopics() {
        // Prevent instantiation
    }

    /**
     * Topic for Candidate CV lifecycle events (upload, profile updates).
     * Partition key: candidateId
     */
    public static final String CV_EVENTS = "jobmatch.cv-events";

    /**
     * Topic for Job lifecycle events (published, updated).
     * Partition key: jobId
     */
    public static final String JOB_EVENTS = "jobmatch.job-events";

    /**
     * Topic for Job Application events (created, status changed).
     * Partition key: jobId
     */
    public static final String APPLICATION_EVENTS = "jobmatch.application-events";

    /**
     * Topic for AI usage & token billing telemetry events (produced async by ai-service & interview-service).
     * Partition key: sessionRef / userId (3 partitions -> 3 concurrent batch consumers)
     */
    public static final String AI_USAGE_EVENTS = "jobmatch.ai-usage-events";

    /**
     * Dead-letter topic for AI usage telemetry events failing batch ingestion after retries.
     */
    public static final String AI_USAGE_EVENTS_DLT = "jobmatch.ai-usage-events.DLT";

    /**
     * Topic for scheduled / bulk email notification digests (08:00 AM Job Alerts, etc.).
     * Partition key: userId
     */
    public static final String NOTIFICATION_EVENTS = "jobmatch.notification-events";

    /**
     * Dead-letter topic for notification emails exhausting retries.
     */
    public static final String NOTIFICATION_EVENTS_DLT = "jobmatch.notification-events.DLT";
}
