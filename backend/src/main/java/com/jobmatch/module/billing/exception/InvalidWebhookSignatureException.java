package com.jobmatch.module.billing.exception;

/**
 * Thrown when PayOS webhook HMAC signature verification fails.
 * Should result in HTTP 400 (not 500) to tell PayOS not to retry.
 */
public class InvalidWebhookSignatureException extends RuntimeException {

    public InvalidWebhookSignatureException(String message) {
        super(message);
    }
}
