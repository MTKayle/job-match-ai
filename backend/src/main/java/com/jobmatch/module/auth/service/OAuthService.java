package com.jobmatch.module.auth.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.jobmatch.core.exception.BadRequestException;
import com.jobmatch.core.exception.UnauthorizedException;
import com.jobmatch.module.auth.dto.AuthResponse;
import com.jobmatch.module.auth.dto.OAuthExchangeResponse;
import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.auth.entity.UserOAuthAccount;
import com.jobmatch.module.auth.entity.UserRole;
import com.jobmatch.module.auth.repository.UserOAuthAccountRepository;
import com.jobmatch.module.auth.repository.UserRepository;
import com.jobmatch.module.candidate.entity.CandidateProfile;
import com.jobmatch.module.candidate.repository.CandidateProfileRepository;
import com.jobmatch.module.recruitment.entity.Company;
import com.jobmatch.module.recruitment.entity.RecruiterProfile;
import com.jobmatch.module.recruitment.repository.CompanyRepository;
import com.jobmatch.module.recruitment.repository.RecruiterProfileRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.util.StringUtils;
import org.springframework.web.reactive.function.BodyInserters;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.util.UriComponentsBuilder;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Slf4j
@Service
@RequiredArgsConstructor
public class OAuthService {

    private static final long STATE_TTL_SECONDS = 300;
    private static final long EXCHANGE_TTL_SECONDS = 60;

    private final UserRepository userRepository;
    private final UserOAuthAccountRepository oauthAccountRepository;
    private final CandidateProfileRepository candidateProfileRepository;
    private final CompanyRepository companyRepository;
    private final RecruiterProfileRepository recruiterProfileRepository;
    private final AuthService authService;

    private final WebClient webClient = WebClient.builder().build();
    private final ConcurrentHashMap<String, PendingOAuthSession> pendingSessions = new ConcurrentHashMap<>();

    @Value("${app.jwt.secret:replace-with-a-long-random-secret-at-least-32-characters-jobmatch-ai}")
    private String stateSigningSecret = "replace-with-a-long-random-secret-at-least-32-characters-jobmatch-ai";

    @Value("${app.oauth.frontend-redirect-url:http://localhost:3000/auth/callback}")
    private String frontendRedirectUrl = "http://localhost:3000/auth/callback";

    @Value("${app.oauth.backend-base-url:http://localhost:8180}")
    private String backendBaseUrl = "http://localhost:8180";

    @Value("${app.oauth.google.client-id:}")
    private String googleClientId = "";

    @Value("${app.oauth.google.client-secret:}")
    private String googleClientSecret = "";

    @Value("${app.oauth.github.client-id:}")
    private String githubClientId = "";

    @Value("${app.oauth.github.client-secret:}")
    private String githubClientSecret = "";

    public record OAuthProfile(
            String provider,
            String providerUserId,
            String email,
            String fullName,
            String avatarUrl
    ) {}

    public record CompletedOAuthResult(
            User user,
            boolean isNewUser,
            String avatarUrl
    ) {}

    private record PendingOAuthSession(
            UUID userId,
            boolean isNewUser,
            String avatarUrl,
            Instant expiresAt
    ) {}

    public Map<String, Boolean> getEnabledProviders() {
        boolean googleReady = StringUtils.hasText(googleClientId) && StringUtils.hasText(googleClientSecret);
        boolean githubReady = StringUtils.hasText(githubClientId) && StringUtils.hasText(githubClientSecret);
        return Map.of(
                "google", googleReady,
                "github", githubReady
        );
    }

    public String getFrontendRedirectUrl() {
        return frontendRedirectUrl;
    }

    public String buildAuthorizationUrl(String rawProvider, String requestedRole) {
        String provider = normalizeProvider(rawProvider);
        UserRole role = sanitizeRole(requestedRole);
        ensureProviderConfigured(provider);

        String state = signState(provider, role);
        String callbackUri = buildCallbackUri(provider);

        if ("google".equals(provider)) {
            return UriComponentsBuilder.fromHttpUrl("https://accounts.google.com/o/oauth2/v2/auth")
                    .queryParam("client_id", googleClientId)
                    .queryParam("redirect_uri", callbackUri)
                    .queryParam("response_type", "code")
                    .queryParam("scope", "openid email profile")
                    .queryParam("access_type", "online")
                    .queryParam("prompt", "select_account")
                    .queryParam("state", state)
                    .build()
                    .toUriString();
        }

        return UriComponentsBuilder.fromHttpUrl("https://github.com/login/oauth/authorize")
                .queryParam("client_id", githubClientId)
                .queryParam("redirect_uri", callbackUri)
                .queryParam("scope", "read:user user:email")
                .queryParam("state", state)
                .build()
                .toUriString();
    }

