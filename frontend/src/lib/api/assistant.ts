import { apiClient } from "@/lib/api-client";

export interface AssistantHistoryItem {
  role: "user" | "assistant";
  content: string;
}

export interface AssistantChatRequest {
  message: string;
  role: "candidate" | "recruiter" | "guest";
  language: "vi" | "en";
  history?: AssistantHistoryItem[];
  context?: Record<string, unknown>;
}

export interface AssistantChatResponse {
  reply: string;
  model: string;
}

export interface GenerateJdRequest {
  title: string;
  level?: string;
  companyName?: string;
  skills: string[];
  location?: string;
  language: "vi" | "en";
}

export interface GenerateJdResponse {
  description: string;
  requirements: string[];
  benefits: string[];
  suggestedSkills: string[];
}

export interface OptimizeCvSummaryRequest {
  currentSummary: string;
  targetTitle?: string;
  skills: string[];
  experiences: Array<Record<string, unknown>>;
  language: "vi" | "en";
}

export interface OptimizeCvSummaryResponse {
  optimizedSummary: string;
}

/**
 * Role-aware AI Assistant Chat (public endpoint on Backend -> Gemini on AI Service)
 */
export async function assistantChatApi(
  payload: AssistantChatRequest
): Promise<AssistantChatResponse> {
  return apiClient<AssistantChatResponse>("/api/v1/ai-assistant/chat", {
    method: "POST",
    requiresAuth: false,
    body: JSON.stringify(payload),
  });
}

/**
 * Recruiter/Admin: Generate structured Job Description via Gemini AI
 */
export async function generateJdApi(
  payload: GenerateJdRequest
): Promise<GenerateJdResponse> {
  return apiClient<GenerateJdResponse>("/api/v1/ai-assistant/generate-jd", {
    method: "POST",
    requiresAuth: true,
    body: JSON.stringify(payload),
  });
}

/**
 * Candidate/Admin: Optimize CV professional summary via Gemini AI
 */
export async function optimizeCvSummaryApi(
  payload: OptimizeCvSummaryRequest
): Promise<OptimizeCvSummaryResponse> {
  return apiClient<OptimizeCvSummaryResponse>("/api/v1/ai-assistant/optimize-cv-summary", {
    method: "POST",
    requiresAuth: true,
    body: JSON.stringify(payload),
  });
}
