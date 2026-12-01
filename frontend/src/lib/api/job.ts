import { apiClient } from "@/lib/api-client";
import { isUuid } from "@/lib/utils";

export type BackendJobStatus = "DRAFT" | "PUBLISHED" | "CLOSED" | "ARCHIVED";
export type BackendJobType = "FULL_TIME" | "PART_TIME" | "CONTRACT" | "FREELANCE" | "INTERNSHIP";
export type BackendJobLevel = "INTERN" | "FRESHER" | "JUNIOR" | "MID_LEVEL" | "SENIOR" | "LEAD" | "MANAGER";

export interface BackendJobResponse {
  id: string;
  companyId: string;
  companyName: string;
  createdById?: string;
  title: string;
  description: string;
  location: string;
  jobStatus: BackendJobStatus;
  jobType: BackendJobType;
  jobLevel: BackendJobLevel;
  experienceMin?: number;
  experienceMax?: number;
  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency?: string;
  isActive: boolean;
  closesOn?: string;
  aiProcessingStatus?: string;
  applicantCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface BackendJobRequirementResponse {
  id: string;
  jobId: string;
  skillId?: string;
  category: string;
  name: string;
  minimumYears?: number;
  minimumProficiency?: string;
  isRequired: boolean;
}

export interface BackendJobRequest {
  title: string;
  description: string;
  location?: string;
  jobType?: BackendJobType;
  jobLevel?: BackendJobLevel;
  experienceMin?: number;
  experienceMax?: number;
  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency?: string;
  closesOn?: string;
}

export interface BackendJobRequirementRequest {
  category?: string;
  name: string;
  minimumYears?: number;
  minimumProficiency?: string;
  isRequired?: boolean;
}

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

export interface JobFilterParams {
  keyword?: string;
  location?: string;
  companyId?: string;
  page?: number;
  size?: number;
  sort?: string;
}

/**
 * Public: List published jobs with pagination & filter
 */
export async function listPublicJobsApi(params: JobFilterParams = {}): Promise<PageResponse<BackendJobResponse>> {
  const query = new URLSearchParams();
  if (params.keyword) query.append("keyword", params.keyword);
  if (params.location && params.location !== "Tất cả địa điểm" && params.location !== "Tất cả") {
    query.append("location", params.location);
  }
  if (params.companyId) query.append("companyId", params.companyId);
  if (params.page !== undefined) query.append("page", params.page.toString());
  if (params.size !== undefined) query.append("size", params.size.toString());
  if (params.sort) query.append("sort", params.sort);

  const endpoint = `/api/v1/jobs${query.toString() ? `?${query.toString()}` : ""}`;
  return apiClient<PageResponse<BackendJobResponse>>(endpoint, {
    method: "GET",
    requiresAuth: false,
  });
}

/**
 * Public: Get published job by ID
 */
export async function getPublicJobApi(id: string): Promise<BackendJobResponse> {
  if (!isUuid(id)) {
    throw new Error(`Invalid job UUID: ${id}`);
  }
  return apiClient<BackendJobResponse>(`/api/v1/jobs/${id}`, {
    method: "GET",
    requiresAuth: false,
  });
}

/**
 * Public: Get requirements for a job
 */
export async function listJobRequirementsApi(jobId: string): Promise<BackendJobRequirementResponse[]> {
  if (!isUuid(jobId)) {
    return [];
  }
  return apiClient<BackendJobRequirementResponse[]>(`/api/v1/jobs/${jobId}/requirements`, {
    method: "GET",
    requiresAuth: false,
  });
}

/**
 * Recruiter: Create new job (status = DRAFT)
 */
export async function createJobApi(data: BackendJobRequest): Promise<BackendJobResponse> {
  return apiClient<BackendJobResponse>("/api/v1/jobs", {
    method: "POST",
    requiresAuth: true,
    body: JSON.stringify(data),
  });
}

/**
 * Recruiter: Update job
 */
export async function updateJobApi(jobId: string, data: BackendJobRequest): Promise<BackendJobResponse> {
  return apiClient<BackendJobResponse>(`/api/v1/jobs/${jobId}`, {
    method: "PUT",
    requiresAuth: true,
    body: JSON.stringify(data),
  });
}

/**
 * Recruiter: Publish job (DRAFT -> PUBLISHED)
 */
export async function publishJobApi(jobId: string): Promise<BackendJobResponse> {
  return apiClient<BackendJobResponse>(`/api/v1/jobs/${jobId}/publish`, {
    method: "POST",
    requiresAuth: true,
  });
}

/**
 * Recruiter: Close job (PUBLISHED -> CLOSED)
 */
export async function closeJobApi(jobId: string): Promise<BackendJobResponse> {
  return apiClient<BackendJobResponse>(`/api/v1/jobs/${jobId}/close`, {
    method: "POST",
    requiresAuth: true,
  });
}

/**
 * Recruiter: List my company's jobs
 */
export async function listMyCompanyJobsApi(): Promise<BackendJobResponse[]> {
  return apiClient<BackendJobResponse[]>("/api/v1/jobs/my", {
    method: "GET",
    requiresAuth: true,
  });
}

/**
 * Recruiter: Add requirement to a job
 */
export async function addJobRequirementApi(
  jobId: string,
  data: BackendJobRequirementRequest
): Promise<BackendJobRequirementResponse> {
  return apiClient<BackendJobRequirementResponse>(`/api/v1/jobs/${jobId}/requirements`, {
    method: "POST",
    requiresAuth: true,
    body: JSON.stringify(data),
  });
}

/**
 * Recruiter: Delete requirement from a job
 */
export async function deleteJobRequirementApi(jobId: string, reqId: string): Promise<void> {
  return apiClient<void>(`/api/v1/jobs/${jobId}/requirements/${reqId}`, {
    method: "DELETE",
    requiresAuth: true,
  });
}
