package com.jobmatch.core.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
public class TooManyRequestsException extends AppException {

    private final long retryAfterSeconds;

    public TooManyRequestsException(String message, String errorCode, long retryAfterSeconds) {
        super(message, HttpStatus.TOO_MANY_REQUESTS, errorCode);
        this.retryAfterSeconds = Math.max(1L, retryAfterSeconds);
    }
}
