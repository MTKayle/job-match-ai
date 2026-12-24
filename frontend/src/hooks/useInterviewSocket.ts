"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import type {
  ChatTranscriptMessage,
  RubricEvaluationReport,
  WsServerMessage,
  InterviewVerdict,
} from "@/types";

export type SocketConnectionStatus =
  | "IDLE"
  | "CONNECTING"
  | "CONNECTED"
  | "DISCONNECTED"
  | "SUPERSEDED"
  | "COMPLETED"
  | "ERROR";

export interface InterviewSocketOptions {
  sessionId: string;
  token: string;
  enabled?: boolean;
  onAiAudioChunk?: (chunk: ArrayBuffer, responseId?: string) => void;
  onInterrupt?: () => void;
  onSessionFinalizing?: () => void;
  onSessionSuperseded?: () => void;
  onSessionCompleted?: (report?: RubricEvaluationReport, score?: number, verdict?: InterviewVerdict) => void;
  onError?: (errorMsg: string) => void;
  // Protocol v2 optional callbacks
  onSessionReady?: (provider: string, state: string, turn: number) => void;
  onAiThinking?: () => void;
  onStateUpdated?: (state: string, objective?: string) => void;
  onCandidateTranscriptPartial?: (text: string) => void;
  onCandidateTranscriptFinal?: (text: string) => void;
  onAiTranscriptSegment?: (text: string, segmentId?: string, responseId?: string) => void;
  onAiResponseCompleted?: (responseId?: string) => void;
  onAiResponseInterrupted?: (responseId?: string, spokenText?: string) => void;
}

export interface InterviewSocketState {
  status: SocketConnectionStatus;
  messages: ChatTranscriptMessage[];
  currentAiStream: string;
  currentCandidateStream: string;
  isThinking: boolean;
  currentState: string;
  currentObjective: string;
  lastError: string | null;
  overallScore: number | null;
  verdict: InterviewVerdict | null;
  finalReport: RubricEvaluationReport | null;
  sendAudioChunk: (chunk: ArrayBuffer) => void;
  sendText: (text: string) => void;
  sendAudioStreamEnd: () => void;
  sendSpeechStarted: () => void;
  sendSpeechEnded: () => void;
  sendInterrupt: (reason?: string) => void;
  sendComplete: () => void;
  reconnect: () => void;
  disconnect: () => void;
}

function appendTranscriptSegment(prev: string, seg: string): string {
  const cleanSeg = seg.replace(/\s+/g, " ").trim();
  if (!cleanSeg) return prev;
  if (!prev) return cleanSeg;
  const cleanPrev = prev.trimEnd();
  if (/^[,.;:!?)\]]/.test(cleanSeg)) {
    return `${cleanPrev}${cleanSeg}`;
  }
  return `${cleanPrev} ${cleanSeg}`.replace(/\s{2,}/g, " ");
}

export function getWsBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_INTERVIEW_WS_URL;
  if (configured !== undefined && configured !== "") {
    return configured.replace(/\/$/, "");
  }
  if (typeof window !== "undefined") {
    const port = window.location.port;
    // Same-origin WebSocket via Nginx gateway when served on ports 80/443 or explicitly configured empty
    if (configured === "" || port === "" || port === "80" || port === "443") {
      const wsProto = window.location.protocol === "https:" ? "wss:" : "ws:";
      return `${wsProto}//${window.location.host}`;
    }
    // Direct local Next.js dev fallback (port 3000 -> interview-service port 8202)
    const hostname = window.location.hostname === "localhost" ? "127.0.0.1" : window.location.hostname;
    return `ws://${hostname}:8202`;
  }
  return "ws://127.0.0.1:8202";
}

