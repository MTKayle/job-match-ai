package com.jobmatch.module.auth.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OAuthExchangeResponse {

    private TokenResponse tokens;
    private UserResponse user;
    private boolean isNewUser;
    private String avatarUrl;
}
