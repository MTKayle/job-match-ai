import { apiClient } from "@/lib/api-client";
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
  jobId: string;
  jobTitle: string;
  cvId: string;
  status: BackendApplicationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface BackendApplicationRequest {
  jobId: string;
  cvId: string;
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
