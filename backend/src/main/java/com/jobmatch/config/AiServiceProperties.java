package com.jobmatch.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Getter
@Setter
@Component
@ConfigurationProperties(prefix = "app.ai-service")
public class AiServiceProperties {

    /** Base URL of the Python AI service. */
    private String baseUrl = "http://localhost:8001";

    /** Shared secret key for internal API calls. */
    private String internalKey;

    /** HTTP timeout in seconds for synchronous AI calls. */
    private int timeoutSeconds = 30;

    /** Connection timeout in milliseconds. */
    private int connectTimeoutMs = 5000;

    /** Read timeout in milliseconds for synchronous calls. */
    private int readTimeoutMs = 30000;
}
