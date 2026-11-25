package com.jobmatch.core.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

@Component
public class InternalApiAuthenticationFilter extends OncePerRequestFilter {

    private static final String INTERNAL_KEY_HEADER = "X-Internal-Key";

    @Value("${app.ai-service.internal-key}")
    private String configuredInternalKey;

    @Override
    protected void doFilterInternal(
            @NonNull HttpServletRequest request,
            @NonNull HttpServletResponse response,
            @NonNull FilterChain filterChain
    ) throws ServletException, IOException {
        String path = request.getRequestURI();

        if (path.startsWith("/internal/")) {
            String headerKey = request.getHeader(INTERNAL_KEY_HEADER);
            boolean valid = headerKey != null
                    && configuredInternalKey != null
                    && MessageDigest.isEqual(
                            headerKey.getBytes(StandardCharsets.UTF_8),
                            configuredInternalKey.getBytes(StandardCharsets.UTF_8)
                    );
            if (!valid) {
                response.setStatus(HttpStatus.UNAUTHORIZED.value());
                response.getWriter().write("Unauthorized internal access");
                return;
            }
        }

        filterChain.doFilter(request, response);
    }
}
