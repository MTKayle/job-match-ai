import { apiClient, saveTokens, saveRoleTokens, clearStoredTokens, getStoredRefreshToken } from "@/lib/api-client";

export interface BackendUser {
  id: string;
  email: string;
  fullName: string;
  role: "CANDIDATE" | "RECRUITER" | "ADMIN";
  isActive: boolean;
  createdAt: string;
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

export interface ForgotPasswordResponse {
  message: string;
  otpExpirySeconds: number;
  resendCooldownSeconds: number;
  resendsRemainingInWindow: number;
  maxAttempts: number;
}

export interface VerifyOtpResponse {
  verified: boolean;
  resetToken: string;
  resetTokenExpirySeconds: number;
}

export interface ResetPasswordResponse {
  success: boolean;
  message: string;
}

/**
 * Request a 6-digit password reset OTP via email (dispatched asynchronously via Kafka)
 */
export async function forgotPasswordApi(
  email: string,
  locale: "vi" | "en" = "vi"
): Promise<ForgotPasswordResponse> {
  return apiClient<ForgotPasswordResponse>("/api/v1/auth/forgot-password", {
    method: "POST",
    requiresAuth: false,
    body: JSON.stringify({ email, locale }),
  });
}

/**
 * Resend a new 6-digit OTP (enforces 60s cooldown & hourly cap on backend)
 */
export async function resendForgotPasswordOtpApi(
  email: string,
  locale: "vi" | "en" = "vi"
): Promise<ForgotPasswordResponse> {
  return apiClient<ForgotPasswordResponse>("/api/v1/auth/forgot-password/resend", {
    method: "POST",
    requiresAuth: false,
    body: JSON.stringify({ email, locale }),
  });
}

/**
 * Verify 6-digit OTP and obtain a short-lived one-time reset token
 */
export async function verifyForgotPasswordOtpApi(
  email: string,
  otp: string
): Promise<VerifyOtpResponse> {
  return apiClient<VerifyOtpResponse>("/api/v1/auth/forgot-password/verify-otp", {
    method: "POST",
    requiresAuth: false,
    body: JSON.stringify({ email, otp }),
  });
}

/**
 * Complete password reset using verified one-time reset token
 */
export async function resetPasswordApi(
  email: string,
  resetToken: string,
  newPassword: string
): Promise<ResetPasswordResponse> {
  return apiClient<ResetPasswordResponse>("/api/v1/auth/forgot-password/reset", {
    method: "POST",
    requiresAuth: false,
    body: JSON.stringify({ email, resetToken, newPassword }),
  });
}
