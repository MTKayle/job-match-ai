package com.jobmatch.module.auth;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.jobmatch.core.exception.ConflictException;
import com.jobmatch.core.exception.ForbiddenException;
import com.jobmatch.core.exception.GlobalExceptionHandler;
import com.jobmatch.core.exception.UnauthorizedException;
import com.jobmatch.core.security.JwtAuthenticationFilter;
import com.jobmatch.core.security.JwtService;
import com.jobmatch.core.security.UserDetailsServiceImpl;
import com.jobmatch.core.security.UserPrincipal;
import com.jobmatch.module.auth.controller.AuthController;
import com.jobmatch.module.auth.dto.AuthResponse;
import com.jobmatch.module.auth.dto.LoginRequest;
import com.jobmatch.module.auth.dto.RefreshTokenRequest;
import com.jobmatch.module.auth.dto.RegisterRequest;
import com.jobmatch.module.auth.dto.TokenResponse;
import com.jobmatch.module.auth.dto.UserResponse;
import com.jobmatch.module.auth.entity.UserRole;
import com.jobmatch.module.auth.service.AuthService;
import com.jobmatch.module.auth.service.PasswordResetService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.List;

@WebMvcTest(controllers = AuthController.class)
@AutoConfigureMockMvc(addFilters = false)
@Import({GlobalExceptionHandler.class, AuthControllerTest.TestConfig.class})
class AuthControllerTest {

    @TestConfiguration
    static class TestConfig implements WebMvcConfigurer {
        @Override
        public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
            resolvers.add(new HandlerMethodArgumentResolver() {
                @Override
                public boolean supportsParameter(org.springframework.core.MethodParameter parameter) {
                    return parameter.hasParameterAnnotation(org.springframework.security.core.annotation.AuthenticationPrincipal.class)
                            && parameter.getParameterType().equals(UserPrincipal.class);
                }

                @Override
                public Object resolveArgument(
                        org.springframework.core.MethodParameter parameter,
                        org.springframework.web.method.support.ModelAndViewContainer mavContainer,
                        org.springframework.web.context.request.NativeWebRequest webRequest,
                        org.springframework.web.bind.support.WebDataBinderFactory binderFactory) {
                    jakarta.servlet.http.HttpServletRequest req = (jakarta.servlet.http.HttpServletRequest) webRequest.getNativeRequest();
                    jakarta.servlet.http.HttpSession session = req.getSession(false);
                    if (session != null) {
                        org.springframework.security.core.context.SecurityContext sc =
                                (org.springframework.security.core.context.SecurityContext) session.getAttribute("SPRING_SECURITY_CONTEXT");
                        if (sc != null && sc.getAuthentication() != null && sc.getAuthentication().getPrincipal() instanceof UserPrincipal up) {
                            return up;
                        }
                    }
                    org.springframework.security.core.context.SecurityContext sc = org.springframework.security.core.context.SecurityContextHolder.getContext();
                    if (sc != null && sc.getAuthentication() != null && sc.getAuthentication().getPrincipal() instanceof UserPrincipal up) {
                        return up;
                    }
                    return null;
                }
            });
        }
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private AuthService authService;

    @MockBean
    private PasswordResetService passwordResetService;

    @MockBean
    private JwtService jwtService;

    @MockBean
    private UserDetailsServiceImpl userDetailsService;

    @MockBean
    private JwtAuthenticationFilter jwtAuthenticationFilter;

