package com.jobmatch.module.auth.controller;

import com.jobmatch.module.auth.dto.OAuthExchangeResponse;
import com.jobmatch.module.auth.service.OAuthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.UriComponentsBuilder;

import java.time.Duration;
import java.util.Map;

@Slf4j
@Tag(name = "OAuth2 Authentication", description = "Google and GitHub stateless OAuth2 login endpoints")
@RestController
@RequestMapping("/api/v1/auth/oauth")
@RequiredArgsConstructor
public class OAuthController {

    private final OAuthService oauthService;

    @Value("${app.jwt.cookie-secure:false}")
    private boolean cookieSecure;

    @Operation(summary = "Check configured OAuth providers")
    @GetMapping("/providers")
    public ResponseEntity<Map<String, Boolean>> getProviders() {
        return ResponseEntity.ok(oauthService.getEnabledProviders());
    }

    @Operation(summary = "Redirect user to Google or GitHub OAuth consent screen")
    @GetMapping("/{provider}/authorize")
    public ResponseEntity<Void> authorize(
            @PathVariable("provider") String provider,
            @RequestParam(value = "role", defaultValue = "CANDIDATE") String role
    ) {
        String authUrl = oauthService.buildAuthorizationUrl(provider, role);
        return ResponseEntity.status(HttpStatus.FOUND)
                .header(HttpHeaders.LOCATION, authUrl)
                .build();
    }

    @Operation(summary = "Handle OAuth provider callback and issue one-time frontend exchange code")
    @GetMapping("/{provider}/callback")
    public ResponseEntity<Void> callback(
            @PathVariable("provider") String provider,
            @RequestParam(value = "code", required = false) String code,
            @RequestParam(value = "state", required = false) String state,
            @RequestParam(value = "error", required = false) String error
    ) {
        if (StringUtils.hasText(error)) {
            String errRedirect = UriComponentsBuilder.fromHttpUrl(oauthService.getFrontendRedirectUrl())
                    .queryParam("error", error)
                    .build()
                    .toUriString();
            return ResponseEntity.status(HttpStatus.FOUND)
                    .header(HttpHeaders.LOCATION, errRedirect)
                    .build();
        }

        try {
            String targetRedirect = oauthService.handleCallback(provider, code, state);
            return ResponseEntity.status(HttpStatus.FOUND)
                    .header(HttpHeaders.LOCATION, targetRedirect)
                    .build();
        } catch (Exception ex) {
            log.warn("OAuth callback failed for provider {}: {}", provider, ex.getMessage());
            String errRedirect = UriComponentsBuilder.fromHttpUrl(oauthService.getFrontendRedirectUrl())
                    .queryParam("error", ex.getMessage() != null ? ex.getMessage() : "oauth_failed")
                    .build()
                    .toUriString();
            return ResponseEntity.status(HttpStatus.FOUND)
                    .header(HttpHeaders.LOCATION, errRedirect)
                    .build();
        }
    }

    @Operation(summary = "Exchange one-time OAuth code for JWT + HttpOnly cookies")
    @PostMapping("/exchange")
    public ResponseEntity<OAuthExchangeResponse> exchange(@RequestBody Map<String, String> body) {
        String code = body != null ? body.get("code") : null;
        OAuthExchangeResponse response = oauthService.exchangeCode(code);

        ResponseCookie accessCookie = ResponseCookie.from("accessToken", response.getTokens().getAccessToken())
                .httpOnly(true)
                .secure(cookieSecure)
                .path("/")
                .maxAge(response.getTokens().getExpiresInSeconds() > 0 ? response.getTokens().getExpiresInSeconds() : 7200)
                .sameSite("Lax")
                .build();
        ResponseCookie refreshCookie = ResponseCookie.from("refreshToken", response.getTokens().getRefreshToken())
                .httpOnly(true)
                .secure(cookieSecure)
                .path("/api/v1/auth")
                .maxAge(Duration.ofDays(14))
                .sameSite("Lax")
                .build();

        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, accessCookie.toString())
                .header(HttpHeaders.SET_COOKIE, refreshCookie.toString())
                .body(response);
    }
}
