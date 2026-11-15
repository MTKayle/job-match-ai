/**
 * AI Mock / Practice Interview Types
 */

export type InterviewSessionStatus =
  | "PENDING"
  | "ACTIVE"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

export type InterviewMode = "VOICE" | "TEXT";
export type InterviewLanguage = "vi" | "en" | "flexible";

export interface CreateInterviewSessionRequest {
  jobId: string;
  cvId?: string | null;
  withoutCv?: boolean;
  idempotencyKey?: string;
  mode?: InterviewMode;
  language?: InterviewLanguage;
  maxQuestions?: number;
}

export interface InterviewSessionResponse {
  id: string;
  candidateId: string;
  jobId: string;
  applicationId?: string | null;
  cvId?: string | null;
  interviewType: "PRACTICE" | "OFFICIAL";
  idempotencyKey?: string;
  status: InterviewSessionStatus;
  mode: InterviewMode;
  language: string;
  maxQuestions: number;
  sessionToken: string;
  tokenExpiresAt: string;
  startedAt?: string | null;
  completedAt?: string | null;
  overallScore?: number | null;
  createdAt: string;
  updatedAt: string;
}

export type InterviewVerdict =
  | "STRONG_HIRE"
  | "HIRE"
  | "LEAN_HIRE"
  | "LEAN_NO_HIRE"
  | "NO_HIRE";

export interface RubricEvaluationReport {
  overall_score: number; // 0.0 - 1.0 (or 0 - 100)
  verdict: InterviewVerdict;
  technical_competence: number;
  problem_solving: number;
  practical_evidence: number;
  communication: number;
  skill_match: number;
  summary: string;
  strengths: string[];
  areas_for_improvement: string[];
  criteria_feedback?: Record<string, string>;
}

export interface InterviewReportResponse {
  sessionId: string;
  candidateId: string;
  jobId: string;
  jobTitle?: string;
  status: InterviewSessionStatus;
  overallScore: number | null;
  finalReport: RubricEvaluationReport | string | null;
  completedAt?: string | null;
  createdAt: string;
}

// WebSocket Protocols
export type WsClientMessageType =
  | "TEXT"
  | "AUDIO_STREAM_END"
  | "COMPLETE"
  | "DISCONNECT"
  | "PING"
  | "PONG";

export type WsServerMessageType =
  | "AI_TRANSCRIPT"
  | "CANDIDATE_TRANSCRIPT"
  | "INTERRUPT"
  | "SESSION_COMPLETED"
  | "PING"
  | "PONG"
  | "ERROR";

export interface WsServerMessage {
  type: WsServerMessageType;
  text?: string;
  isInterim?: boolean;
  code?: number;
  detail?: string;
  overallScore?: number;
  verdict?: InterviewVerdict;
  report?: RubricEvaluationReport;
}

export interface ChatTranscriptMessage {
  id: string;
  speaker: "AI" | "CANDIDATE" | "SYSTEM";
  text: string;
  timestamp: Date;
  isStreaming?: boolean;
}
