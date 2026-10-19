import { apiClient } from "@/lib/api-client";

export interface BackendCompanyResponse {
  id: string;
  name: string;
  website?: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BackendCompanyRequest {
  name: string;
  website?: string;
  description?: string;
}

/**
 * Public: List all companies
 */
export async function listCompaniesApi(): Promise<BackendCompanyResponse[]> {
  return apiClient<BackendCompanyResponse[]>("/api/v1/companies", {
    method: "GET",
    requiresAuth: false,
  });
}

/**
 * Public: Get company by ID
 */
export async function getCompanyApi(id: string): Promise<BackendCompanyResponse> {
  return apiClient<BackendCompanyResponse>(`/api/v1/companies/${id}`, {
    method: "GET",
    requiresAuth: false,
  });
}

/**
 * Recruiter: Create new company
 */
export async function createCompanyApi(data: BackendCompanyRequest): Promise<BackendCompanyResponse> {
  return apiClient<BackendCompanyResponse>("/api/v1/companies", {
    method: "POST",
    requiresAuth: true,
    body: JSON.stringify(data),
  });
}
