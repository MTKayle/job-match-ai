import { apiClient } from "@/lib/api-client";
import {
  CreateInterviewSessionRequest,
  InterviewSessionResponse,
  InterviewReportResponse,
  InterviewSession,
  InterviewAnswerFeedback,
} from "@/types";
import { getPublicJobApi, listJobRequirementsApi } from "./job";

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

// =========================================================================
// Backward-compatible mock helpers for UI preservation
// =========================================================================

const SESSIONS_STORAGE_KEY = "jobmatch_interview_sessions";

function loadStoredSessions(): Record<string, InterviewSession> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveStoredSession(session: InterviewSession) {
  if (typeof window === "undefined") return;
  try {
    const current = loadStoredSessions();
    current[session.id] = session;
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

export async function startInterviewSession(
  jobId: string,
  cvId: string
): Promise<InterviewSession> {
  let jobTitle = "Kỹ sư Kỹ thuật Phần mềm";
  let companyName = "TechNova Solutions";
  const skills: string[] = [];

  try {
    const jobData = await getPublicJobApi(jobId);
    if (jobData) {
      jobTitle = jobData.title;
      companyName = jobData.companyName || "TechNova Solutions";
    }
    const reqs = await listJobRequirementsApi(jobId);
    if (reqs && reqs.length > 0) {
      reqs.forEach((r) => {
        if (r.name) skills.push(r.name);
      });
    }
  } catch (err) {
    console.warn("Could not load job details, using defaults:", err);
  }

  const session: InterviewSession = {
    id: `session-${Date.now()}`,
    candidateId: "cand-current",
    jobId,
    jobTitle,
    company: companyName,
    cvId,
    status: "in-progress",
    startedAt: new Date().toISOString(),
    currentQuestionIndex: 0,
    questions: [
      {
        id: "q-1",
        questionNumber: 1,
        category: "Technical",
        difficulty: "Medium",
        questionText: `Chào bạn! Hãy giới thiệu tóm tắt kinh nghiệm làm việc và những dự án nổi bật nhất liên quan đến ${skills[0] || "công nghệ cốt lõi"}.`,
        hint: "Tập trung vào vai trò, kiến trúc và kết quả đạt được.",
        contextWhyAsked: "Đánh giá kinh nghiệm thực tế.",
      },
    ],
    answers: {},
  };

  saveStoredSession(session);
  return session;
}

export async function getInterviewSession(sessionId: string): Promise<InterviewSession | null> {
  const sessions = loadStoredSessions();
  return sessions[sessionId] || null;
}

export async function submitInterviewAnswer(
  sessionId: string,
  questionId: string,
  answerText: string
): Promise<{ session: InterviewSession; feedback: InterviewAnswerFeedback }> {
  const sessions = loadStoredSessions();
  const session = sessions[sessionId];
  if (!session) throw new Error(`Session ${sessionId} not found`);

  const feedback: InterviewAnswerFeedback = {
    score: 80,
    strengths: ["Cấu trúc rõ ràng", "Đúng trọng tâm câu hỏi"],
    weaknesses: ["Cần thêm số liệu định lượng"],
    missingKeyPoints: ["Chi tiết giải pháp kỹ thuật"],
    suggestedImprovement: "Áp dụng mô hình STAR rõ ràng hơn.",
    sampleAnswer: "Ví dụ câu trả lời mẫu tối ưu.",
  };

  session.answers = session.answers || {};
  session.answers[questionId] = {
    candidateAnswer: answerText,
    submittedAt: new Date().toISOString(),
    feedback,
  };
  saveStoredSession(session);
  return { session, feedback };
}
