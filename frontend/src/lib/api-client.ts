/**
 * API Client for JobMatch AI Backend (Spring Boot Core @ port 8180)
 * Handles JWT Authorization headers, role-aware token routing, automatic Token Refresh, and error wrapping.
 */

function resolveApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL;
  if (configured !== undefined) {
    return configured.replace(/\/$/, "");
  }
  if (typeof window !== "undefined") {
    const port = window.location.port;
    // Empty port (80/443) means requests are served via Nginx same-origin gateway
    if (port === "" || port === "80" || port === "443") {
      return "";
    }
  }
  return "http://localhost:8180";
}

export const API_BASE_URL = resolveApiBaseUrl();

export const ACCESS_TOKEN_KEY = "jobmatch_access_token";
export const REFRESH_TOKEN_KEY = "jobmatch_refresh_token";
export const CANDIDATE_ACCESS_TOKEN_KEY = "jobmatch_candidate_access_token";
export const CANDIDATE_REFRESH_TOKEN_KEY = "jobmatch_candidate_refresh_token";
export const RECRUITER_ACCESS_TOKEN_KEY = "jobmatch_recruiter_access_token";
export const RECRUITER_REFRESH_TOKEN_KEY = "jobmatch_recruiter_refresh_token";
export const ADMIN_ACCESS_TOKEN_KEY = "jobmatch_admin_access_token";
export const ADMIN_REFRESH_TOKEN_KEY = "jobmatch_admin_refresh_token";
export const ACTIVE_ROLE_KEY = "jobmatch_user_role";
export const LOCALE_KEY = "jobmatch_locale";

export function getStoredLocale(): "vi" | "en" {
  if (typeof window === "undefined") return "vi";
  try {
    const stored = localStorage.getItem(LOCALE_KEY);
    if (stored === "vi" || stored === "en") return stored;
  } catch {}
  return "vi";
}

export interface ApiErrorResponse {
  status: number;
  message: string;
  code?: string;
  details?: Record<string, unknown>;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: Record<string, unknown>;

  constructor(status: number, message: string, code?: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function extractErrorDetails(errData: any): Record<string, unknown> | undefined {
  if (!errData || typeof errData !== "object") return undefined;
  const base = errData.details && typeof errData.details === "object" ? { ...errData.details } : {};
  if (errData.featureKey !== undefined) base.featureKey = errData.featureKey;
  if (errData.upgradeRequired !== undefined) base.upgradeRequired = errData.upgradeRequired;
  if (errData.retryAfterSeconds !== undefined) base.retryAfterSeconds = errData.retryAfterSeconds;
  if (errData.remainingAttempts !== undefined) base.remainingAttempts = errData.remainingAttempts;
  return Object.keys(base).length > 0 ? base : undefined;
}

function notifyQuotaExceededIfNeeded(status: number, errData: any) {
  if (status !== 402 || typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("jobmatch:quota-exceeded", {
      detail: {
        featureKey: errData?.featureKey ?? null,
        message: errData?.message ?? null,
      },
    })
  );
}

export function getStoredAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getStoredRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  const direct = localStorage.getItem(REFRESH_TOKEN_KEY);
  if (direct) return direct;
  const activeRole = (typeof window !== "undefined" ? localStorage.getItem(ACTIVE_ROLE_KEY) : null) as "candidate" | "recruiter" | "admin" | null;
  if (activeRole === "admin") {
    return localStorage.getItem(ADMIN_REFRESH_TOKEN_KEY) || localStorage.getItem(CANDIDATE_REFRESH_TOKEN_KEY);
  }
  if (activeRole === "recruiter") {
    return localStorage.getItem(RECRUITER_REFRESH_TOKEN_KEY) || localStorage.getItem(CANDIDATE_REFRESH_TOKEN_KEY);
  }
  return localStorage.getItem(CANDIDATE_REFRESH_TOKEN_KEY) || localStorage.getItem(RECRUITER_REFRESH_TOKEN_KEY);
}

export function getRoleAccessToken(role: "candidate" | "recruiter" | "admin"): string | null {
  if (typeof window === "undefined") return null;
  if (role === "admin") return localStorage.getItem(ADMIN_ACCESS_TOKEN_KEY);
  return localStorage.getItem(
    role === "recruiter" ? RECRUITER_ACCESS_TOKEN_KEY : CANDIDATE_ACCESS_TOKEN_KEY
  );
}

export function saveTokens(accessToken: string, refreshToken?: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  if (refreshToken) {
    localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  }

  // Also sync role-specific keys so role-aware requests (admin, recruiter, candidate) use the refreshed token
  const activeRole =
    (localStorage.getItem(ACTIVE_ROLE_KEY) as "candidate" | "recruiter" | "admin") || "candidate";
  const accessKey =
    activeRole === "admin"
      ? ADMIN_ACCESS_TOKEN_KEY
      : activeRole === "recruiter"
      ? RECRUITER_ACCESS_TOKEN_KEY
      : CANDIDATE_ACCESS_TOKEN_KEY;
  const refreshKey =
    activeRole === "admin"
      ? ADMIN_REFRESH_TOKEN_KEY
      : activeRole === "recruiter"
      ? RECRUITER_REFRESH_TOKEN_KEY
      : CANDIDATE_REFRESH_TOKEN_KEY;
  localStorage.setItem(accessKey, accessToken);
  if (refreshToken) {
    localStorage.setItem(refreshKey, refreshToken);
  }
}

export function saveRoleTokens(
  role: "candidate" | "recruiter" | "admin",
  accessToken: string,
  refreshToken?: string
) {
  if (typeof window === "undefined") return;
  const accessKey =
    role === "admin"
      ? ADMIN_ACCESS_TOKEN_KEY
      : role === "recruiter"
      ? RECRUITER_ACCESS_TOKEN_KEY
      : CANDIDATE_ACCESS_TOKEN_KEY;
  const refreshKey =
    role === "admin"
      ? ADMIN_REFRESH_TOKEN_KEY
      : role === "recruiter"
      ? RECRUITER_REFRESH_TOKEN_KEY
      : CANDIDATE_REFRESH_TOKEN_KEY;
  localStorage.setItem(accessKey, accessToken);
  if (refreshToken) {
    localStorage.setItem(refreshKey, refreshToken);
  }

  const activeRole = localStorage.getItem(ACTIVE_ROLE_KEY);
  if (!activeRole || activeRole === role) {
    localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  }
}

export function clearStoredTokens() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem(CANDIDATE_ACCESS_TOKEN_KEY);
  localStorage.removeItem(CANDIDATE_REFRESH_TOKEN_KEY);
  localStorage.removeItem(RECRUITER_ACCESS_TOKEN_KEY);
  localStorage.removeItem(RECRUITER_REFRESH_TOKEN_KEY);
  localStorage.removeItem(ADMIN_ACCESS_TOKEN_KEY);
  localStorage.removeItem(ADMIN_REFRESH_TOKEN_KEY);
}