    @Transactional
    public String handleCallback(String rawProvider, String code, String state) {
        String provider = normalizeProvider(rawProvider);
        if (!StringUtils.hasText(code) || !StringUtils.hasText(state)) {
            throw new BadRequestException("Missing OAuth authorization code or state", "OAUTH_INVALID_CALLBACK");
        }

        ensureProviderConfigured(provider);
        UserRole role = verifyAndExtractRole(state, provider);
        String callbackUri = buildCallbackUri(provider);

        OAuthProfile profile = "google".equals(provider)
                ? fetchGoogleProfile(code, callbackUri)
                : fetchGitHubProfile(code, callbackUri);

        CompletedOAuthResult result = completeOAuthLogin(profile, role);
        String exchangeCode = createOneTimeCode(result.user().getId(), result.isNewUser(), result.avatarUrl());

        return UriComponentsBuilder.fromHttpUrl(frontendRedirectUrl)
                .queryParam("code", exchangeCode)
                .queryParam("isNewUser", result.isNewUser())
                .build()
                .toUriString();
    }

    @Transactional
    public CompletedOAuthResult completeOAuthLogin(OAuthProfile profile, UserRole requestedRole) {
        if (profile == null || !StringUtils.hasText(profile.providerUserId())) {
            throw new UnauthorizedException("OAuth provider did not return user identity", "OAUTH_PROFILE_INVALID");
        }

        String normalizedEmail = StringUtils.hasText(profile.email())
                ? profile.email().trim().toLowerCase(Locale.ROOT)
                : null;

        var existingLink = oauthAccountRepository.findByProviderAndProviderUserId(
                profile.provider(), profile.providerUserId()
        );
        if (existingLink.isPresent()) {
            UserOAuthAccount link = existingLink.get();
            User user = link.getUser();
            if (!user.isActive()) {
                throw new UnauthorizedException("Account is deactivated", "ACCOUNT_INACTIVE");
            }
            if (StringUtils.hasText(profile.avatarUrl()) && !profile.avatarUrl().equals(link.getAvatarUrl())) {
                link.setAvatarUrl(profile.avatarUrl());
                oauthAccountRepository.save(link);
            }
            return new CompletedOAuthResult(user, false, link.getAvatarUrl());
        }

        if (!StringUtils.hasText(normalizedEmail)) {
            throw new BadRequestException(
                    "Unable to retrieve verified email from " + profile.provider(),
                    "OAUTH_EMAIL_REQUIRED"
            );
        }

        var existingByEmail = userRepository.findByEmail(normalizedEmail);
        if (existingByEmail.isPresent()) {
            User existingUser = existingByEmail.get();
            if (!existingUser.isActive()) {
                throw new UnauthorizedException("Account is deactivated", "ACCOUNT_INACTIVE");
            }
            UserOAuthAccount linked = UserOAuthAccount.builder()
                    .user(existingUser)
                    .provider(profile.provider())
                    .providerUserId(profile.providerUserId())
                    .providerEmail(normalizedEmail)
                    .avatarUrl(profile.avatarUrl())
                    .build();
            oauthAccountRepository.save(linked);
            log.info("Linked {} OAuth account to existing user {}", profile.provider(), existingUser.getId());
            return new CompletedOAuthResult(existingUser, false, profile.avatarUrl());
        }

        UserRole safeRole = requestedRole == UserRole.RECRUITER ? UserRole.RECRUITER : UserRole.CANDIDATE;
        String displayName = StringUtils.hasText(profile.fullName())
                ? profile.fullName().trim()
                : normalizedEmail.split("@")[0];

        User newUser = User.builder()
                .email(normalizedEmail)
                .passwordHash(null)
                .fullName(displayName)
                .role(safeRole)
                .isActive(true)
                .build();
        newUser = userRepository.save(newUser);

        if (safeRole == UserRole.RECRUITER) {
            final String companyName = displayName + " Company";
            Company company = companyRepository.findByNameIgnoreCase(companyName)
                    .orElseGet(() -> companyRepository.save(Company.builder().name(companyName).build()));
            RecruiterProfile recruiterProfile = RecruiterProfile.builder()
                    .user(newUser)
                    .company(company)
                    .title("Talent Acquisition")
                    .build();
            recruiterProfileRepository.save(recruiterProfile);
        } else {
            CandidateProfile candidateProfile = CandidateProfile.builder()
                    .user(newUser)
                    .build();
            candidateProfileRepository.save(candidateProfile);
        }

        UserOAuthAccount account = UserOAuthAccount.builder()
                .user(newUser)
                .provider(profile.provider())
                .providerUserId(profile.providerUserId())
                .providerEmail(normalizedEmail)
                .avatarUrl(profile.avatarUrl())
                .build();
        oauthAccountRepository.save(account);

        log.info("Provisioned new {} user {} via {} OAuth", safeRole, newUser.getId(), profile.provider());
        return new CompletedOAuthResult(newUser, true, profile.avatarUrl());
    }

