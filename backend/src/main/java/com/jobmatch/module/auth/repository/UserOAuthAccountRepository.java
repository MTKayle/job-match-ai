package com.jobmatch.module.auth.repository;

import com.jobmatch.module.auth.entity.UserOAuthAccount;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface UserOAuthAccountRepository extends JpaRepository<UserOAuthAccount, UUID> {

    Optional<UserOAuthAccount> findByProviderAndProviderUserId(String provider, String providerUserId);

    List<UserOAuthAccount> findByUserId(UUID userId);

    List<UserOAuthAccount> findByUserIdIn(Collection<UUID> userIds);
}