export function determineRequiredRole(endpoint: string): "candidate" | "recruiter" | "admin" | null {
  // Explicit Admin endpoints
  if (endpoint.includes("/api/v1/admin/")) {
    return "admin";
  }

  // Explicit Recruiter endpoints
  if (
    endpoint.includes("/api/v1/recruiters/") ||
    endpoint.includes("/api/v1/jobs/my") ||
    endpoint.includes("/api/v1/jobs/company") ||
    endpoint.includes("/api/v1/applications/company") ||
    endpoint.includes("/api/v1/ai-assistant/generate-jd") ||
    endpoint.includes("/publish") ||
    endpoint.includes("/close") ||
    endpoint.includes("/candidates/ranking") ||
    (endpoint.includes("/api/v1/jobs/") && endpoint.includes("/applications")) ||
    (endpoint.includes("/api/v1/applications/") &&
      (endpoint.includes("/status") || endpoint.includes("/screening") || endpoint.includes("/cv/file")))
  ) {
    return "recruiter";
  }

  // Explicit Candidate endpoints
  if (
    endpoint.includes("/api/v1/candidates/") ||
    endpoint.includes("/api/v1/interviews/") ||
    endpoint.includes("/api/v1/ai-assistant/optimize-cv-summary") ||
    endpoint.endsWith("/match") ||
    endpoint.includes("/match?") ||
    endpoint.endsWith("/coaching") ||
    endpoint.includes("/coaching?") ||
    endpoint === "/api/v1/applications" ||
    endpoint.startsWith("/api/v1/applications?") ||
    endpoint.includes("/applications/me") ||
    (endpoint.includes("/api/v1/applications/") && endpoint.endsWith("/cv"))
  ) {
    return "candidate";
  }

  return null;
}

let isRefreshing = false;
let refreshSubscribers: ((token: string | null) => void)[] = [];
let refreshPromise: Promise<string | null> | null = null;

function subscribeTokenRefresh(cb: (token: string | null) => void) {
  refreshSubscribers.push(cb);
}