    public String createOneTimeCode(UUID userId, boolean isNewUser, String avatarUrl) {
        purgeExpiredSessions();
        String code = UUID.randomUUID().toString().replace("-", "")
                + UUID.randomUUID().toString().replace("-", "");
        pendingSessions.put(
                code,
                new PendingOAuthSession(userId, isNewUser, avatarUrl, Instant.now().plusSeconds(EXCHANGE_TTL_SECONDS))
        );
        return code;
    }

    @Transactional
    public OAuthExchangeResponse exchangeCode(String code) {
        purgeExpiredSessions();
        if (!StringUtils.hasText(code)) {
            throw new UnauthorizedException("Invalid or expired OAuth exchange code", "INVALID_OAUTH_CODE");
        }

        PendingOAuthSession session = pendingSessions.remove(code.trim());
        if (session == null || session.expiresAt().isBefore(Instant.now())) {
            throw new UnauthorizedException("Invalid or expired OAuth exchange code", "INVALID_OAUTH_CODE");
        }

        User user = userRepository.findByIdAndIsActiveTrue(session.userId())
                .orElseThrow(() -> new UnauthorizedException("Account is deactivated or not found", "ACCOUNT_INACTIVE"));

        AuthResponse authResponse = authService.issueAuthResponseForUser(user);
        return OAuthExchangeResponse.builder()
                .tokens(authResponse.getTokens())
                .user(authResponse.getUser())
                .isNewUser(session.isNewUser())
                .avatarUrl(session.avatarUrl())
                .build();
    }

    private OAuthProfile fetchGoogleProfile(String code, String redirectUri) {
        MultiValueMap<String, String> formData = new LinkedMultiValueMap<>();
        formData.add("code", code);
        formData.add("client_id", googleClientId);
        formData.add("client_secret", googleClientSecret);
        formData.add("redirect_uri", redirectUri);
        formData.add("grant_type", "authorization_code");

        JsonNode tokenNode = webClient.post()
                .uri("https://oauth2.googleapis.com/token")
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(BodyInserters.fromFormData(formData))
                .retrieve()
                .bodyToMono(JsonNode.class)
                .block();

        String accessToken = tokenNode != null ? tokenNode.path("access_token").asText("") : "";
        if (!StringUtils.hasText(accessToken)) {
            throw new UnauthorizedException("Failed to obtain access token from Google", "OAUTH_TOKEN_FAILED");
        }

        JsonNode userInfo = webClient.get()
                .uri("https://openidconnect.googleapis.com/v1/userinfo")
                .headers(h -> h.setBearerAuth(accessToken))
                .retrieve()
                .bodyToMono(JsonNode.class)
                .block();

        if (userInfo == null || !StringUtils.hasText(userInfo.path("sub").asText(""))) {
            throw new UnauthorizedException("Failed to fetch Google user profile", "OAUTH_PROFILE_FAILED");
        }

        return new OAuthProfile(
                "google",
                userInfo.path("sub").asText(),
                userInfo.path("email").asText(""),
                userInfo.path("name").asText(""),
                userInfo.path("picture").asText(null)
        );
    }

    private OAuthProfile fetchGitHubProfile(String code, String redirectUri) {
        MultiValueMap<String, String> formData = new LinkedMultiValueMap<>();
        formData.add("client_id", githubClientId);
        formData.add("client_secret", githubClientSecret);
        formData.add("code", code);
        formData.add("redirect_uri", redirectUri);

        JsonNode tokenNode = webClient.post()
                .uri("https://github.com/login/oauth/access_token")
                .header("Accept", "application/json")
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(BodyInserters.fromFormData(formData))
                .retrieve()
                .bodyToMono(JsonNode.class)
                .block();

        String accessToken = tokenNode != null ? tokenNode.path("access_token").asText("") : "";
        if (!StringUtils.hasText(accessToken)) {
            throw new UnauthorizedException("Failed to obtain access token from GitHub", "OAUTH_TOKEN_FAILED");
        }

        JsonNode userNode = webClient.get()
                .uri("https://api.github.com/user")
                .headers(h -> {
                    h.setBearerAuth(accessToken);
                    h.set("Accept", "application/vnd.github+json");
                })
                .retrieve()
                .bodyToMono(JsonNode.class)
                .block();

        if (userNode == null || !StringUtils.hasText(userNode.path("id").asText(""))) {
            throw new UnauthorizedException("Failed to fetch GitHub user profile", "OAUTH_PROFILE_FAILED");
        }

        String email = userNode.path("email").asText("");
        if (!StringUtils.hasText(email)) {
            JsonNode emailsNode = webClient.get()
                    .uri("https://api.github.com/user/emails")
                    .headers(h -> {
                        h.setBearerAuth(accessToken);
                        h.set("Accept", "application/vnd.github+json");
                    })
                    .retrieve()
                    .bodyToMono(JsonNode.class)
                    .block();
            if (emailsNode != null && emailsNode.isArray()) {
                for (JsonNode entry : emailsNode) {
                    if (entry.path("primary").asBoolean(false) && entry.path("verified").asBoolean(false)) {
                        email = entry.path("email").asText("");
                        break;
                    }
                }
                if (!StringUtils.hasText(email)) {
                    for (JsonNode entry : emailsNode) {
                        if (entry.path("verified").asBoolean(false)) {
                            email = entry.path("email").asText("");
                            break;
                        }
                    }
                }
            }
        }

        String fullName = userNode.path("name").asText("");
        if (!StringUtils.hasText(fullName)) {
            fullName = userNode.path("login").asText("");
        }

        return new OAuthProfile(
                "github",
                userNode.path("id").asText(),
                email,
                fullName,
                userNode.path("avatar_url").asText(null)
        );
    }