export function useInterviewSocket({
  sessionId,
  token,
  enabled = true,
  onAiAudioChunk,
  onInterrupt,
  onSessionFinalizing,
  onSessionSuperseded,
  onSessionCompleted,
  onError,
  onSessionReady,
  onAiThinking,
  onStateUpdated,
  onCandidateTranscriptPartial,
  onCandidateTranscriptFinal,
  onAiTranscriptSegment,
  onAiResponseCompleted,
  onAiResponseInterrupted,
}: InterviewSocketOptions): InterviewSocketState {
  const [status, setStatus] = useState<SocketConnectionStatus>("IDLE");
  const [messages, setMessages] = useState<ChatTranscriptMessage[]>([]);
  const [currentAiStream, setCurrentAiStream] = useState("");
  const [currentCandidateStream, setCurrentCandidateStream] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [currentState, setCurrentState] = useState("INTRODUCTION");
  const [currentObjective, setCurrentObjective] = useState("");
  const [lastError, setLastError] = useState<string | null>(null);
  const [overallScore, setOverallScore] = useState<number | null>(null);
  const [verdict, setVerdict] = useState<InterviewVerdict | null>(null);
  const [finalReport, setFinalReport] = useState<RubricEvaluationReport | null>(null);

  const socketRef = useRef<WebSocket | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isManuallyClosedRef = useRef(false);
  const isCompletedRef = useRef(false);
  const supersededSessionRef = useRef<string | null>(null);
  const refreshHistoryRef = useRef(false);
  const fatalErrorRef = useRef<string | null>(null);
  const hasReceivedReadyRef = useRef(false);
  const connectRef = useRef<() => void>(() => { });
  const activeResponseIdRef = useRef<string | null>(null);

  // Callbacks refs updated in useEffect to satisfy React 19 rules-of-hooks
  const onAiAudioChunkRef = useRef(onAiAudioChunk);
  const onInterruptRef = useRef(onInterrupt);
  const onSessionFinalizingRef = useRef(onSessionFinalizing);
  const onSessionSupersededRef = useRef(onSessionSuperseded);
  const onSessionCompletedRef = useRef(onSessionCompleted);
  const onErrorRef = useRef(onError);
  const onSessionReadyRef = useRef(onSessionReady);
  const onAiThinkingRef = useRef(onAiThinking);
  const onStateUpdatedRef = useRef(onStateUpdated);
  const onCandidateTranscriptPartialRef = useRef(onCandidateTranscriptPartial);
  const onCandidateTranscriptFinalRef = useRef(onCandidateTranscriptFinal);
  const onAiTranscriptSegmentRef = useRef(onAiTranscriptSegment);
  const onAiResponseCompletedRef = useRef(onAiResponseCompleted);
  const onAiResponseInterruptedRef = useRef(onAiResponseInterrupted);

  useEffect(() => {
    onAiAudioChunkRef.current = onAiAudioChunk;
    onInterruptRef.current = onInterrupt;
    onSessionFinalizingRef.current = onSessionFinalizing;
    onSessionSupersededRef.current = onSessionSuperseded;
    onSessionCompletedRef.current = onSessionCompleted;
    onErrorRef.current = onError;
    onSessionReadyRef.current = onSessionReady;
    onAiThinkingRef.current = onAiThinking;
    onStateUpdatedRef.current = onStateUpdated;
    onCandidateTranscriptPartialRef.current = onCandidateTranscriptPartial;
    onCandidateTranscriptFinalRef.current = onCandidateTranscriptFinal;
    onAiTranscriptSegmentRef.current = onAiTranscriptSegment;
    onAiResponseCompletedRef.current = onAiResponseCompleted;
    onAiResponseInterruptedRef.current = onAiResponseInterrupted;
  }, [
    onAiAudioChunk,
    onInterrupt,
    onSessionFinalizing,
    onSessionSuperseded,
    onSessionCompleted,
    onError,
    onSessionReady,
    onAiThinking,
    onStateUpdated,
    onCandidateTranscriptPartial,
    onCandidateTranscriptFinal,
    onAiTranscriptSegment,
    onAiResponseCompleted,
    onAiResponseInterrupted,
  ]);

  const markSuperseded = useCallback(() => {
    if (supersededSessionRef.current === sessionId) return;
    supersededSessionRef.current = sessionId;
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    const ws = socketRef.current;
    socketRef.current = null;
    if (ws) {
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      try { ws.close(); } catch { }
    }
    activeResponseIdRef.current = null;
    setIsThinking(false);
    setCurrentAiStream("");
    setCurrentCandidateStream("");
    setMessages((prev) => prev.map((m) => ({ ...m, isStreaming: false })));
    setStatus("SUPERSEDED");
    setLastError("Phiên phỏng vấn đang hoạt động ở một tab hoặc thiết bị khác. Mic và âm thanh tại tab này đã dừng.");
    onSessionSupersededRef.current?.();
  }, [sessionId]);

  const connect = useCallback(() => {
    if (!sessionId || !token || !enabled || supersededSessionRef.current === sessionId) return;
    if (
      socketRef.current &&
      (socketRef.current.readyState === WebSocket.OPEN ||
        socketRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    setStatus("CONNECTING");
    setLastError(null);
    isManuallyClosedRef.current = false;
    fatalErrorRef.current = null;
    hasReceivedReadyRef.current = false;

    // Detach and clean up any existing socket before opening a new one
    if (socketRef.current) {
      try {
        const oldWs = socketRef.current;
        oldWs.onopen = null;
        oldWs.onmessage = null;
        oldWs.onerror = null;
        oldWs.onclose = null;
        oldWs.close();
      } catch { }
      socketRef.current = null;
    }

    try {
      const baseUrl = getWsBaseUrl();
      const wsUrl = `${baseUrl}/ws/interview/${sessionId}?token=${encodeURIComponent(token)}`;
      console.debug(`[useInterviewSocket] Connecting to: ${wsUrl}`);
      const ws = new WebSocket(wsUrl);
      ws.binaryType = "arraybuffer";
      socketRef.current = ws;

      ws.onopen = () => {
        if (socketRef.current !== ws) return;
        console.log(`[useInterviewSocket] Connected successfully to: ${wsUrl}`);
        setStatus("CONNECTED");
      };

      ws.onmessage = (event) => {
        if (socketRef.current !== ws) return;
        // 1. Binary frames = 24kHz PCM audio from Gemini Live or Edge TTS
        if (event.data instanceof ArrayBuffer) {
          setIsThinking(false);
          if (onAiAudioChunkRef.current) {
            onAiAudioChunkRef.current(event.data, activeResponseIdRef.current || undefined);
          }
          return;
        }

        // 2. Text frames = JSON control & transcript events
        try {
          const data: WsServerMessage = JSON.parse(event.data);

          switch (data.type) {
            // Protocol v2: Session handshake ready
            case "SESSION_READY": {
              hasReceivedReadyRef.current = true;
              reconnectAttemptsRef.current = 0;
              fatalErrorRef.current = null;
              setLastError(null);
              activeResponseIdRef.current = null;
              const raw = data as unknown as Record<string, unknown>;
              const readyState =
                (typeof data.state === "string" ? data.state : "") ||
                (typeof data.stage === "string" ? data.stage : "") ||
                (typeof raw.current_state === "string" ? raw.current_state : "") ||
                (typeof raw.currentState === "string" ? raw.currentState : "");
              if (readyState) {
                console.log(`[useInterviewSocket] SESSION_READY -> initial state: ${readyState}`);
                setCurrentState(readyState);
              }
              const readyObjective =
                (typeof data.objective === "string" ? data.objective : "") ||
                (typeof raw.current_objective === "string" ? raw.current_objective : "") ||
                (typeof raw.currentObjective === "string" ? raw.currentObjective : "");
              if (readyObjective) {
                setCurrentObjective(readyObjective);
              }
              if (Array.isArray(raw.transcripts)) {
                const hydrated: ChatTranscriptMessage[] = [];
                for (let i = 0; i < raw.transcripts.length; i++) {
                  const item = raw.transcripts[i] as Record<string, unknown>;
                  const content = typeof item?.content === "string" ? item.content.trim() : "";
                  if (!content) continue;
                  const rawSpeaker =
                    typeof item?.speaker === "string" ? item.speaker.toUpperCase() : "AI";
                  const speaker: ChatTranscriptMessage["speaker"] =
                    rawSpeaker === "CANDIDATE"
                      ? "CANDIDATE"
                      : rawSpeaker === "SYSTEM"
                        ? "SYSTEM"
                        : "AI";
                  hydrated.push({
                    id: typeof item?.id === "string" && item.id ? item.id : `msg-hist-${i}`,
                    speaker,
                    text: content,
                    timestamp:
                      typeof item?.created_at === "string" ? new Date(item.created_at) : new Date(),
                    isStreaming: false,
                  });
                }
                if (refreshHistoryRef.current) {
                  // This tab missed everything said while another tab owned the session.
                  setMessages(hydrated);
                  refreshHistoryRef.current = false;
                } else if (hydrated.length > 0) {
                  setMessages((prev) => (prev.length === 0 ? hydrated : prev));
                }
              }
              if (onSessionReadyRef.current) {
                onSessionReadyRef.current(
                  data.provider || "LIVE_S2S",
                  readyState || "INTRODUCTION",
                  data.turn || 1
                );
              }
              break;
            }

            // Protocol v2: AI reasoning / generation phase
            case "AI_THINKING":
              setIsThinking(true);
              if (data.responseId) {
                activeResponseIdRef.current = data.responseId;
              }
              if (onAiThinkingRef.current) {
                onAiThinkingRef.current();
              }
              break;

            // Protocol v2: Synthesized / streamed AI transcript segment
            case "AI_TRANSCRIPT_SEGMENT":
              setIsThinking(false);
              if (data.responseId) {
                activeResponseIdRef.current = data.responseId;
              }
              if (data.text) {
                const segText = data.text;
                setCurrentAiStream((prev) => appendTranscriptSegment(prev, segText));
                setMessages((prev) => {
                  const last = prev[prev.length - 1];
                  if (last && last.speaker === "AI" && last.isStreaming) {
                    return [
                      ...prev.slice(0, -1),
                      {
                        ...last,
                        text: appendTranscriptSegment(last.text, segText),
                      },
                    ];
                  }
                  return [
                    ...prev,
                    {
                      id: `msg-ai-${data.responseId || Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      speaker: "AI",
                      text: appendTranscriptSegment("", segText),
                      timestamp: new Date(),
                      isStreaming: true,
                    },
                  ];
                });
                if (onAiTranscriptSegmentRef.current) {
                  onAiTranscriptSegmentRef.current(segText, data.segmentId, data.responseId);
                }
              }
              break;

            // Protocol v2: Full AI response completion
            case "AI_RESPONSE_COMPLETED": {
              activeResponseIdRef.current = null;
              setIsThinking(false);
              setCurrentAiStream("");
              const raw = data as unknown as Record<string, unknown>;
              const stageInResponse =
                (typeof data.stage === "string" ? data.stage : "") ||
                (typeof data.state === "string" ? data.state : "") ||
                (typeof raw.current_state === "string" ? raw.current_state : "") ||
                (typeof raw.currentState === "string" ? raw.currentState : "");
              if (stageInResponse) {
                setCurrentState(stageInResponse);
              }
              setMessages((prev) => {
                const finalAiText =
                  typeof data.text === "string"
                    ? data.text.replace(/\s+([,.;:!?])/g, "$1").replace(/\s{2,}/g, " ").trim()
                    : "";
                const lastIdx = prev.length - 1;
                if (finalAiText && lastIdx >= 0 && prev[lastIdx].speaker === "AI") {
                  const updated = [...prev];
                  updated[lastIdx] = {
                    ...updated[lastIdx],
                    text: finalAiText,
                    isStreaming: false,
                  };
                  return updated;
                }
                return prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m));
              });
              if (onAiResponseCompletedRef.current) {
                onAiResponseCompletedRef.current(data.responseId);
              }
              break;
            }

            // Protocol v2: AI response interrupted (barge-in)
            case "AI_RESPONSE_INTERRUPTED":
              activeResponseIdRef.current = null;
              setIsThinking(false);
              setCurrentAiStream("");
              setMessages((prev) => {
                if (data.spokenText !== undefined) {
                  const lastIdx = prev.length - 1;
                  if (lastIdx >= 0 && prev[lastIdx].speaker === "AI") {
                    const updated = [...prev];
                    updated[lastIdx] = {
                      ...updated[lastIdx],
                      text: data.spokenText,
                      isStreaming: false,
                    };
                    return updated;
                  }
                }
                return prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m));
              });
              if (onInterruptRef.current) {
                onInterruptRef.current();
              }
              if (onAiResponseInterruptedRef.current) {
                onAiResponseInterruptedRef.current(data.responseId, data.spokenText);
              }
              break;

            // Protocol v2: Canonical interview state machine transition
            case "STATE_UPDATED": {
              const raw = data as unknown as Record<string, unknown>;
              const nextState =
                (typeof data.state === "string" ? data.state : "") ||
                (typeof data.stage === "string" ? data.stage : "") ||
                (typeof raw.current_state === "string" ? raw.current_state : "") ||
                (typeof raw.currentState === "string" ? raw.currentState : "") ||
                (typeof raw.next_state === "string" ? raw.next_state : "") ||
                (typeof raw.proposed_next_stage === "string" ? raw.proposed_next_stage : "");
              if (nextState) {
                console.log(`[useInterviewSocket] STATE_UPDATED -> transition to: ${nextState}`);
                setCurrentState(nextState);
              }
              const nextObjective =
                data.objective ??
                (typeof raw.current_objective === "string" ? raw.current_objective : undefined) ??
                (typeof raw.currentObjective === "string" ? raw.currentObjective : undefined);
              if (nextObjective !== undefined) {
                setCurrentObjective(nextObjective);
              }
              if (onStateUpdatedRef.current) {
                onStateUpdatedRef.current(nextState || "", nextObjective);
              }
              break;
            }

            // Audit & Verification: Gemini Live Context Updated by Backend
            case "GEMINI_CONTEXT_UPDATED": {
              const raw = data as unknown as Record<string, unknown>;
              const ctxStage =
                (typeof data.stage === "string" ? data.stage : "") ||
                (typeof data.state === "string" ? data.state : "") ||
                (typeof raw.current_state === "string" ? raw.current_state : "") ||
                (typeof raw.currentState === "string" ? raw.currentState : "");
              if (ctxStage) {
                console.log(`[useInterviewSocket] GEMINI_CONTEXT_UPDATED -> sync stage: ${ctxStage}`);
                setCurrentState(ctxStage);
              }
              console.log(
                `%c[GEMINI_CONTEXT_UPDATED]%c Stage: ${data.stage || ctxStage} | Turn: ${data.turn} | Prompt Length: ${data.promptLength} chars`,
                "background: #7c3aed; color: #ffffff; padding: 2px 6px; border-radius: 4px; font-weight: bold;",
                "color: #7c3aed; font-weight: bold; margin-left: 6px;",
                data
              );
              break;
            }

            // Protocol v2: Candidate streaming partial transcript (STT hypothesis)
            case "CANDIDATE_TRANSCRIPT_PARTIAL":
              if (data.text) {
                setCurrentCandidateStream(data.text);
                if (onCandidateTranscriptPartialRef.current) {
                  onCandidateTranscriptPartialRef.current(data.text);
                }
              }
              break;

            // Protocol v2: Candidate final turn transcript
            case "CANDIDATE_TRANSCRIPT_FINAL":
              if (data.text) {
                setCurrentCandidateStream("");
                const finalText = data.text.trim();
                setMessages((prev) => {
                  const last = prev[prev.length - 1];
                  if (last && last.speaker === "CANDIDATE") {
                    return [
                      ...prev.slice(0, -1),
                      {
                        ...last,
                        text: finalText,
                        isStreaming: false,
                      },
                    ];
                  }
                  return [
                    ...prev,
                    {
                      id: `msg-cand-${data.turnId || Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      speaker: "CANDIDATE",
                      text: finalText,
                      timestamp: new Date(),
                      isStreaming: false,
                    },
                  ];
                });
                if (onCandidateTranscriptFinalRef.current) {
                  onCandidateTranscriptFinalRef.current(finalText);
                }
              }
              break;

            // Compatibility: Live S2S AI transcript
            case "AI_TRANSCRIPT":
              setIsThinking(false);
              if (data.text) {
                const aiText = data.text.trim();
                if (!aiText) break;
                setCurrentAiStream((prev) => {
                  if (prev && (prev.endsWith(aiText) || prev.includes(aiText))) return prev;
                  return prev ? `${prev} ${aiText}` : aiText;
                });
                setMessages((prev) => {
                  const last = prev[prev.length - 1];
                  if (last && last.speaker === "AI" && last.isStreaming) {
                    if (last.text && (last.text.endsWith(aiText) || last.text.includes(aiText))) {
                      return prev;
                    }
                    return [
                      ...prev.slice(0, -1),
                      { ...last, text: last.text ? `${last.text} ${aiText}`.trim() : aiText },
                    ];
                  }
                  return [
                    ...prev,
                    {
                      id: `msg-ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      speaker: "AI",
                      text: aiText,
                      timestamp: new Date(),
                      isStreaming: true,
                    },
                  ];
                });
              }
              break;

            // Compatibility: Live S2S candidate transcript (TS2345 FIXED)
            case "CANDIDATE_TRANSCRIPT": {
              const candText = (data.text || "").trim();
              if (candText) {
                if (data.isInterim) {
                  setCurrentCandidateStream(candText);
                } else {
                  setCurrentCandidateStream("");
                  setMessages((prev) => {
                    const last = prev[prev.length - 1];
                    if (last && last.speaker === "CANDIDATE") {
                      if (last.text === candText) {
                        return prev;
                      }
                      return [
                        ...prev.slice(0, -1),
                        {
                          ...last,
                          text: candText,
                          isStreaming: false,
                        },
                      ];
                    }
                    return [
                      ...prev,
                      {
                        id: `msg-cand-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        speaker: "CANDIDATE",
                        text: candText,
                        timestamp: new Date(),
                        isStreaming: false,
                      },
                    ];
                  });
                }
              }
              break;
            }

            // Compatibility: Live S2S interrupt
            case "INTERRUPT":
              setIsThinking(false);
              setMessages((prev) =>
                prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m))
              );
              setCurrentAiStream("");
              if (onInterruptRef.current) {
                onInterruptRef.current();
              }
              break;

            case "SESSION_FINALIZING":
              setIsThinking(false);
              setCurrentState("COMPLETED");
              if (onSessionFinalizingRef.current) {
                onSessionFinalizingRef.current();
              }
              break;

            case "SESSION_COMPLETED":
              isCompletedRef.current = true;
              setIsThinking(false);
              setStatus("COMPLETED");
              setOverallScore(data.overallScore ?? null);
              setVerdict(data.verdict ?? null);
              setFinalReport(data.report ?? null);
              setMessages((prev) =>
                prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m))
              );
              if (onSessionCompletedRef.current) {
                onSessionCompletedRef.current(data.report, data.overallScore, data.verdict);
              }
              break;

            case "PING":
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: "PONG" }));
              }
              break;

            case "ERROR": {
              if (data.code === 4000 || data.code === 4009 || data.code === 4409) {
                markSuperseded();
                return;
              }
              setIsThinking(false);
              const err = data.detail || `Lỗi máy chủ phỏng vấn (mã ${data.code})`;
              const isFatal =
                !hasReceivedReadyRef.current ||
                data.code === 401 ||
                data.code === 403 ||
                data.code === 404 ||
                data.code === 500;
              if (isFatal) {
                fatalErrorRef.current = err;
                setStatus("ERROR");
              }
              setLastError(err);
              if (onErrorRef.current) onErrorRef.current(err);
              break;
            }

            default:
              break;
          }
        } catch (jsonErr) {
          console.warn("Failed to parse websocket message:", event.data, jsonErr);
        }
      };

      ws.onerror = (err) => {
        if (socketRef.current !== ws || isManuallyClosedRef.current || isCompletedRef.current) return;
        console.warn("[useInterviewSocket] WebSocket error event:", err);
        setLastError((prev) => prev || "Lỗi kết nối máy chủ phỏng vấn.");
        setStatus("ERROR");
        if (onErrorRef.current) onErrorRef.current("Lỗi kết nối máy chủ.");
      };

      ws.onclose = (event) => {
        if (socketRef.current !== ws) return;
        console.warn(`[useInterviewSocket] WebSocket closed: code=${event.code}, reason='${event.reason}', clean=${event.wasClean}`);
        setIsThinking(false);
        if (isCompletedRef.current) {
          setStatus("COMPLETED");
          return;
        }
        // Replacement is terminal until the user explicitly takes this session back.
        // Accept legacy 4000 during rolling backend deployments as well.
        if (event.code === 4000 || event.code === 4409) {
          markSuperseded();
          return;
        }
        if (isManuallyClosedRef.current) {
          setStatus("DISCONNECTED");
          return;
        }

        // Fatal server/config error already delivered via ERROR message -> stop looping reconnects
        if (fatalErrorRef.current) {
          setStatus("ERROR");
          setLastError(fatalErrorRef.current);
          return;
        }

        // Fatal auth, forbidden, or server init error -> do not loop reconnect
        if (event.code === 4401 || event.code === 4403 || event.code === 4500) {
          setStatus("ERROR");
          setLastError(
            (prev) =>
              prev ||
              (event.code === 4401
                ? "Token không hợp lệ hoặc đã hết hạn."
                : event.code === 4403
                  ? "Phiên phỏng vấn đã đóng hoặc bị từ chối."
                  : "Máy chủ phỏng vấn gặp sự cố khởi tạo. Vui lòng thử lại sau.")
          );
          return;
        }

        // Handle auto-reconnect if not closed cleanly
        if (reconnectAttemptsRef.current < 5) {
          const delay = Math.min(1000 * Math.pow(2, reconnectAttemptsRef.current), 10000);
          reconnectAttemptsRef.current += 1;
          setStatus("CONNECTING");
          reconnectTimerRef.current = setTimeout(() => {
            connectRef.current();
          }, delay);
        } else {
          setStatus("ERROR");
          setLastError(
            (prev) => prev || `Mất kết nối với máy chủ phỏng vấn sau nhiều lần thử (mã: ${event.code}).`
          );
        }
      };
    } catch (err) {
      console.warn("Failed to establish WebSocket:", err);
      setStatus("ERROR");
      setLastError("Không thể khởi tạo WebSocket.");
    }
  }, [sessionId, token, enabled, markSuperseded]);

  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  useEffect(() => {
    let timer: NodeJS.Timeout | null = null;
    if (enabled && sessionId && token) {
      timer = setTimeout(() => {
        connect();
      }, 0);
    }

    return () => {
      if (timer) clearTimeout(timer);
      isManuallyClosedRef.current = true;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (socketRef.current) {
        const ws = socketRef.current;
        socketRef.current = null;
        try {
          ws.onopen = null;
          ws.onmessage = null;
          ws.onerror = null;
          ws.onclose = null;
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "DISCONNECT" }));
          }
          ws.close();
        } catch { }
      }
    };
  }, [enabled, sessionId, token, connect]);

  const sendAudioChunk = useCallback((chunk: ArrayBuffer) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(chunk);
    }
  }, []);

  const sendText = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      setIsThinking(true);
      socketRef.current.send(JSON.stringify({ type: "TEXT", text: trimmed }));

      setMessages((prev) => [
        ...prev.map((m) => ({ ...m, isStreaming: false })),
        {
          id: `msg-cand-${Date.now()}`,
          speaker: "CANDIDATE",
          text: trimmed,
          timestamp: new Date(),
          isStreaming: false,
        },
      ]);
    }
  }, []);

  const sendAudioStreamEnd = useCallback(() => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: "AUDIO_STREAM_END" }));
      setMessages((prev) =>
        prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m))
      );
      setCurrentCandidateStream("");
    }
  }, []);

  const sendSpeechStarted = useCallback(() => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: "SPEECH_STARTED" }));
    }
  }, []);

  const sendSpeechEnded = useCallback(() => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: "SPEECH_ENDED" }));
    }
  }, []);

  const sendInterrupt = useCallback((reason: string = "CANDIDATE_SPEECH_STARTED") => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(
        JSON.stringify({
          type: "INTERRUPT",
          reason,
        })
      );
    }
    // Instant client-side barge-in level 1 flush
    setMessages((prev) =>
      prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m))
    );
    setCurrentAiStream("");
    setIsThinking(false);
    if (onInterruptRef.current) {
      onInterruptRef.current();
    }
  }, []);

  const sendComplete = useCallback(() => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: "COMPLETE" }));
    }
  }, []);

  const reconnect = useCallback(() => {
    if (supersededSessionRef.current !== null) refreshHistoryRef.current = true;
    supersededSessionRef.current = null;
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    fatalErrorRef.current = null;
    isCompletedRef.current = false;
    isManuallyClosedRef.current = false;
    reconnectAttemptsRef.current = 0;
    if (socketRef.current) {
      const ws = socketRef.current;
      socketRef.current = null;
      try {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        ws.close();
      } catch { }
    }
    connectRef.current();
  }, []);

  const disconnect = useCallback(() => {
    isManuallyClosedRef.current = true;
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (socketRef.current) {
      const ws = socketRef.current;
      socketRef.current = null;
      try {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "DISCONNECT" }));
        }
        ws.close();
      } catch { }
    }
    setStatus("DISCONNECTED");
  }, []);

  return {
    status,
    messages,
    currentAiStream,
    currentCandidateStream,
    isThinking,
    currentState,
    currentObjective,
    lastError,
    overallScore,
    verdict,
    finalReport,
    sendAudioChunk,
    sendText,
    sendAudioStreamEnd,
    sendSpeechStarted,
    sendSpeechEnded,
    sendInterrupt,
    sendComplete,
    reconnect,
    disconnect,
  };
}
