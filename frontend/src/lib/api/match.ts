import { apiClient } from "@/lib/api-client";
import { BackendJobResponse, PageResponse } from "./job";
import { PaginationParams } from "./application";

export interface BackendMatchResultResponse {
  id: string;
  candidateId: string;
  jobId: string;
  overallScore: number;
  skillScore?: number;
  experienceScore?: number;
  educationScore?: number;
  explanation?: string;
  createdAt: string;
}

/**
 * Candidate: Get AI match analysis for a job
 * Returns null if AI service is not available (graceful degradation)
 */
export async function getJobMatchApi(jobId: string): Promise<BackendMatchResultResponse | null> {
  try {
    return await apiClient<BackendMatchResultResponse>(`/api/v1/jobs/${jobId}/match`, {
      method: "GET",
      requiresAuth: true,
    });
  } catch (err: any) {
    if (err.status === 503 || err.status === 404) {
      return null;
    }
    throw err;
  }
}

/**
 * Recruiter: Get candidates ranking sorted by match score
 */
export async function getJobCandidatesRankingApi(
  jobId: string,
  params: PaginationParams = {}
): Promise<PageResponse<BackendMatchResultResponse>> {
  const query = new URLSearchParams();
  if (params.page !== undefined) query.append("page", params.page.toString());
  if (params.size !== undefined) query.append("size", params.size.toString());
  if (params.sort) query.append("sort", params.sort);

  const endpoint = `/api/v1/jobs/${jobId}/candidates/ranking${query.toString() ? `?${query.toString()}` : ""}`;
  return apiClient<PageResponse<BackendMatchResultResponse>>(endpoint, {
    method: "GET",
    requiresAuth: true,
  });
}

/**
 * Candidate: Get top recommended jobs based on CV embedding & skills
 */
export async function getRecommendedJobsApi(limit: number = 10): Promise<BackendJobResponse[]> {
  return apiClient<BackendJobResponse[]>(`/api/v1/candidates/me/recommendations?limit=${limit}`, {
    method: "GET",
    requiresAuth: true,
  });
}
