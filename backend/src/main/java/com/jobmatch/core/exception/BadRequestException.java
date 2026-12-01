package com.jobmatch.core.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
public class BadRequestException extends AppException {

    private final Integer remainingAttempts;

    public BadRequestException(String message) {
        this(message, "BAD_REQUEST", null);
    }

    public BadRequestException(String message, String errorCode) {
        this(message, errorCode, null);
    }

    public BadRequestException(String message, String errorCode, Integer remainingAttempts) {
        super(message, HttpStatus.BAD_REQUEST, errorCode);
        this.remainingAttempts = remainingAttempts;
    }
}