    private void ensureProviderConfigured(String provider) {
        Map<String, Boolean> enabled = getEnabledProviders();
        if (!Boolean.TRUE.equals(enabled.get(provider))) {
            throw new BadRequestException(
                    "OAuth provider '" + provider + "' is not configured. Please set client ID and secret.",
                    "OAUTH_NOT_CONFIGURED"
            );
        }
    }

    private String normalizeProvider(String rawProvider) {
        if (rawProvider == null) {
            throw new BadRequestException("Unsupported OAuth provider", "UNSUPPORTED_OAUTH_PROVIDER");
        }
        String normalized = rawProvider.trim().toLowerCase(Locale.ROOT);
        if (!"google".equals(normalized) && !"github".equals(normalized)) {
            throw new BadRequestException("Unsupported OAuth provider: " + rawProvider, "UNSUPPORTED_OAUTH_PROVIDER");
        }
        return normalized;
    }

    private UserRole sanitizeRole(String requestedRole) {
        if (requestedRole != null && "RECRUITER".equalsIgnoreCase(requestedRole.trim())) {
            return UserRole.RECRUITER;
        }
        return UserRole.CANDIDATE;
    }

    private String buildCallbackUri(String provider) {
        String base = backendBaseUrl.endsWith("/")
                ? backendBaseUrl.substring(0, backendBaseUrl.length() - 1)
                : backendBaseUrl;
        return base + "/api/v1/auth/oauth/" + provider + "/callback";
    }

    private String signState(String provider, UserRole role) {
        long exp = Instant.now().plusSeconds(STATE_TTL_SECONDS).getEpochSecond();
        String payload = UUID.randomUUID() + "|" + provider + "|" + role.name() + "|" + exp;
        String encodedPayload = Base64.getUrlEncoder().withoutPadding()
                .encodeToString(payload.getBytes(StandardCharsets.UTF_8));
        String signature = hmacSha256Base64Url(encodedPayload);
        return encodedPayload + "." + signature;
    }

    UserRole verifyAndExtractRole(String state, String expectedProvider) {
        String[] parts = state.split("\\.");
        if (parts.length != 2) {
            throw new UnauthorizedException("Invalid OAuth state signature", "INVALID_OAUTH_STATE");
        }
        String expectedSig = hmacSha256Base64Url(parts[0]);
        if (!MessageDigest.isEqual(expectedSig.getBytes(StandardCharsets.UTF_8), parts[1].getBytes(StandardCharsets.UTF_8))) {
            throw new UnauthorizedException("Invalid OAuth state signature", "INVALID_OAUTH_STATE");
        }
        String decoded = new String(Base64.getUrlDecoder().decode(parts[0]), StandardCharsets.UTF_8);
        String[] fields = decoded.split("\\|");
        if (fields.length != 4) {
            throw new UnauthorizedException("Invalid OAuth state payload", "INVALID_OAUTH_STATE");
        }
        if (!expectedProvider.equals(fields[1])) {
            throw new UnauthorizedException("OAuth state provider mismatch", "INVALID_OAUTH_STATE");
        }
        long exp = Long.parseLong(fields[3]);
        if (Instant.now().getEpochSecond() > exp) {
            throw new UnauthorizedException("OAuth state has expired", "EXPIRED_OAUTH_STATE");
        }
        return sanitizeRole(fields[2]);
    }

    private String hmacSha256Base64Url(String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(stateSigningSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] raw = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to sign OAuth state", e);
        }
    }

    private void purgeExpiredSessions() {
        Instant now = Instant.now();
        pendingSessions.entrySet().removeIf(entry -> entry.getValue().expiresAt().isBefore(now));
    }
}
