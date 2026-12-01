package com.jobmatch.module.billing.exception;

import lombok.Getter;

/**
 * Thrown when a user's quota for a feature is exhausted.
 * Maps to HTTP 402 Payment Required.
 */
@Getter
public class QuotaExceededException extends RuntimeException {

    private final String featureKey;
    private final boolean upgradeRequired;

    public QuotaExceededException(String featureKey) {
        super("Quota exceeded for feature: " + featureKey);
        this.featureKey = featureKey;
        this.upgradeRequired = true;
    }
}
