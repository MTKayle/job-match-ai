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
}
