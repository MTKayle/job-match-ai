package com.jobmatch.module.auth;

import com.jobmatch.core.exception.ConflictException;
import com.jobmatch.core.exception.ForbiddenException;
import com.jobmatch.core.exception.UnauthorizedException;
import com.jobmatch.core.security.JwtService;
import com.jobmatch.module.auth.dto.AuthResponse;
import com.jobmatch.module.auth.dto.LoginRequest;
import com.jobmatch.module.auth.dto.RegisterRequest;
import com.jobmatch.module.auth.dto.TokenResponse;
import com.jobmatch.module.auth.entity.RefreshToken;
import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.auth.entity.UserRole;
import com.jobmatch.module.auth.repository.RefreshTokenRepository;
import com.jobmatch.module.auth.repository.UserRepository;
import com.jobmatch.module.auth.service.AuthService;
import com.jobmatch.module.recruitment.entity.Company;
import com.jobmatch.module.recruitment.entity.RecruiterProfile;
import com.jobmatch.module.recruitment.repository.CompanyRepository;
import com.jobmatch.module.recruitment.repository.RecruiterProfileRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private RefreshTokenRepository refreshTokenRepository;

    @Mock
    private CompanyRepository companyRepository;

    @Mock
    private RecruiterProfileRepository recruiterProfileRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private JwtService jwtService;

    @InjectMocks
    private AuthService authService;

    private User sampleUser;
    private UUID userId;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        sampleUser = User.builder()
                .id(userId)
                .email("candidate@example.com")
                .passwordHash("hashed_password")
                .fullName("John Doe")
                .role(UserRole.CANDIDATE)
                .isActive(true)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
    }

    @Test
    @DisplayName("register: successful candidate registration")
    void register_Success() {
        RegisterRequest request = RegisterRequest.builder()
                .email("candidate@example.com")
                .password("StrongPassword123!")
                .fullName("John Doe")
                .role(UserRole.CANDIDATE)
                .build();

        when(userRepository.existsByEmail("candidate@example.com")).thenReturn(false);
        when(passwordEncoder.encode("StrongPassword123!")).thenReturn("hashed_password");
        when(userRepository.save(any(User.class))).thenReturn(sampleUser);
        when(jwtService.generateAccessToken(eq(userId), eq("candidate@example.com"), eq(UserRole.CANDIDATE)))
                .thenReturn("access_token_123");
        when(jwtService.generateRefreshToken(eq(userId)))
                .thenReturn(new JwtService.RefreshTokenData("raw_refresh", "jti_1", "hash_1", Instant.now().plus(14, ChronoUnit.DAYS)));
        when(jwtService.getAccessTokenExpirySeconds()).thenReturn(900L);

        AuthResponse response = authService.register(request);

        assertThat(response).isNotNull();
        assertThat(response.getUser().getEmail()).isEqualTo("candidate@example.com");
        assertThat(response.getUser().getRole()).isEqualTo(UserRole.CANDIDATE);
        assertThat(response.getTokens().getAccessToken()).isEqualTo("access_token_123");
        assertThat(response.getTokens().getRefreshToken()).isEqualTo("raw_refresh");
        verify(refreshTokenRepository).save(any(RefreshToken.class));
    }

    @Test
    @DisplayName("register: recruiter registration provisions Company and RecruiterProfile")
    void register_RecruiterProvisionsCompanyAndProfile() {
        UUID recId = UUID.randomUUID();
        User recUser = User.builder()
                .id(recId)
                .email("rec@example.com")
                .passwordHash("hashed_password")
                .fullName("Jane Recruiter")
                .role(UserRole.RECRUITER)
                .isActive(true)
                .build();
        Company company = Company.builder().id(UUID.randomUUID()).name("Acme Corp").build();

        RegisterRequest request = RegisterRequest.builder()
                .email("rec@example.com")
                .password("StrongPassword123!")
                .fullName("Jane Recruiter")
                .role(UserRole.RECRUITER)
                .companyName("  Acme Corp  ")
                .build();

        when(userRepository.existsByEmail("rec@example.com")).thenReturn(false);
        when(passwordEncoder.encode("StrongPassword123!")).thenReturn("hashed_password");
        when(userRepository.save(any(User.class))).thenReturn(recUser);
        when(companyRepository.findByNameIgnoreCase("Acme Corp")).thenReturn(Optional.empty());
        when(companyRepository.save(any(Company.class))).thenReturn(company);
        when(recruiterProfileRepository.save(any(RecruiterProfile.class))).thenAnswer(inv -> inv.getArgument(0));
        when(jwtService.generateAccessToken(eq(recId), eq("rec@example.com"), eq(UserRole.RECRUITER)))
                .thenReturn("access_token_rec");
        when(jwtService.generateRefreshToken(eq(recId)))
                .thenReturn(new JwtService.RefreshTokenData("raw_refresh", "jti_2", "hash_2", Instant.now().plus(14, ChronoUnit.DAYS)));
        when(jwtService.getAccessTokenExpirySeconds()).thenReturn(900L);

        AuthResponse response = authService.register(request);

        assertThat(response.getUser().getRole()).isEqualTo(UserRole.RECRUITER);
        verify(companyRepository).save(any(Company.class));
        verify(recruiterProfileRepository).save(any(RecruiterProfile.class));
    }

    @Test
    @DisplayName("register: forbid direct ADMIN registration")
    void register_ForbiddenWhenAdmin() {
        RegisterRequest request = RegisterRequest.builder()
                .email("admin@example.com")
                .password("AdminPass123!")
                .fullName("Admin User")
                .role(UserRole.ADMIN)
                .build();

        assertThatThrownBy(() -> authService.register(request))
                .isInstanceOf(ForbiddenException.class)
                .hasMessageContaining("ADMIN is not permitted");

        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("register: conflict when email already exists")
    void register_ConflictWhenEmailExists() {
        RegisterRequest request = RegisterRequest.builder()
                .email("candidate@example.com")
                .password("StrongPassword123!")
                .fullName("John Doe")
                .role(UserRole.CANDIDATE)
                .build();

        when(userRepository.existsByEmail("candidate@example.com")).thenReturn(true);

        assertThatThrownBy(() -> authService.register(request))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("already registered");

        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("login: successful login")
    void login_Success() {
        LoginRequest request = LoginRequest.builder()
                .email("candidate@example.com")
                .password("StrongPassword123!")
                .build();

        when(userRepository.findByEmail("candidate@example.com")).thenReturn(Optional.of(sampleUser));
        when(passwordEncoder.matches("StrongPassword123!", "hashed_password")).thenReturn(true);
        when(jwtService.generateAccessToken(eq(userId), eq("candidate@example.com"), eq(UserRole.CANDIDATE)))
                .thenReturn("access_token_123");
        when(jwtService.generateRefreshToken(eq(userId)))
                .thenReturn(new JwtService.RefreshTokenData("raw_refresh", "jti_1", "hash_1", Instant.now().plus(14, ChronoUnit.DAYS)));
        when(jwtService.getAccessTokenExpirySeconds()).thenReturn(900L);

        AuthResponse response = authService.login(request);

        assertThat(response).isNotNull();
        assertThat(response.getTokens().getAccessToken()).isEqualTo("access_token_123");
        verify(refreshTokenRepository).save(any(RefreshToken.class));
    }

    @Test
    @DisplayName("login: wrong password throws UnauthorizedException")
    void login_WrongPassword() {
        LoginRequest request = LoginRequest.builder()
                .email("candidate@example.com")
                .password("WrongPassword")
                .build();

        when(userRepository.findByEmail("candidate@example.com")).thenReturn(Optional.of(sampleUser));
        when(passwordEncoder.matches("WrongPassword", "hashed_password")).thenReturn(false);

        assertThatThrownBy(() -> authService.login(request))
                .isInstanceOf(UnauthorizedException.class)
                .hasMessageContaining("Invalid email or password");
    }

    @Test
    @DisplayName("login: deactivated user throws UnauthorizedException")
    void login_DeactivatedUser() {
        sampleUser.setActive(false);
        LoginRequest request = LoginRequest.builder()
                .email("candidate@example.com")
                .password("StrongPassword123!")
                .build();

        when(userRepository.findByEmail("candidate@example.com")).thenReturn(Optional.of(sampleUser));
        when(passwordEncoder.matches("StrongPassword123!", "hashed_password")).thenReturn(true);

        assertThatThrownBy(() -> authService.login(request))
                .isInstanceOf(UnauthorizedException.class)
                .hasMessageContaining("deactivated");
    }

    @Test
    @DisplayName("refresh: successful token rotation")
    void refresh_Success() {
        String rawToken = "raw_refresh_token";
        String tokenHash = "token_hash_123";

        RefreshToken oldToken = RefreshToken.builder()
                .id(UUID.randomUUID())
                .user(sampleUser)
                .jti("jti_old")
                .tokenHash(tokenHash)
                .expiresAt(Instant.now().plus(7, ChronoUnit.DAYS))
                .build();

        when(jwtService.hashToken(rawToken)).thenReturn(tokenHash);
        when(refreshTokenRepository.findByTokenHashAndRevokedAtIsNull(tokenHash))
                .thenReturn(Optional.of(oldToken));
        when(jwtService.generateAccessToken(eq(userId), eq("candidate@example.com"), eq(UserRole.CANDIDATE)))
                .thenReturn("new_access_token");
        when(jwtService.generateRefreshToken(eq(userId)))
                .thenReturn(new JwtService.RefreshTokenData("new_raw_refresh", "jti_new", "hash_new", Instant.now().plus(14, ChronoUnit.DAYS)));
        when(jwtService.getAccessTokenExpirySeconds()).thenReturn(900L);

        TokenResponse response = authService.refresh(rawToken);

        assertThat(response.getAccessToken()).isEqualTo("new_access_token");
        assertThat(response.getRefreshToken()).isEqualTo("new_raw_refresh");
        assertThat(oldToken.getRevokedAt()).isNotNull();
        verify(refreshTokenRepository).save(oldToken);
    }

    @Test
    @DisplayName("refresh: expired token throws UnauthorizedException")
    void refresh_ExpiredToken() {
        String rawToken = "raw_refresh_token";
        String tokenHash = "token_hash_123";

        RefreshToken expiredToken = RefreshToken.builder()
                .id(UUID.randomUUID())
                .user(sampleUser)
                .jti("jti_old")
                .tokenHash(tokenHash)
                .expiresAt(Instant.now().minus(1, ChronoUnit.DAYS))
                .build();

        when(jwtService.hashToken(rawToken)).thenReturn(tokenHash);
        when(refreshTokenRepository.findByTokenHashAndRevokedAtIsNull(tokenHash))
                .thenReturn(Optional.of(expiredToken));

        assertThatThrownBy(() -> authService.refresh(rawToken))
                .isInstanceOf(UnauthorizedException.class)
                .hasMessageContaining("expired");
    }

    @Test
    @DisplayName("logout: revokes active refresh token")
    void logout_RevokesToken() {
        String rawToken = "raw_refresh_token";
        String tokenHash = "token_hash_123";

        RefreshToken activeToken = RefreshToken.builder()
                .id(UUID.randomUUID())
                .user(sampleUser)
                .jti("jti_active")
                .tokenHash(tokenHash)
                .expiresAt(Instant.now().plus(7, ChronoUnit.DAYS))
                .build();

        when(jwtService.hashToken(rawToken)).thenReturn(tokenHash);
        when(refreshTokenRepository.findByTokenHashAndRevokedAtIsNull(tokenHash))
                .thenReturn(Optional.of(activeToken));

        authService.logout(rawToken);

        assertThat(activeToken.getRevokedAt()).isNotNull();
        verify(refreshTokenRepository).save(activeToken);
    }
}