function onRefreshed(token: string | null) {
  refreshSubscribers.forEach((cb) => cb(token));
  refreshSubscribers = [];
}

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = getStoredRefreshToken();
  if (!refreshToken) return null;

  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ refreshToken: refreshToken || "" }),
      });

      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          clearStoredTokens();
        }
        return null;
      }

      const data = await res.json();
      if (data.accessToken) {
        saveTokens(data.accessToken, data.refreshToken);
        return data.accessToken;
      }
      return null;
    } catch (networkErr) {
      console.warn("[Auth] Token refresh network failure:", networkErr);
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

interface RequestOptions extends RequestInit {
  requiresAuth?: boolean;
}

export async function apiClient<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { requiresAuth = true, headers = {}, body, ...customConfig } = options;

  const url = endpoint.startsWith("http") ? endpoint : `${API_BASE_URL}${endpoint}`;
  const requestHeaders = new Headers(headers);

  // Auto-detect JSON vs FormData
  const isFormData = body instanceof FormData;
  if (!isFormData && !requestHeaders.has("Content-Type")) {
    requestHeaders.set("Content-Type", "application/json");
  }

  // Attach dynamic Accept-Language header if not explicitly specified
  if (!requestHeaders.has("Accept-Language")) {
    requestHeaders.set("Accept-Language", getStoredLocale());
  }

  // Attach Role-Aware Bearer token if required
  if (requiresAuth) {
    const targetRole = determineRequiredRole(endpoint);
    let token: string | null = null;
    if (targetRole) {
      token = getRoleAccessToken(targetRole) || getStoredAccessToken();
    } else {
      const activeRole = (typeof window !== "undefined" ? localStorage.getItem(ACTIVE_ROLE_KEY) : null) as
        | "candidate"
        | "recruiter"
        | "admin"
        | null;
      if (activeRole) {
        token = getRoleAccessToken(activeRole);
      }
      if (!token) {
        token = getStoredAccessToken();
      }
    }

    if (token) {
      requestHeaders.set("Authorization", `Bearer ${token}`);
    }
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...customConfig,
      headers: requestHeaders,
      credentials: "include",
      body,
    });
  } catch (networkErr: unknown) {
    const msg = networkErr instanceof Error ? networkErr.message : "Network error";
    const target = API_BASE_URL || (typeof window !== "undefined" ? window.location.origin : "API Gateway");
    throw new ApiError(0, `Không thể kết nối đến máy chủ (${target}): ${msg}`, "NETWORK_ERROR");
  }

  // Handle 401 Unauthorized -> Attempt token refresh
  const isAuthBypassRefresh =
    endpoint.includes("/api/v1/auth/login") ||
    endpoint.includes("/api/v1/auth/register") ||
    endpoint.includes("/api/v1/auth/refresh") ||
    endpoint.includes("/api/v1/auth/logout") ||
    endpoint.includes("/api/v1/auth/oauth/");

  if (response.status === 401 && requiresAuth && !isAuthBypassRefresh) {
    if (!isRefreshing) {
      isRefreshing = true;
      const newToken = await refreshAccessToken();
      isRefreshing = false;
      onRefreshed(newToken);

      if (newToken) {
        requestHeaders.set("Authorization", `Bearer ${newToken}`);
        const retryRes = await fetch(url, {
          ...customConfig,
          headers: requestHeaders,
          credentials: "include",
          body,
        });
        if (!retryRes.ok) {
          const errData = await retryRes.json().catch(() => ({}));
          notifyQuotaExceededIfNeeded(retryRes.status, errData);
          throw new ApiError(
            retryRes.status,
            errData.message || retryRes.statusText,
            errData.errorCode || errData.code,
            extractErrorDetails(errData)
          );
        }
        if (retryRes.status === 204) return null as T;
        return (await retryRes.json()) as T;
      } else {
        clearStoredTokens();
        throw new ApiError(401, "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.", "UNAUTHORIZED");
      }
    } else {
      // Wait for ongoing refresh
      return new Promise<T>((resolve, reject) => {
        subscribeTokenRefresh(async (newToken) => {
          if (!newToken) {
            return reject(new ApiError(401, "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.", "UNAUTHORIZED"));
          }
          try {
            requestHeaders.set("Authorization", `Bearer ${newToken}`);
            const retryRes = await fetch(url, {
              ...customConfig,
              headers: requestHeaders,
              credentials: "include",
              body,
            });
            if (!retryRes.ok) {
              const errData = await retryRes.json().catch(() => ({}));
              notifyQuotaExceededIfNeeded(retryRes.status, errData);
              return reject(
                new ApiError(
                  retryRes.status,
                  errData.message || retryRes.statusText,
                  errData.errorCode || errData.code,
                  extractErrorDetails(errData)
                )
              );
            }
            if (retryRes.status === 204) return resolve(null as T);
            resolve((await retryRes.json()) as T);
          } catch (err) {
            reject(err);
          }
        });
      });
    }
  }

  // Handle non-2xx status
  if (!response.ok) {
    let errData: any = {};
    try {
      errData = await response.json();
    } catch {
      errData = { message: response.statusText };
    }
    notifyQuotaExceededIfNeeded(response.status, errData);
    throw new ApiError(
      response.status,
      errData.message || `Lỗi yêu cầu (${response.status})`,
      errData.errorCode || errData.code,
      extractErrorDetails(errData)
    );
  }

  if (response.status === 204) {
    return null as T;
  }

  return (await response.json()) as T;
}
