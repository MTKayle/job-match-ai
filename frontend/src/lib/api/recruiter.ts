import { apiClient } from "@/lib/api-client";

export interface BackendRecruiterProfileResponse {
  id: string;
  userId: string;
  email: string;
  fullName: string;
  companyId?: string;
  companyName?: string;
  title?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BackendRecruiterProfileRequest {
  companyId: string;
  title?: string;
}

/**
 * Recruiter: Get own profile
 */
export async function getRecruiterProfileApi(): Promise<BackendRecruiterProfileResponse> {
  return apiClient<BackendRecruiterProfileResponse>("/api/v1/recruiters/me/profile", {
    method: "GET",
    requiresAuth: true,
  });
}

/**
 * Recruiter: Upsert profile (link company and set title)
 */
export async function updateRecruiterProfileApi(
  data: BackendRecruiterProfileRequest
): Promise<BackendRecruiterProfileResponse> {
  return apiClient<BackendRecruiterProfileResponse>("/api/v1/recruiters/me/profile", {
    method: "PUT",
    requiresAuth: true,
    body: JSON.stringify(data),
  });
}
