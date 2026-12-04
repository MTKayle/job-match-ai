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
export type InterviewLanguage = "vi" | "en";

export interface CreateInterviewSessionRequest {
  jobId: string;
  cvId?: string | null;
  withoutCv?: boolean;
  idempotencyKey?: string;
  mode?: InterviewMode;
  language?: InterviewLanguage;
  maxQuestions?: number | null;
  voiceProvider?: string;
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
  maxQuestions?: number | null;
  sessionToken: string;
  tokenExpiresAt: string;
  startedAt?: string | null;
  completedAt?: string | null;
  overallScore?: number | null;
  createdAt: string;
  updatedAt: string;
  voice_provider?: string;
  voiceProvider?: string;
  provider_config?: Record<string, unknown>;
}

export type InterviewVerdict =
  | "STRONG_HIRE"
  | "HIRE"
  | "LEAN_HIRE"
  | "LEAN_NO_HIRE"
  | "NO_HIRE";

export interface EvidenceReportItem {
  skill_name: string;
  claim: string;
  evidence_quote: string;
  turn_index?: number | null;
  score?: number;
}

export interface TranscriptReportItem {
  id?: string;
  speaker: "AI" | "CANDIDATE" | string;
  content: string;
  stage?: string;
  created_at?: string;
  start_time_ms?: number | null;
  end_time_ms?: number | null;
}

export interface QaHistoryReportItem {
  turn_index: number;
  stage: string;
  question: string;
  answer: string;
}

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
  evidences?: EvidenceReportItem[];
  evidence_count?: number;
  total_turns?: number;
  rubric_scores?: Record<string, { score: number; weight: number; feedback: string }>;
  skill_gap_analysis?: {
    met_skills: string[];
    missing_skills: string[];
  };
  transcripts?: TranscriptReportItem[];
  qa_history?: QaHistoryReportItem[];
  competency_assessments?: any[];
  completed_at?: string;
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
  | "PONG"
  | "SPEECH_STARTED"
  | "SPEECH_ENDED"
  | "INTERRUPT";

export type WsServerMessageType =
  | "AI_TRANSCRIPT"
  | "CANDIDATE_TRANSCRIPT"
  | "INTERRUPT"
  | "SESSION_COMPLETED"
  | "SESSION_FINALIZING"
  | "PING"
  | "PONG"
  | "ERROR"
  | "SESSION_READY"
  | "CANDIDATE_TRANSCRIPT_PARTIAL"
  | "CANDIDATE_TRANSCRIPT_FINAL"
  | "AI_THINKING"
  | "AI_TRANSCRIPT_SEGMENT"
  | "AI_RESPONSE_COMPLETED"
  | "AI_RESPONSE_INTERRUPTED"
  | "STATE_UPDATED"
  | "GEMINI_CONTEXT_UPDATED";

export type WsClientMessage =
  | { type: "SPEECH_STARTED" }
  | { type: "SPEECH_ENDED" }
  | { type: "INTERRUPT"; reason?: string }
  | { type: "TEXT"; text: string }
  | { type: "AUDIO_STREAM_END" }
  | { type: "COMPLETE" }
  | { type: "DISCONNECT" }
  | { type: "PING" }
  | { type: "PONG" };

export interface WsServerMessage {
  type: WsServerMessageType;
  text?: string;
  isInterim?: boolean;
  code?: number;
  detail?: string;
  overallScore?: number;
  verdict?: InterviewVerdict;
  report?: RubricEvaluationReport;
  // Protocol v2 extensions
  provider?: string;
  turn?: number;
  state?: string;
  turnId?: string;
  segmentId?: string;
  responseId?: string;
  spokenText?: string;
  objective?: string;
  retryable?: boolean;
  stage?: string;
  previousState?: string;
  promptLength?: number;
  preview?: string;
  timestamp?: string;
  is_final?: boolean;
  isReconnect?: boolean;
  transcripts?: TranscriptReportItem[];
}

export interface ChatTranscriptMessage {
  id: string;
  speaker: "AI" | "CANDIDATE" | "SYSTEM";
  text: string;
  timestamp: Date;
  isStreaming?: boolean;
}
