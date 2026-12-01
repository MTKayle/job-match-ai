package com.jobmatch.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Getter
@Setter
@Component
@ConfigurationProperties(prefix = "app.jwt")
public class JwtProperties {

    /** Shared HMAC-SHA secret key — must be >= 256 bits (32 chars). */
    private String secret;

    /** Access token validity in minutes. Default: 120 (2 hours). */
    private int accessTokenExpiryMinutes = 120;

    /** Refresh token validity in days. Default: 14. */
    private int refreshTokenExpiryDays = 14;

    /** Whether auth cookies require HTTPS. Set COOKIE_SECURE=true in production. */
    private boolean cookieSecure = false;
}
