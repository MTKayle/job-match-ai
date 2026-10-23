import { apiClient } from "@/lib/api-client";

export interface CandidateProfileDto {
  id: string;
  userId: string;
  headline?: string;
  location?: string;
  summary?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CandidateProfileUpdateParams {
  headline?: string;
  location?: string;
  summary?: string;
}

export interface BackendCvDto {
  id: string;
  candidateId: string;
  originalFilename?: string;
  fileName?: string;
  fileUrl?: string;
  fileSize?: number;
  status: "ACTIVE" | "ARCHIVED";
  isPrimary?: boolean;
  aiProcessingStatus: "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";
  createdAt: string;
  updatedAt: string;
}

export interface ExperienceDto {
  id: string;
  companyName: string;
  position: string;
  startDate: string;
  endDate?: string;
  isCurrent: boolean;
  description?: string;
}

export interface EducationDto {
  id: string;
  institution: string;
  degree: string;
  fieldOfStudy?: string;
  startDate: string;
  endDate?: string;
  gpa?: number;
}

export interface SkillDto {
  id: string;
  skillName: string;
  yearsExperience?: number;
  proficiencyLevel?: string;
}

// Profile API
export async function getProfileApi(): Promise<CandidateProfileDto> {
  return apiClient<CandidateProfileDto>("/api/v1/candidates/me/profile");
}

export async function updateProfileApi(params: CandidateProfileUpdateParams): Promise<CandidateProfileDto> {
  return apiClient<CandidateProfileDto>("/api/v1/candidates/me/profile", {
    method: "PUT",
    body: JSON.stringify(params),
  });
}

// CV API
export async function uploadCvApi(file: File): Promise<BackendCvDto> {
  const formData = new FormData();
  formData.append("file", file);

  return apiClient<BackendCvDto>("/api/v1/candidates/me/cvs", {
    method: "POST",
    body: formData,
  });
}

export async function listCvsApi(): Promise<BackendCvDto[]> {
  return apiClient<BackendCvDto[]>("/api/v1/candidates/me/cvs");
}

export async function getCvApi(id: string): Promise<BackendCvDto> {
  return apiClient<BackendCvDto>(`/api/v1/candidates/me/cvs/${id}`);
}

export async function deleteCvApi(id: string): Promise<void> {
  return apiClient<void>(`/api/v1/candidates/me/cvs/${id}`, {
    method: "DELETE",
  });
}

export async function activateCvApi(id: string): Promise<BackendCvDto> {
  return apiClient<BackendCvDto>(`/api/v1/candidates/me/cvs/${id}/activate`, {
    method: "PUT",
  });
}

export async function archiveCvApi(id: string): Promise<BackendCvDto> {
  return apiClient<BackendCvDto>(`/api/v1/candidates/me/cvs/${id}/archive`, {
    method: "PUT",
  });
}

// Experiences API
export async function listExperiencesApi(): Promise<ExperienceDto[]> {
  return apiClient<ExperienceDto[]>("/api/v1/candidates/me/experiences");
}

// Educations API
export async function listEducationsApi(): Promise<EducationDto[]> {
  return apiClient<EducationDto[]>("/api/v1/candidates/me/educations");
}

// Skills API
export async function listSkillsApi(): Promise<SkillDto[]> {
  return apiClient<SkillDto[]>("/api/v1/candidates/me/skills");
}
