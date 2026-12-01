package com.jobmatch.core.exception;

public class ApplicationLockedException extends ConflictException {

    public ApplicationLockedException(String message) {
        super(message, "APPLICATION_LOCKED");
    }
}
