/**
 * API Client for JobMatch AI Backend (Spring Boot Core @ port 8080)
 * Handles JWT Authorization headers, automatic Token Refresh, and error wrapping.
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

export const ACCESS_TOKEN_KEY = "jobmatch_access_token";
export const REFRESH_TOKEN_KEY = "jobmatch_refresh_token";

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
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function saveTokens(accessToken: string, refreshToken?: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  if (refreshToken) {
    localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  }
}

export function clearStoredTokens() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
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

  // Attach Bearer token if required
  if (requiresAuth) {
    const token = getStoredAccessToken();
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
