import { apiClient } from "@/lib/api-client";
import {
  CreateInterviewSessionRequest,
  InterviewSessionResponse,
  InterviewReportResponse,
} from "@/types";

// =========================================================================
// Real Backend API Endpoints (JobMatch Core @ 8180 & interview-service)
// =========================================================================

/**
 * Create or start a new AI practice interview session via Java Core Gateway
 * POST /api/v1/interviews/session
 */
export async function createInterviewSessionApi(
  request: CreateInterviewSessionRequest
): Promise<InterviewSessionResponse> {
  const idempotencyKey = request.idempotencyKey || `req-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  return apiClient<InterviewSessionResponse>("/api/v1/interviews/session", {
    method: "POST",
    headers: {
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify({
      ...request,
      idempotencyKey,
    }),
  });
}

/**
 * Get an interview session by ID
 * GET /api/v1/interviews/{sessionId}
 */
export async function getInterviewSessionApi(
  sessionId: string
): Promise<InterviewSessionResponse> {
  return apiClient<InterviewSessionResponse>(`/api/v1/interviews/${sessionId}`, {
    method: "GET",
  });
}

/**
 * Get candidate's past interview sessions (paginated)
 * GET /api/v1/interviews/me
 */
export async function getMyInterviewSessionsApi(
  page = 0,
  size = 10
): Promise<{
  content: InterviewSessionResponse[];
  totalElements: number;
  totalPages: number;
  number: number;
}> {
  return apiClient<{
    content: InterviewSessionResponse[];
    totalElements: number;
    totalPages: number;
    number: number;
  }>(`/api/v1/interviews/me?page=${page}&size=${size}`, {
    method: "GET",
  });
}

/**
 * Get final post-interview evaluation report
 * GET /api/v1/interviews/{sessionId}/report
 */
export async function getInterviewReportApi(
  sessionId: string
): Promise<InterviewReportResponse> {
  return apiClient<InterviewReportResponse>(`/api/v1/interviews/${sessionId}/report`, {
    method: "GET",
  });
}
