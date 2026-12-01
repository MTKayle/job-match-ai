package com.jobmatch.module.auth.controller;

import com.jobmatch.core.security.UserPrincipal;
import com.jobmatch.module.auth.dto.AuthResponse;
import com.jobmatch.module.auth.dto.ForgotPasswordRequest;
import com.jobmatch.module.auth.dto.ForgotPasswordResponse;
import com.jobmatch.module.auth.dto.LoginRequest;
import com.jobmatch.module.auth.dto.RefreshTokenRequest;
import com.jobmatch.module.auth.dto.RegisterRequest;
import com.jobmatch.module.auth.dto.ResetPasswordRequest;
import com.jobmatch.module.auth.dto.TokenResponse;
import com.jobmatch.module.auth.dto.UserResponse;
import com.jobmatch.module.auth.dto.VerifyOtpRequest;
import com.jobmatch.module.auth.dto.VerifyOtpResponse;
import com.jobmatch.module.auth.service.AuthService;
import com.jobmatch.module.auth.service.PasswordResetService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.util.Map;

@Tag(name = "Authentication", description = "Endpoints for user registration, login, token refresh, and logout")
@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService AuthService;
    private final PasswordResetService passwordResetService;

    @Value("${app.jwt.cookie-secure:false}")
    private boolean cookieSecure;

    @Operation(summary = "Register a new user (Candidate or Recruiter)")
    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
        AuthResponse response = AuthService.register(request);
        ResponseCookie accessCookie = createAccessCookie(response.getTokens().getAccessToken(), response.getTokens().getExpiresInSeconds());
        ResponseCookie refreshCookie = createRefreshCookie(response.getTokens().getRefreshToken());

        return ResponseEntity.status(HttpStatus.CREATED)
                .header(HttpHeaders.SET_COOKIE, accessCookie.toString())
                .header(HttpHeaders.SET_COOKIE, refreshCookie.toString())
                .body(response);
    }

    @Operation(summary = "Login with email and password")
    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
        AuthResponse response = AuthService.login(request);
        ResponseCookie accessCookie = createAccessCookie(response.getTokens().getAccessToken(), response.getTokens().getExpiresInSeconds());
        ResponseCookie refreshCookie = createRefreshCookie(response.getTokens().getRefreshToken());

        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, accessCookie.toString())
                .header(HttpHeaders.SET_COOKIE, refreshCookie.toString())
                .body(response);
    }

    @Operation(summary = "Refresh access token using refresh token")
    @PostMapping("/refresh")
    public ResponseEntity<TokenResponse> refresh(
            @RequestBody(required = false) RefreshTokenRequest request,
            @CookieValue(name = "refreshToken", required = false) String refreshTokenCookie
    ) {
        String rawToken = (request != null && StringUtils.hasText(request.getRefreshToken()))
                ? request.getRefreshToken()
                : refreshTokenCookie;

        if (!StringUtils.hasText(rawToken)) {
            throw new com.jobmatch.core.exception.UnauthorizedException("Refresh token is required", "MISSING_REFRESH_TOKEN");
        }

        TokenResponse response = AuthService.refresh(rawToken);
        ResponseCookie accessCookie = createAccessCookie(response.getAccessToken(), response.getExpiresInSeconds());
        ResponseCookie refreshCookie = createRefreshCookie(response.getRefreshToken());

        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, accessCookie.toString())
                .header(HttpHeaders.SET_COOKIE, refreshCookie.toString())
                .body(response);
    }

    @Operation(summary = "Logout and revoke refresh token")
    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
            @RequestBody(required = false) RefreshTokenRequest request,
            @CookieValue(name = "refreshToken", required = false) String refreshTokenCookie
    ) {
        String rawToken = (request != null && StringUtils.hasText(request.getRefreshToken()))
                ? request.getRefreshToken()
                : refreshTokenCookie;

        if (StringUtils.hasText(rawToken)) {
            AuthService.logout(rawToken);
        }

        ResponseCookie deleteAccessCookie = createDeleteCookie("accessToken", "/");
        ResponseCookie deleteRefreshCookie = createDeleteCookie("refreshToken", "/api/v1/auth");

        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, deleteAccessCookie.toString())
                .header(HttpHeaders.SET_COOKIE, deleteRefreshCookie.toString())
                .build();
    }

    @Operation(summary = "Request forgot-password 6-digit OTP via email (async Kafka)")
    @PostMapping("/forgot-password")
    public ResponseEntity<ForgotPasswordResponse> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        return ResponseEntity.ok(passwordResetService.requestOtp(request, false));
    }

    @Operation(summary = "Resend forgot-password 6-digit OTP with cooldown and hourly limit")
    @PostMapping("/forgot-password/resend")
    public ResponseEntity<ForgotPasswordResponse> resendForgotPasswordOtp(@Valid @RequestBody ForgotPasswordRequest request) {
        return ResponseEntity.ok(passwordResetService.requestOtp(request, true));
    }

    @Operation(summary = "Verify forgot-password 6-digit OTP and issue one-time reset token")
    @PostMapping("/forgot-password/verify-otp")
    public ResponseEntity<VerifyOtpResponse> verifyForgotPasswordOtp(@Valid @RequestBody VerifyOtpRequest request) {
        return ResponseEntity.ok(passwordResetService.verifyOtp(request));
    }

    @Operation(summary = "Reset user password using verified one-time reset token")
    @PostMapping("/forgot-password/reset")
    public ResponseEntity<Map<String, Object>> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        passwordResetService.resetPassword(request);
        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Mật khẩu đã được đặt lại thành công. Vui lòng đăng nhập lại."
        ));
    }

    private ResponseCookie createAccessCookie(String token, long maxAgeSeconds) {
        return ResponseCookie.from("accessToken", token)
                .httpOnly(true)
                .secure(cookieSecure)
                .path("/")
                .maxAge(maxAgeSeconds > 0 ? maxAgeSeconds : 7200)
                .sameSite("Lax")
                .build();
    }

    private ResponseCookie createRefreshCookie(String token) {
        return ResponseCookie.from("refreshToken", token)
                .httpOnly(true)
                .secure(cookieSecure)
                .path("/api/v1/auth")
                .maxAge(Duration.ofDays(14))
                .sameSite("Lax")
                .build();
    }

    private ResponseCookie createDeleteCookie(String name, String path) {
        return ResponseCookie.from(name, "")
                .httpOnly(true)
                .secure(cookieSecure)
                .path(path)
                .maxAge(0)
                .sameSite("Lax")
                .build();
    }

    @Operation(summary = "Get current authenticated user profile", security = @SecurityRequirement(name = "BearerAuth"))
    @GetMapping("/me")
    public ResponseEntity<UserResponse> getCurrentUser(@AuthenticationPrincipal UserPrincipal principal) {
        if (principal == null) {
            throw new com.jobmatch.core.exception.UnauthorizedException("User is not authenticated", "UNAUTHENTICATED");
        }
        UserResponse response = AuthService.getCurrentUser(principal.getId());
        return ResponseEntity.ok(response);
    }
}
