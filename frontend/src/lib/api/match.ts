import { apiClient, ApiError } from "@/lib/api-client";
import { isUuid } from "@/lib/utils";
import { BackendJobResponse, PageResponse } from "./job";
import { PaginationParams } from "./application";

let aiMatchCircuitOpenUntil = 0;

export function isAiMatchCircuitOpen(): boolean {
  return Date.now() < aiMatchCircuitOpenUntil;
}

export function resetAiMatchCircuit(): void {
  aiMatchCircuitOpenUntil = 0;
}

export interface BackendMatchResultResponse {
  id: string;
  candidateId: string;
  jobId: string;
  overallScore: number;
  skillScore?: number;
  experienceScore?: number;
  educationScore?: number | null;
  educationStatus?: string;
  explanation?: string;
  matchedSkills?: string[];
  matched_skills?: string[];
  missingSkills?: string[];
  missing_skills?: string[];
  createdAt: string;
}

/**
 * Candidate: Get AI match analysis for a job
 * Optional cvId allows previewing match score with a specific CV from Candidate's storage.
 * If candidate already applied, returns match score with the submitted CV.
 * Returns null if AI service is not available (graceful degradation)
 */
export async function getJobMatchApi(
  jobId: string,
  cvId?: string,
  refresh: boolean = false,
  locale?: string
): Promise<BackendMatchResultResponse | null> {
  if (!isUuid(jobId) || (cvId && !isUuid(cvId))) {
    return null;
  }
  if (!refresh && isAiMatchCircuitOpen()) {
    return null;
  }
  try {
    const params = new URLSearchParams();
    if (cvId) params.append("cvId", cvId);
    if (refresh) params.append("refresh", "true");
    if (locale) params.append("locale", locale);
    const query = params.toString() ? `?${params.toString()}` : "";

    const res = await apiClient<BackendMatchResultResponse>(`/api/v1/jobs/${jobId}/match${query}`, {
      method: "GET",
      requiresAuth: true,
    });
    resetAiMatchCircuit();
    return res;
  } catch (err: unknown) {
    // Open short circuit-breaker on 503/502/network failure to avoid N+1 error storms
    if (err instanceof ApiError && (err.status === 503 || err.status === 502 || err.status === 0)) {
      aiMatchCircuitOpenUntil = Date.now() + 30_000;
    }
    return null;
  }
}

/**
 * Candidate: Get AI Career Coaching & Interview Advisory for a job (B2C Deep Match)
 * Sub-5ms response if cached; runs Gemini LLM analysis if not cached.
 */
export async function getCandidateCoachingApi(
  jobId: string,
  cvId?: string,
  forceRefresh: boolean = false,
  locale?: string
): Promise<import("@/types").CandidateDeepMatchResult | null> {
  if (!isUuid(jobId) || (cvId && !isUuid(cvId))) {
    return null;
  }
  try {
    const query = new URLSearchParams();
    if (cvId) query.append("cvId", cvId);
    if (forceRefresh) query.append("forceRefresh", "true");
    if (locale) query.append("locale", locale);

    const endpoint = `/api/v1/jobs/${jobId}/coaching${query.toString() ? `?${query.toString()}` : ""}`;
    const raw = await apiClient<any>(endpoint, {
      method: "GET",
      requiresAuth: true,
    });
    if (!raw) return null;

    const rawScore = raw.matchScore ?? raw.match_score ?? 0;
    const strengths: string[] = Array.isArray(raw.strengths)
      ? raw.strengths
      : Array.isArray(raw.core_strengths)
      ? raw.core_strengths
      : [];
    const skillGaps: string[] = Array.isArray(raw.skillGaps)
      ? raw.skillGaps
      : Array.isArray(raw.skill_gaps)
      ? raw.skill_gaps
      : [];
    const cvCustomizationTips: string[] = Array.isArray(raw.cvCustomizationTips)
      ? raw.cvCustomizationTips
      : Array.isArray(raw.cv_customization_tips)
      ? raw.cv_customization_tips
      : [];
    const interviewTips: string[] = Array.isArray(raw.interviewTips)
      ? raw.interviewTips
      : Array.isArray(raw.interviewTalkingPoints)
      ? raw.interviewTalkingPoints
      : Array.isArray(raw.interview_talking_points)
      ? raw.interview_talking_points
      : [];

    return {
      ...raw,
      candidateId: raw.candidateId ?? raw.candidate_id ?? "",
      jobId: raw.jobId ?? raw.job_id ?? jobId,
      cvId: raw.cvId ?? raw.cv_id ?? cvId,
      matchScore: typeof rawScore === "number" ? rawScore : Number(rawScore) || 0,
      strengths,
      skillGaps,
      cvCustomizationTips,
      interviewTips,
      interviewTalkingPoints: interviewTips,
      preparationAdvice: raw.preparationAdvice || (cvCustomizationTips.length > 0 ? cvCustomizationTips[0] : ""),
    };
  } catch (err: unknown) {
    if (err instanceof ApiError && (err.status === 402 || err.status === 404)) {
      throw err;
    }
    return null;
  }
}

export async function getJobCandidatesRankingApi(
  jobId: string,
  params: PaginationParams = {}
): Promise<PageResponse<BackendMatchResultResponse>> {
  if (!isUuid(jobId)) {
    return {
      content: [],
      totalElements: 0,
      totalPages: 0,
      size: params.size || 20,
      number: params.page || 0,
      first: true,
      last: true,
      empty: true,
    };
  }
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

export interface BackendRecommendedJobResponse extends BackendJobResponse {
  score?: number | null;
  matchedSkills?: string[];
}

export interface NotificationPreferenceResponse {
  emailApplicationUpdates: boolean;
  emailJobAlerts: boolean;
  jobAlertFrequency: "DAILY" | "WEEKLY" | "OFF";
  minMatchScore: number;
  emailBounced: boolean;
  preferredLocale: "vi" | "en";
}

/**
 * Candidate: Get top recommended jobs based on CV embedding & skills
 */
export async function getRecommendedJobsApi(limit: number = 10): Promise<BackendRecommendedJobResponse[]> {
  return apiClient<BackendRecommendedJobResponse[]>(`/api/v1/candidates/me/recommendations?limit=${limit}`, {
    method: "GET",
    requiresAuth: true,
  });
}

/**
 * Candidate: Get paginated precomputed recommended jobs directly from PostgreSQL
 */
export async function getRecommendedJobsPagedApi(
  page: number = 0,
  size: number = 12
): Promise<PageResponse<BackendRecommendedJobResponse>> {
  return apiClient<PageResponse<BackendRecommendedJobResponse>>(
    `/api/v1/candidates/me/recommendations/paged?page=${page}&size=${size}`,
    {
      method: "GET",
      requiresAuth: true,
    }
  );
}

export async function getNotificationPreferencesApi(): Promise<NotificationPreferenceResponse> {
  return apiClient<NotificationPreferenceResponse>("/api/v1/candidates/me/notification-preferences", {
    method: "GET",
    requiresAuth: true,
  });
}

export async function updateNotificationPreferencesApi(
  payload: Partial<Omit<NotificationPreferenceResponse, "emailBounced">>
): Promise<NotificationPreferenceResponse> {
  return apiClient<NotificationPreferenceResponse>("/api/v1/candidates/me/notification-preferences", {
    method: "PUT",
    requiresAuth: true,
    body: JSON.stringify(payload),
  });
}

