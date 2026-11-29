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
  version?: number;
  status: "ACTIVE" | "UPLOADED" | "ARCHIVED";
  isPrimary?: boolean;
  aiProcessingStatus: "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";
  metadata?: string | Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface ExperienceDto {
  id: string;
  companyName: string;
  title: string;
  startedOn: string;
  endedOn?: string;
  description?: string;
  years?: number;
}

export interface EducationDto {
  id: string;
  institution: string;
  degree: string;
  fieldOfStudy?: string;
  startedOn?: string;
  endedOn?: string;
  startDate?: string;
  endDate?: string;
  gpa?: string | number;
}

export interface SkillDto {
  id: string;
  name: string;
  proficiency?: string;
  yearsExperience?: number;
}

export interface CertificateDto {
  id: string;
  name: string;
  issuer?: string;
  issuedOn?: string;
  expiryDate?: string;
  credentialId?: string;
  credentialUrl?: string;
}

export interface LanguageDto {
  id: string;
  name: string;
  proficiency: string;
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
export async function uploadCvApi(
  file: File,
  metadata?: Record<string, unknown>
): Promise<BackendCvDto> {
  const formData = new FormData();
  formData.append("file", file);
  if (metadata) {
    formData.append("metadata", JSON.stringify(metadata));
  }

  return apiClient<BackendCvDto>("/api/v1/candidates/me/cvs", {
    method: "POST",
    body: formData,
  });
}

export async function updateCvApi(
  id: string,
  file: File,
  metadata?: Record<string, unknown>
): Promise<BackendCvDto> {
  const formData = new FormData();
  formData.append("file", file);
  if (metadata) {
    formData.append("metadata", JSON.stringify(metadata));
  }

  return apiClient<BackendCvDto>(`/api/v1/candidates/me/cvs/${id}`, {
    method: "PUT",
    body: formData,
  });
}

export async function renameCvApi(id: string, title: string): Promise<BackendCvDto> {
  return apiClient<BackendCvDto>(`/api/v1/candidates/me/cvs/${id}/rename`, {
    method: "PATCH",
    body: JSON.stringify({ title }),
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

export async function addExperienceApi(data: {
  companyName: string;
  title: string;
  startedOn: string;
  endedOn?: string;
  description?: string;
}): Promise<ExperienceDto> {
  return apiClient<ExperienceDto>("/api/v1/candidates/me/experiences", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function deleteExperienceApi(id: string): Promise<void> {
  return apiClient<void>(`/api/v1/candidates/me/experiences/${id}`, {
    method: "DELETE",
  });
}

// Educations API
export async function listEducationsApi(): Promise<EducationDto[]> {
  return apiClient<EducationDto[]>("/api/v1/candidates/me/educations");
}

export async function addEducationApi(data: {
  institution: string;
  degree: string;
  fieldOfStudy?: string;
  startedOn?: string;
  endedOn?: string;
}): Promise<EducationDto> {
  return apiClient<EducationDto>("/api/v1/candidates/me/educations", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function deleteEducationApi(id: string): Promise<void> {
  return apiClient<void>(`/api/v1/candidates/me/educations/${id}`, {
    method: "DELETE",
  });
}

// Skills API
export async function listSkillsApi(): Promise<SkillDto[]> {
  return apiClient<SkillDto[]>("/api/v1/candidates/me/skills");
}

export async function addSkillApi(data: {
  name: string;
  proficiency?: string;
  yearsExperience?: number;
}): Promise<SkillDto> {
  return apiClient<SkillDto>("/api/v1/candidates/me/skills", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function deleteSkillApi(id: string): Promise<void> {
  return apiClient<void>(`/api/v1/candidates/me/skills/${id}`, {
    method: "DELETE",
  });
}

// Certificates API
export async function listCertificatesApi(): Promise<CertificateDto[]> {
  return apiClient<CertificateDto[]>("/api/v1/candidates/me/certificates");
}

export async function addCertificateApi(data: {
  name: string;
  issuer?: string;
  issuedOn?: string;
  expiryDate?: string;
  credentialId?: string;
  credentialUrl?: string;
}): Promise<CertificateDto> {
  return apiClient<CertificateDto>("/api/v1/candidates/me/certificates", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function deleteCertificateApi(id: string): Promise<void> {
  return apiClient<void>(`/api/v1/candidates/me/certificates/${id}`, {
    method: "DELETE",
  });
}

// Languages API
export async function listLanguagesApi(): Promise<LanguageDto[]> {
  return apiClient<LanguageDto[]>("/api/v1/candidates/me/languages");
}

export async function addLanguageApi(data: {
  name: string;
  proficiency: string;
}): Promise<LanguageDto> {
  return apiClient<LanguageDto>("/api/v1/candidates/me/languages", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function deleteLanguageApi(id: string): Promise<void> {
  return apiClient<void>(`/api/v1/candidates/me/languages/${id}`, {
    method: "DELETE",
  });
}
