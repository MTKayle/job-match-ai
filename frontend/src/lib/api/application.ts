import {
  apiClient,
  API_BASE_URL,
  ApiError,
  getRoleAccessToken,
  getStoredAccessToken,
} from "@/lib/api-client";
import { PageResponse } from "./job";

export type BackendApplicationStatus =
  | "APPLIED"
  | "SCREENING"
  | "SHORTLISTED"
  | "INTERVIEW"
  | "ACCEPTED"
  | "REJECTED";

export interface BackendApplicationResponse {
  id: string;
  candidateId: string;
  candidateName: string;
  candidateEmail?: string;
  candidateHeadline?: string;
  candidateLocation?: string;
  candidateSummary?: string;
  candidateSkills?: string[];
  jobId: string;
  jobTitle: string;
  cvId: string;
  cvOriginalFilename?: string;
  cvMetadata?: any;
  status: BackendApplicationStatus;
  isLocked?: boolean;
  coverNote?: string;
  matchScore?: number;
  skillScore?: number;
  experienceScore?: number;
  educationScore?: number;
  matchExplanation?: string;
  matchedSkills?: string[];
  missingSkills?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface BackendApplicationRequest {
  jobId: string;
  cvId: string;
  coverNote?: string;
}

export interface BackendApplicationStatusUpdateRequest {
  status: BackendApplicationStatus;
  note?: string;
}

export interface BackendApplicationStatusHistoryResponse {
  id: string;
  applicationId: string;
  fromStatus?: BackendApplicationStatus;
  toStatus: BackendApplicationStatus;
  changedById?: string;
  changedByName?: string;
  note?: string;
  createdAt: string;
}

export interface PaginationParams {
  page?: number;
  size?: number;
  sort?: string;
}

/**
 * Candidate: Apply for a job
 */
export async function applyJobApi(data: BackendApplicationRequest): Promise<BackendApplicationResponse> {
  return apiClient<BackendApplicationResponse>("/api/v1/applications", {
    method: "POST",
    requiresAuth: true,
    body: JSON.stringify(data),
  });
}

/**
 * Candidate: Get my applications with pagination
 */
export async function listCandidateApplicationsApi(
  params: PaginationParams = {}
): Promise<PageResponse<BackendApplicationResponse>> {
  const query = new URLSearchParams();
  if (params.page !== undefined) query.append("page", params.page.toString());
  if (params.size !== undefined) query.append("size", params.size.toString());
  if (params.sort) query.append("sort", params.sort);

  const endpoint = `/api/v1/applications/me${query.toString() ? `?${query.toString()}` : ""}`;
  return apiClient<PageResponse<BackendApplicationResponse>>(endpoint, {
    method: "GET",
    requiresAuth: true,
  });
}

/**
 * Owner (Candidate or Recruiter): Get application details
 */
export async function getApplicationApi(id: string): Promise<BackendApplicationResponse> {
  return apiClient<BackendApplicationResponse>(`/api/v1/applications/${id}`, {
    method: "GET",
    requiresAuth: true,
  });
}

/**
 * Owner: Get application status history
 */
export async function getApplicationHistoryApi(
  id: string
): Promise<BackendApplicationStatusHistoryResponse[]> {
  return apiClient<BackendApplicationStatusHistoryResponse[]>(`/api/v1/applications/${id}/history`, {
    method: "GET",
    requiresAuth: true,
  });
}

/**
 * Recruiter: Update application status
 */
export async function updateApplicationStatusApi(
  id: string,
  data: BackendApplicationStatusUpdateRequest
): Promise<BackendApplicationResponse> {
  return apiClient<BackendApplicationResponse>(`/api/v1/applications/${id}/status`, {
    method: "PUT",
    requiresAuth: true,
    body: JSON.stringify(data),
  });
}

/**
 * Recruiter: List applications for a specific job
 */
export async function listJobApplicationsApi(
  jobId: string,
  params: PaginationParams = {}
): Promise<PageResponse<BackendApplicationResponse>> {
  const query = new URLSearchParams();
  if (params.page !== undefined) query.append("page", params.page.toString());
  if (params.size !== undefined) query.append("size", params.size.toString());
  if (params.sort) query.append("sort", params.sort);

  const endpoint = `/api/v1/jobs/${jobId}/applications${query.toString() ? `?${query.toString()}` : ""}`;
  return apiClient<PageResponse<BackendApplicationResponse>>(endpoint, {
    method: "GET",
    requiresAuth: true,
  });
}

/**
 * Recruiter: List all applications submitted to recruiter's company across all jobs
 */
export async function listCompanyApplicationsApi(
  params: PaginationParams = {}
): Promise<PageResponse<BackendApplicationResponse>> {
  const query = new URLSearchParams();
  if (params.page !== undefined) query.append("page", params.page.toString());
  if (params.size !== undefined) query.append("size", params.size.toString());
  if (params.sort) query.append("sort", params.sort);

  const endpoint = `/api/v1/applications/company${query.toString() ? `?${query.toString()}` : ""}`;
  return apiClient<PageResponse<BackendApplicationResponse>>(endpoint, {
    method: "GET",
    requiresAuth: true,
  });
}

/**
 * Candidate: Update CV for an existing application (only allowed while status is APPLIED and not locked)
 */
export async function updateApplicationCvApi(
  id: string,
  cvId: string
): Promise<BackendApplicationResponse> {
  return apiClient<BackendApplicationResponse>(`/api/v1/applications/${id}/cv`, {
    method: "PUT",
    requiresAuth: true,
    body: JSON.stringify({ cvId }),
  });
}

/**
 * Recruiter: Get AI candidate screening & risk assessment (Bar-Raiser B2B Deep Match)
 */
export async function getApplicationScreeningApi(
  id: string,
  forceRefresh: boolean = false,
  locale?: string
): Promise<import("@/types").RecruiterDeepMatchResult | null> {
  try {
    const query = new URLSearchParams();
    if (forceRefresh) query.append("forceRefresh", "true");
    if (locale) query.append("locale", locale);
    const endpoint = `/api/v1/applications/${id}/screening${query.toString() ? `?${query.toString()}` : ""}`;
    return await apiClient<import("@/types").RecruiterDeepMatchResult>(endpoint, {
      method: "GET",
      requiresAuth: true,
    });
  } catch (err: any) {
    if (err?.status === 503 || err?.status === 404) {
      return null;
    }
    throw err;
  }
}

/**
 * Recruiter / Admin: Download the original uploaded PDF CV for an application
 */
export async function downloadApplicationCvFileApi(
  applicationId: string,
  fallbackFilename?: string
): Promise<{ blob: Blob; filename: string }> {
  const token =
    getRoleAccessToken("recruiter") ||
    getRoleAccessToken("admin") ||
    getStoredAccessToken();

  const headers = new Headers();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE_URL}/api/v1/applications/${applicationId}/cv/file`, {
    method: "GET",
    headers,
    credentials: "include",
  });

  if (!res.ok) {
    let message = `Không thể tải xuống file CV (${res.status})`;
    try {
      const errJson = await res.json();
      if (errJson?.message) message = errJson.message;
    } catch {
      // ignore non-JSON body
    }
    throw new ApiError(res.status, message);
  }

  let filename = fallbackFilename || "candidate-cv.pdf";
  const disposition = res.headers.get("Content-Disposition") || res.headers.get("content-disposition");
  if (disposition) {
    const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
    const asciiMatch = disposition.match(/filename="?([^"]+)"?/i);
    if (utf8Match?.[1]) {
      try {
        filename = decodeURIComponent(utf8Match[1]);
      } catch {
        filename = utf8Match[1];
      }
    } else if (asciiMatch?.[1]) {
      filename = asciiMatch[1];
    }
  }
  if (!filename.toLowerCase().endsWith(".pdf")) {
    filename = `${filename}.pdf`;
  }

  const blob = await res.blob();
  return { blob, filename };
}

