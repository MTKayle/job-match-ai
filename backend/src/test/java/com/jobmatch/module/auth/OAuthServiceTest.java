package com.jobmatch.module.auth;

import com.jobmatch.core.exception.BadRequestException;
import com.jobmatch.core.exception.UnauthorizedException;
import com.jobmatch.module.auth.dto.AuthResponse;
import com.jobmatch.module.auth.dto.OAuthExchangeResponse;
import com.jobmatch.module.auth.dto.TokenResponse;
import com.jobmatch.module.auth.dto.UserResponse;
import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.auth.entity.UserOAuthAccount;
import com.jobmatch.module.auth.entity.UserRole;
import com.jobmatch.module.auth.repository.UserOAuthAccountRepository;
import com.jobmatch.module.auth.repository.UserRepository;
import com.jobmatch.module.auth.service.AuthService;
import com.jobmatch.module.auth.service.OAuthService;
import com.jobmatch.module.candidate.entity.CandidateProfile;
import com.jobmatch.module.candidate.repository.CandidateProfileRepository;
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
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class OAuthServiceTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private UserOAuthAccountRepository oauthAccountRepository;
    @Mock
    private CandidateProfileRepository candidateProfileRepository;
    @Mock
    private CompanyRepository companyRepository;
    @Mock
    private RecruiterProfileRepository recruiterProfileRepository;
    @Mock
    private AuthService authService;

    @InjectMocks
    private OAuthService oauthService;

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(oauthService, "stateSigningSecret", "test-secret-key-at-least-32-chars-long");
        ReflectionTestUtils.setField(oauthService, "frontendRedirectUrl", "http://localhost:3000/auth/callback");
        ReflectionTestUtils.setField(oauthService, "backendBaseUrl", "http://localhost:8180");
        ReflectionTestUtils.setField(oauthService, "googleClientId", "google-client-id");
        ReflectionTestUtils.setField(oauthService, "googleClientSecret", "google-client-secret");
        ReflectionTestUtils.setField(oauthService, "githubClientId", "");
        ReflectionTestUtils.setField(oauthService, "githubClientSecret", "");
    }

    @Test
    @DisplayName("getEnabledProviders reports configured status per provider")
    void getEnabledProviders_ReportsConfiguredStatus() {
        Map<String, Boolean> status = oauthService.getEnabledProviders();
        assertThat(status.get("google")).isTrue();
        assertThat(status.get("github")).isFalse();
    }

    @Test
    @DisplayName("buildAuthorizationUrl builds Google consent URL and sanitizes ADMIN role")
    void buildAuthorizationUrl_GoogleAndSanitizesAdmin() {
        String url = oauthService.buildAuthorizationUrl("google", "ADMIN");
        assertThat(url).startsWith("https://accounts.google.com/o/oauth2/v2/auth");
        assertThat(url).contains("client_id=google-client-id");
        assertThat(url).contains("http://localhost:8180/api/v1/auth/oauth/google/callback");
    }

    @Test
    @DisplayName("buildAuthorizationUrl throws when provider is not configured")
    void buildAuthorizationUrl_ThrowsWhenUnconfigured() {
        assertThatThrownBy(() -> oauthService.buildAuthorizationUrl("github", "CANDIDATE"))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("not configured");
    }

    @Test
    @DisplayName("completeOAuthLogin creates new Candidate and profile cleanly")
    void completeOAuthLogin_NewCandidate() {
        OAuthService.OAuthProfile profile = new OAuthService.OAuthProfile(
                "google", "sub-123", "newcand@gmail.com", "Nguyen Van A", "https://avatar.test/a.png"
        );

        when(oauthAccountRepository.findByProviderAndProviderUserId("google", "sub-123"))
                .thenReturn(Optional.empty());
        when(userRepository.findByEmail("newcand@gmail.com")).thenReturn(Optional.empty());
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(UUID.randomUUID());
            return u;
        });

        OAuthService.CompletedOAuthResult res = oauthService.completeOAuthLogin(profile, UserRole.CANDIDATE);

        assertThat(res.isNewUser()).isTrue();
        assertThat(res.user().getRole()).isEqualTo(UserRole.CANDIDATE);
        verify(candidateProfileRepository).save(any(CandidateProfile.class));
        verify(oauthAccountRepository).save(any(UserOAuthAccount.class));
    }

    @Test
    @DisplayName("completeOAuthLogin creates new Recruiter and provisions Company + RecruiterProfile")
    void completeOAuthLogin_NewRecruiter() {
        OAuthService.OAuthProfile profile = new OAuthService.OAuthProfile(
                "github", "gh-999", "hr@startup.io", "Tech Lead HR", null
        );

        when(oauthAccountRepository.findByProviderAndProviderUserId("github", "gh-999"))
                .thenReturn(Optional.empty());
        when(userRepository.findByEmail("hr@startup.io")).thenReturn(Optional.empty());
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(UUID.randomUUID());
            return u;
        });
        when(companyRepository.findByNameIgnoreCase("Tech Lead HR Company")).thenReturn(Optional.empty());
        when(companyRepository.save(any(Company.class))).thenAnswer(inv -> inv.getArgument(0));

        OAuthService.CompletedOAuthResult res = oauthService.completeOAuthLogin(profile, UserRole.RECRUITER);

        assertThat(res.isNewUser()).isTrue();
        assertThat(res.user().getRole()).isEqualTo(UserRole.RECRUITER);
        verify(companyRepository).save(any(Company.class));
        verify(recruiterProfileRepository).save(any(RecruiterProfile.class));
    }

    @Test
    @DisplayName("completeOAuthLogin links existing email user without creating duplicate user")
    void completeOAuthLogin_LinksExistingEmail() {
        User existing = User.builder()
                .id(UUID.randomUUID())
                .email("existing@gmail.com")
                .fullName("Existing User")
                .role(UserRole.CANDIDATE)
                .isActive(true)
                .build();

        OAuthService.OAuthProfile profile = new OAuthService.OAuthProfile(
                "google", "sub-456", "existing@gmail.com", "Existing User", "https://avatar.test/b.png"
        );

        when(oauthAccountRepository.findByProviderAndProviderUserId("google", "sub-456"))
                .thenReturn(Optional.empty());
        when(userRepository.findByEmail("existing@gmail.com")).thenReturn(Optional.of(existing));

        OAuthService.CompletedOAuthResult res = oauthService.completeOAuthLogin(profile, UserRole.CANDIDATE);

        assertThat(res.isNewUser()).isFalse();
        assertThat(res.user().getId()).isEqualTo(existing.getId());
        verify(oauthAccountRepository).save(any(UserOAuthAccount.class));
    }

    @Test
    @DisplayName("exchangeCode issues tokens once and rejects reuse")
    void exchangeCode_SingleUse() {
        UUID uid = UUID.randomUUID();
        User user = User.builder()
                .id(uid)
                .email("oauth@gmail.com")
                .fullName("OAuth User")
                .role(UserRole.CANDIDATE)
                .isActive(true)
                .build();

        AuthResponse mockAuth = AuthResponse.builder()
                .tokens(TokenResponse.builder()
                        .accessToken("jwt-access")
                        .refreshToken("jwt-refresh")
                        .expiresInSeconds(7200)
                        .build())
                .user(UserResponse.fromEntity(user))
                .build();

        when(userRepository.findByIdAndIsActiveTrue(uid)).thenReturn(Optional.of(user));
        when(authService.issueAuthResponseForUser(user)).thenReturn(mockAuth);

        String code = oauthService.createOneTimeCode(uid, true, "https://avatar.test/c.png");
        OAuthExchangeResponse first = oauthService.exchangeCode(code);

        assertThat(first.getTokens().getAccessToken()).isEqualTo("jwt-access");
        assertThat(first.isNewUser()).isTrue();

        assertThatThrownBy(() -> oauthService.exchangeCode(code))
                .isInstanceOf(UnauthorizedException.class)
                .hasMessageContaining("Invalid or expired");
    }
}
