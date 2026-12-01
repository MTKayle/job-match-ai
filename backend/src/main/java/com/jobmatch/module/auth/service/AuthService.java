package com.jobmatch.module.auth.service;

import com.jobmatch.core.exception.ConflictException;
import com.jobmatch.core.exception.ForbiddenException;
import com.jobmatch.core.exception.ResourceNotFoundException;
import com.jobmatch.core.exception.UnauthorizedException;
import com.jobmatch.core.security.JwtService;
import com.jobmatch.module.auth.dto.AuthResponse;
import com.jobmatch.module.auth.dto.LoginRequest;
import com.jobmatch.module.auth.dto.RegisterRequest;
import com.jobmatch.module.auth.dto.TokenResponse;
import com.jobmatch.module.auth.dto.UserResponse;
import com.jobmatch.module.auth.entity.RefreshToken;
import com.jobmatch.module.auth.entity.User;
import com.jobmatch.module.auth.entity.UserOAuthAccount;
import com.jobmatch.module.auth.entity.UserRole;
import com.jobmatch.module.auth.repository.RefreshTokenRepository;
import com.jobmatch.module.auth.repository.UserOAuthAccountRepository;
import com.jobmatch.module.auth.repository.UserRepository;
import com.jobmatch.module.recruitment.entity.Company;
import com.jobmatch.module.recruitment.entity.RecruiterProfile;
import com.jobmatch.module.recruitment.repository.CompanyRepository;
import com.jobmatch.module.recruitment.repository.RecruiterProfileRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final UserOAuthAccountRepository userOAuthAccountRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final CompanyRepository companyRepository;
    private final RecruiterProfileRepository recruiterProfileRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        if (request.getRole() == UserRole.ADMIN) {
            throw new ForbiddenException("Direct registration as ADMIN is not permitted", "ADMIN_REGISTRATION_FORBIDDEN");
        }

        if (userRepository.existsByEmail(request.getEmail())) {
            throw new ConflictException("Email is already registered: " + request.getEmail(), "EMAIL_ALREADY_EXISTS");
        }

        User user = User.builder()
                .email(request.getEmail().trim().toLowerCase())
                .passwordHash(passwordEncoder.encode(request.getPassword()))
                .fullName(request.getFullName().trim())
                .role(request.getRole())
                .isActive(true)
                .build();

        user = userRepository.save(user);
        log.info("Registered new user with id: {} and role: {}", user.getId(), user.getRole());

        if (user.getRole() == UserRole.RECRUITER) {
            String rawCompanyName = (request.getCompanyName() != null && !request.getCompanyName().isBlank())
                    ? request.getCompanyName().trim()
                    : user.getFullName() + " Company";
            Company company = companyRepository.findByNameIgnoreCase(rawCompanyName)
                    .orElseGet(() -> companyRepository.save(Company.builder().name(rawCompanyName).build()));
            RecruiterProfile recruiterProfile = RecruiterProfile.builder()
                    .user(user)
                    .company(company)
                    .title("Talent Acquisition")
                    .build();
            recruiterProfileRepository.save(recruiterProfile);
            log.info("Provisioned RecruiterProfile and Company '{}' for recruiter {}", company.getName(), user.getId());
        }

        TokenResponse tokens = createTokenPair(user);
        return AuthResponse.builder()
                .tokens(tokens)
                .user(UserResponse.fromEntity(user, resolveAvatarUrl(user.getId())))
                .build();
    }

    @Transactional
    public AuthResponse login(LoginRequest request) {
        String email = request.getEmail().trim().toLowerCase();
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new UnauthorizedException("Invalid email or password", "INVALID_CREDENTIALS"));

        if (user.getPasswordHash() == null || user.getPasswordHash().isBlank()) {
            throw new UnauthorizedException(
                    "This account uses Google or GitHub sign-in. Please continue with your social provider.",
                    "OAUTH_ONLY_ACCOUNT"
            );
        }

        if (!passwordEncoder.matches(request.getPassword(), user.getPasswordHash())) {
            throw new UnauthorizedException("Invalid email or password", "INVALID_CREDENTIALS");
        }

        if (!user.isActive()) {
            throw new UnauthorizedException("Account is deactivated", "ACCOUNT_INACTIVE");
        }

        return issueAuthResponseForUser(user);
    }

    @Transactional
    public AuthResponse issueAuthResponseForUser(User user) {
        TokenResponse tokens = createTokenPair(user);
        log.info("Issued auth tokens for user: {}", user.getId());

        return AuthResponse.builder()
                .tokens(tokens)
                .user(UserResponse.fromEntity(user, resolveAvatarUrl(user.getId())))
                .build();
    }

    @Transactional
    public TokenResponse refresh(String rawRefreshToken) {
        String tokenHash = jwtService.hashToken(rawRefreshToken);

        RefreshToken oldToken = refreshTokenRepository.findByTokenHashAndRevokedAtIsNull(tokenHash)
                .orElseThrow(() -> new UnauthorizedException("Invalid or expired refresh token", "INVALID_REFRESH_TOKEN"));

        if (oldToken.isExpired()) {
            oldToken.setRevokedAt(Instant.now());
            refreshTokenRepository.save(oldToken);
            throw new UnauthorizedException("Refresh token has expired", "REFRESH_TOKEN_EXPIRED");
        }

        User user = oldToken.getUser();
        if (!user.isActive()) {
            throw new UnauthorizedException("Account is deactivated", "ACCOUNT_INACTIVE");
        }

        // Token rotation: revoke previous token
        oldToken.setRevokedAt(Instant.now());
        refreshTokenRepository.save(oldToken);

        // Issue new token pair
        return createTokenPair(user);
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            return;
        }

        String tokenHash = jwtService.hashToken(rawRefreshToken);
        refreshTokenRepository.findByTokenHashAndRevokedAtIsNull(tokenHash)
                .ifPresent(token -> {
                    token.setRevokedAt(Instant.now());
                    refreshTokenRepository.save(token);
                    log.info("Revoked refresh token for user: {}", token.getUser().getId());
                });
    }

    @Transactional(readOnly = true)
    public UserResponse getCurrentUser(UUID userId) {
        User user = userRepository.findByIdAndIsActiveTrue(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));

        return UserResponse.fromEntity(user, resolveAvatarUrl(user.getId()));
    }

    private String resolveAvatarUrl(UUID userId) {
        if (userId == null || userOAuthAccountRepository == null) {
            return null;
        }
        return userOAuthAccountRepository.findByUserId(userId).stream()
                .map(UserOAuthAccount::getAvatarUrl)
                .filter(url -> url != null && !url.isBlank())
                .findFirst()
                .orElse(null);
    }

    private TokenResponse createTokenPair(User user) {
        String accessToken = jwtService.generateAccessToken(user.getId(), user.getEmail(), user.getRole());
        JwtService.RefreshTokenData refreshTokenData = jwtService.generateRefreshToken(user.getId());

        RefreshToken refreshTokenEntity = RefreshToken.builder()
                .user(user)
                .jti(refreshTokenData.getJti())
                .tokenHash(refreshTokenData.getTokenHash())
                .expiresAt(refreshTokenData.getExpiresAt())
                .build();

        refreshTokenRepository.save(refreshTokenEntity);

        return TokenResponse.builder()
                .accessToken(accessToken)
                .refreshToken(refreshTokenData.getRawToken())
                .tokenType("Bearer")
                .expiresInSeconds(jwtService.getAccessTokenExpirySeconds())
                .build();
    }
}