    @Test
    @DisplayName("POST /api/v1/auth/register -> 201 Created")
    void register_Success() throws Exception {
        RegisterRequest request = RegisterRequest.builder()
                .email("test@example.com")
                .password("Password123!")
                .fullName("Test User")
                .role(UserRole.CANDIDATE)
                .build();

        UUID userId = UUID.randomUUID();
        AuthResponse response = AuthResponse.builder()
                .user(UserResponse.builder()
                        .id(userId)
                        .email("test@example.com")
                        .fullName("Test User")
                        .role(UserRole.CANDIDATE)
                        .isActive(true)
                        .createdAt(Instant.now())
                        .build())
                .tokens(TokenResponse.builder()
                        .accessToken("access_token")
                        .refreshToken("refresh_token")
                        .tokenType("Bearer")
                        .expiresInSeconds(900)
                        .build())
                .build();

        when(authService.register(any(RegisterRequest.class))).thenReturn(response);

        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.email").value("test@example.com"))
                .andExpect(jsonPath("$.tokens.accessToken").value("access_token"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/register with invalid email -> 400 Bad Request")
    void register_InvalidEmail() throws Exception {
        RegisterRequest request = RegisterRequest.builder()
                .email("invalid-email")
                .password("Password123!")
                .fullName("Test User")
                .role(UserRole.CANDIDATE)
                .build();

        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_ERROR"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/register with short password -> 400 Bad Request")
    void register_ShortPassword() throws Exception {
        RegisterRequest request = RegisterRequest.builder()
                .email("test@example.com")
                .password("short")
                .fullName("Test User")
                .role(UserRole.CANDIDATE)
                .build();

        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_ERROR"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/register when email exists -> 409 Conflict")
    void register_EmailConflict() throws Exception {
        RegisterRequest request = RegisterRequest.builder()
                .email("existing@example.com")
                .password("Password123!")
                .fullName("Existing User")
                .role(UserRole.CANDIDATE)
                .build();

        when(authService.register(any(RegisterRequest.class)))
                .thenThrow(new ConflictException("Email is already registered", "EMAIL_ALREADY_EXISTS"));

        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("EMAIL_ALREADY_EXISTS"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/register as ADMIN -> 403 Forbidden")
    void register_AdminForbidden() throws Exception {
        RegisterRequest request = RegisterRequest.builder()
                .email("admin@example.com")
                .password("Password123!")
                .fullName("Admin User")
                .role(UserRole.ADMIN)
                .build();

        when(authService.register(any(RegisterRequest.class)))
                .thenThrow(new ForbiddenException("Direct registration as ADMIN is not permitted", "ADMIN_REGISTRATION_FORBIDDEN"));

        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("ADMIN_REGISTRATION_FORBIDDEN"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/login -> 200 OK")
    void login_Success() throws Exception {
        LoginRequest request = LoginRequest.builder()
                .email("test@example.com")
                .password("Password123!")
                .build();

        UUID userId = UUID.randomUUID();
        AuthResponse response = AuthResponse.builder()
                .user(UserResponse.builder()
                        .id(userId)
                        .email("test@example.com")
                        .fullName("Test User")
                        .role(UserRole.CANDIDATE)
                        .isActive(true)
                        .createdAt(Instant.now())
                        .build())
                .tokens(TokenResponse.builder()
                        .accessToken("access_token")
                        .refreshToken("refresh_token")
                        .tokenType("Bearer")
                        .expiresInSeconds(900)
                        .build())
                .build();

        when(authService.login(any(LoginRequest.class))).thenReturn(response);

        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tokens.accessToken").value("access_token"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/login invalid credentials -> 401 Unauthorized")
    void login_InvalidCredentials() throws Exception {
        LoginRequest request = LoginRequest.builder()
                .email("test@example.com")
                .password("WrongPassword")
                .build();

        when(authService.login(any(LoginRequest.class)))
                .thenThrow(new UnauthorizedException("Invalid email or password", "INVALID_CREDENTIALS"));

        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("INVALID_CREDENTIALS"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/refresh -> 200 OK")
    void refresh_Success() throws Exception {
        RefreshTokenRequest request = RefreshTokenRequest.builder()
                .refreshToken("valid_refresh_token")
                .build();

        TokenResponse tokenResponse = TokenResponse.builder()
                .accessToken("new_access_token")
                .refreshToken("new_refresh_token")
                .tokenType("Bearer")
                .expiresInSeconds(900)
                .build();

        when(authService.refresh("valid_refresh_token")).thenReturn(tokenResponse);

        mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").value("new_access_token"))
                .andExpect(jsonPath("$.refreshToken").value("new_refresh_token"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/logout -> 204 No Content")
    void logout_Success() throws Exception {
        RefreshTokenRequest request = RefreshTokenRequest.builder()
                .refreshToken("valid_refresh_token")
                .build();

        doNothing().when(authService).logout("valid_refresh_token");

        mockMvc.perform(post("/api/v1/auth/logout")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isNoContent());
    }

    @Test
    @DisplayName("GET /api/v1/auth/me -> 200 OK with authenticated user")
    void getCurrentUser_Success() throws Exception {
        UUID userId = UUID.randomUUID();
        UserPrincipal principal = new UserPrincipal(userId, "me@example.com", "pass", UserRole.CANDIDATE, true);
        UsernamePasswordAuthenticationToken authentication =
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());

        UserResponse userResponse = UserResponse.builder()
                .id(userId)
                .email("me@example.com")
                .fullName("Current User")
                .role(UserRole.CANDIDATE)
                .isActive(true)
                .createdAt(Instant.now())
                .build();

        when(authService.getCurrentUser(userId)).thenReturn(userResponse);

        mockMvc.perform(get("/api/v1/auth/me")
                        .with(user(principal)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(userId.toString()))
                .andExpect(jsonPath("$.email").value("me@example.com"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/forgot-password -> 200 OK")
    void forgotPassword_Success() throws Exception {
        var resp = com.jobmatch.module.auth.dto.ForgotPasswordResponse.builder()
                .message("OTP sent")
                .otpExpirySeconds(300)
                .resendCooldownSeconds(60)
                .resendsRemainingInWindow(4)
                .maxAttempts(5)
                .build();
        when(passwordResetService.requestOtp(any(), eq(false))).thenReturn(resp);

        mockMvc.perform(post("/api/v1/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"user@example.com\",\"locale\":\"vi\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.otpExpirySeconds").value(300))
                .andExpect(jsonPath("$.resendCooldownSeconds").value(60))
                .andExpect(jsonPath("$.resendsRemainingInWindow").value(4));
    }

    @Test
    @DisplayName("POST /api/v1/auth/forgot-password/resend -> 429 Too Many Requests during cooldown")
    void resendForgotPasswordOtp_Cooldown_Returns429() throws Exception {
        when(passwordResetService.requestOtp(any(), eq(true)))
                .thenThrow(new com.jobmatch.core.exception.TooManyRequestsException(
                        "Please wait 45s", "OTP_RESEND_COOLDOWN", 45L
                ));

        mockMvc.perform(post("/api/v1/auth/forgot-password/resend")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"user@example.com\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.errorCode").value("OTP_RESEND_COOLDOWN"))
                .andExpect(jsonPath("$.retryAfterSeconds").value(45));
    }

    @Test
    @DisplayName("POST /api/v1/auth/forgot-password/verify-otp -> 200 OK")
    void verifyForgotPasswordOtp_Success() throws Exception {
        var resp = com.jobmatch.module.auth.dto.VerifyOtpResponse.builder()
                .verified(true)
                .resetToken("reset-tok-123")
                .resetTokenExpirySeconds(600)
                .build();
        when(passwordResetService.verifyOtp(any())).thenReturn(resp);

        mockMvc.perform(post("/api/v1/auth/forgot-password/verify-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"user@example.com\",\"otp\":\"123456\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(true))
                .andExpect(jsonPath("$.resetToken").value("reset-tok-123"));
    }

    @Test
    @DisplayName("POST /api/v1/auth/forgot-password/reset -> 200 OK")
    void resetPassword_Success() throws Exception {
        doNothing().when(passwordResetService).resetPassword(any());

        mockMvc.perform(post("/api/v1/auth/forgot-password/reset")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"user@example.com\",\"resetToken\":\"tok\",\"newPassword\":\"NewPass123!\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }
}
