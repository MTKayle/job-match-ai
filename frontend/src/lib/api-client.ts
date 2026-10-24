/**
 * API Client for JobMatch AI Backend (Spring Boot Core @ port 8180)
 * Handles JWT Authorization headers, role-aware token routing, automatic Token Refresh, and error wrapping.
 */

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8180";

export const ACCESS_TOKEN_KEY = "jobmatch_access_token";
export const REFRESH_TOKEN_KEY = "jobmatch_refresh_token";
export const CANDIDATE_ACCESS_TOKEN_KEY = "jobmatch_candidate_access_token";
export const CANDIDATE_REFRESH_TOKEN_KEY = "jobmatch_candidate_refresh_token";
export const RECRUITER_ACCESS_TOKEN_KEY = "jobmatch_recruiter_access_token";
export const RECRUITER_REFRESH_TOKEN_KEY = "jobmatch_recruiter_refresh_token";
export const ACTIVE_ROLE_KEY = "jobmatch_user_role";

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

export function getStoredAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getStoredRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  const direct = localStorage.getItem(REFRESH_TOKEN_KEY);
  if (direct) return direct;
  const activeRole = localStorage.getItem(ACTIVE_ROLE_KEY);
  if (activeRole === "recruiter") {
    return localStorage.getItem(RECRUITER_REFRESH_TOKEN_KEY) || localStorage.getItem(CANDIDATE_REFRESH_TOKEN_KEY);
  }
  return localStorage.getItem(CANDIDATE_REFRESH_TOKEN_KEY) || localStorage.getItem(RECRUITER_REFRESH_TOKEN_KEY);
}

export function getRoleAccessToken(role: "candidate" | "recruiter"): string | null {
  if (typeof window === "undefined") return null;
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
}

export function saveRoleTokens(
  role: "candidate" | "recruiter",
  accessToken: string,
  refreshToken?: string
) {
  if (typeof window === "undefined") return;
  const accessKey = role === "recruiter" ? RECRUITER_ACCESS_TOKEN_KEY : CANDIDATE_ACCESS_TOKEN_KEY;
  const refreshKey = role === "recruiter" ? RECRUITER_REFRESH_TOKEN_KEY : CANDIDATE_REFRESH_TOKEN_KEY;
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
}

export function determineRequiredRole(endpoint: string): "candidate" | "recruiter" | null {
  // Explicit Recruiter endpoints
  if (
    endpoint.includes("/api/v1/recruiters/") ||
    endpoint.includes("/api/v1/jobs/my") ||
    endpoint.includes("/publish") ||
    endpoint.includes("/close") ||
    endpoint.includes("/candidates/ranking") ||
    (endpoint.includes("/api/v1/jobs/") && endpoint.includes("/applications")) ||
    (endpoint.includes("/api/v1/applications/") && (endpoint.includes("/status") || endpoint.includes("/screening")))
  ) {
    return "recruiter";
  }

  // Explicit Candidate endpoints
  if (
    endpoint.includes("/api/v1/candidates/") ||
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

const DEMO_CREDENTIALS = {
  candidate: { email: "thanhvanguyen90@gmail.com", password: "12345678" },
  recruiter: { email: "thanhvanguyen902@gmail.com", password: "12345678" },
};

async function loginDemoRole(role: "candidate" | "recruiter"): Promise<string | null> {
  try {
    const creds = DEMO_CREDENTIALS[role];
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(creds),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.tokens?.accessToken) {
      saveRoleTokens(role, data.tokens.accessToken, data.tokens.refreshToken);
      return data.tokens.accessToken;
    }
    return null;
  } catch {
    return null;
  }
}

let isRefreshing = false;
let refreshSubscribers: ((token: string | null) => void)[] = [];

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

  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });

    if (!res.ok) {
      clearStoredTokens();
      return null;
    }

    const data = await res.json();
    if (data.accessToken) {
      saveTokens(data.accessToken, data.refreshToken);
      return data.accessToken;
    }
    return null;
  } catch {
    clearStoredTokens();
    return null;
  }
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

  // Attach Role-Aware Bearer token if required
  if (requiresAuth) {
    const targetRole = determineRequiredRole(endpoint);
    let token: string | null = null;
    if (targetRole) {
      token = getRoleAccessToken(targetRole);
      if (!token) {
        token = await loginDemoRole(targetRole);
      }
    } else {
      const activeRole = (typeof window !== "undefined" ? localStorage.getItem(ACTIVE_ROLE_KEY) : null) as "candidate" | "recruiter" | null;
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
      body,
    });
  } catch (networkErr: unknown) {
    const msg = networkErr instanceof Error ? networkErr.message : "Network error";
    throw new ApiError(0, `Không thể kết nối đến máy chủ (${API_BASE_URL}): ${msg}`, "NETWORK_ERROR");
  }

  // Handle 403 Forbidden -> Auto-recover with correct demo role token if available
  if (response.status === 403 && requiresAuth && !endpoint.includes("/api/v1/auth/")) {
    const targetRole = determineRequiredRole(endpoint);
    if (targetRole) {
      const freshToken = await loginDemoRole(targetRole);
      if (freshToken) {
        requestHeaders.set("Authorization", `Bearer ${freshToken}`);
        const retryRes = await fetch(url, {
          ...customConfig,
          headers: requestHeaders,
          body,
        });
        if (retryRes.ok) {
          if (retryRes.status === 204) return null as T;
          return (await retryRes.json()) as T;
        }
      }
    }
  }

  // Handle 401 Unauthorized -> Attempt token refresh
  if (response.status === 401 && requiresAuth && !endpoint.includes("/api/v1/auth/")) {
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
          body,
        });
        if (!retryRes.ok) {
          const errData = await retryRes.json().catch(() => ({}));
          throw new ApiError(retryRes.status, errData.message || retryRes.statusText, errData.code);
        }
        if (retryRes.status === 204) return null as T;
        return (await retryRes.json()) as T;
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
              body,
            });
            if (!retryRes.ok) {
              const errData = await retryRes.json().catch(() => ({}));
              return reject(new ApiError(retryRes.status, errData.message || retryRes.statusText, errData.code));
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
    throw new ApiError(
      response.status,
      errData.message || `Lỗi yêu cầu (${response.status})`,
      errData.code,
      errData.details
    );
  }

  if (response.status === 204) {
    return null as T;
  }

  return (await response.json()) as T;
}
