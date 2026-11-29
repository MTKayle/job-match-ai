import {
  API_BASE_URL,
  apiClient,
  saveTokens,
  saveRoleTokens,
  clearStoredTokens,
  getStoredRefreshToken,
} from "@/lib/api-client";

export interface BackendUser {
  id: string;
  email: string;
  fullName: string;
  role: "CANDIDATE" | "RECRUITER" | "ADMIN";
  isActive: boolean;
  createdAt: string;
  avatarUrl?: string | null;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
}

export interface AuthResponse {
  tokens: AuthTokens;
  user: BackendUser;
}

export interface LoginParams {
  email: string;
  password: string;
}

export interface RegisterParams {
  fullName: string;
  email: string;
  password: string;
  role: "CANDIDATE" | "RECRUITER";
  companyName?: string;
}

/**
 * Register a new user in Spring Boot backend
 */
export async function registerApi(params: RegisterParams): Promise<AuthResponse> {
  const data = await apiClient<AuthResponse>("/api/v1/auth/register", {
    method: "POST",
    requiresAuth: false,
    body: JSON.stringify({
      fullName: params.fullName,
      email: params.email,
      password: params.password,
      role: params.role,
      companyName: params.companyName?.trim() || undefined,
    }),
  });

  if (data?.tokens?.accessToken) {
    const roleLower = data.user?.role?.toLowerCase();
    const roleKey = roleLower === "admin" ? "admin" : roleLower === "recruiter" ? "recruiter" : "candidate";
    saveRoleTokens(roleKey, data.tokens.accessToken, data.tokens.refreshToken);
    saveTokens(data.tokens.accessToken, data.tokens.refreshToken);
  }
  return data;
}

/**
 * Login user and store JWT tokens
 */
export async function loginApi(params: LoginParams): Promise<AuthResponse> {
  const data = await apiClient<AuthResponse>("/api/v1/auth/login", {
    method: "POST",
    requiresAuth: false,
    body: JSON.stringify(params),
  });

  if (data?.tokens?.accessToken) {
    const roleLower = data.user?.role?.toLowerCase();
    const roleKey = roleLower === "admin" ? "admin" : roleLower === "recruiter" ? "recruiter" : "candidate";
    saveRoleTokens(roleKey, data.tokens.accessToken, data.tokens.refreshToken);
    saveTokens(data.tokens.accessToken, data.tokens.refreshToken);
  }
  return data;
}

/**
 * Revoke refresh token and logout
 */
export async function logoutApi(): Promise<void> {
  const refreshToken = getStoredRefreshToken();
  try {
    await apiClient<void>("/api/v1/auth/logout", {
      method: "POST",
      requiresAuth: true,
      body: JSON.stringify({ refreshToken: refreshToken || "" }),
    });
  } catch (err) {
    console.warn("Logout API call error:", err);
  } finally {
    clearStoredTokens();
  }
}

/**
 * Get current authenticated user profile
 */
export async function getMeApi(): Promise<BackendUser> {
  return apiClient<BackendUser>("/api/v1/auth/me", {
    method: "GET",
    requiresAuth: true,
  });
}

export type OAuthProvider = "google" | "github";

export interface OAuthProvidersStatus {
  google: boolean;
  github: boolean;
}

export interface OAuthExchangeResponse extends AuthResponse {
  isNewUser: boolean;
  avatarUrl?: string | null;
}

/**
 * Fetch which OAuth providers have client credentials configured on the backend
 */
export async function getOAuthProvidersApi(): Promise<OAuthProvidersStatus> {
  return apiClient<OAuthProvidersStatus>("/api/v1/auth/oauth/providers", {
    method: "GET",
    requiresAuth: false,
  });
}

/**
 * Build the backend authorization redirect URL for Google or GitHub OAuth
 */
export function getOAuthAuthorizeUrl(
  provider: OAuthProvider,
  role: "CANDIDATE" | "RECRUITER" = "CANDIDATE"
): string {
  const params = new URLSearchParams({ role });
  return `${API_BASE_URL}/api/v1/auth/oauth/${provider}/authorize?${params.toString()}`;
}

/**
 * Exchange single-use OAuth callback code for JWT tokens & user info
 */
export async function exchangeOAuthCodeApi(code: string): Promise<OAuthExchangeResponse> {
  const data = await apiClient<OAuthExchangeResponse>("/api/v1/auth/oauth/exchange", {
    method: "POST",
    requiresAuth: false,
    body: JSON.stringify({ code }),
  });

  if (data?.tokens?.accessToken) {
    const roleLower = data.user?.role?.toLowerCase();
    const roleKey = roleLower === "admin" ? "admin" : roleLower === "recruiter" ? "recruiter" : "candidate";
    saveRoleTokens(roleKey, data.tokens.accessToken, data.tokens.refreshToken);
    saveTokens(data.tokens.accessToken, data.tokens.refreshToken);
  }
  return data;
}
