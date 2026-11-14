"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import {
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
  | "COMPLETED"
  | "ERROR";

export interface InterviewSocketOptions {
  sessionId: string;
  token: string;
  enabled?: boolean;
  onAiAudioChunk?: (chunk: ArrayBuffer) => void;
  onInterrupt?: () => void;
  onSessionCompleted?: (report?: RubricEvaluationReport, score?: number, verdict?: InterviewVerdict) => void;
  onError?: (errorMsg: string) => void;
}

export interface InterviewSocketState {
  status: SocketConnectionStatus;
  messages: ChatTranscriptMessage[];
  currentAiStream: string;
  currentCandidateStream: string;
  lastError: string | null;
  overallScore: number | null;
  verdict: InterviewVerdict | null;
  finalReport: RubricEvaluationReport | null;
  sendAudioChunk: (chunk: ArrayBuffer) => void;
  sendText: (text: string) => void;
  sendAudioStreamEnd: () => void;
  sendComplete: () => void;
  disconnect: () => void;
}

export function getWsBaseUrl(): string {
  console.warn("[getWsBaseUrl] env var:", process.env.NEXT_PUBLIC_INTERVIEW_WS_URL, "window.location:", typeof window !== "undefined" ? window.location.href : "SSR");
  if (process.env.NEXT_PUBLIC_INTERVIEW_WS_URL) {
    return process.env.NEXT_PUBLIC_INTERVIEW_WS_URL;
  }
  if (typeof window !== "undefined") {
    // Crucial for Windows: 'localhost' resolves to IPv6 [::1] in modern browsers,
    // which Python uvicorn (bound to 0.0.0.0 IPv4) actively refuses with WinError 10061.
    // Explicitly using 127.0.0.1 bypasses this failure completely.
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
  onSessionCompleted,
  onError,
}: InterviewSocketOptions): InterviewSocketState {
  const [status, setStatus] = useState<SocketConnectionStatus>("IDLE");
  const [messages, setMessages] = useState<ChatTranscriptMessage[]>([]);
  const [currentAiStream, setCurrentAiStream] = useState("");
  const [currentCandidateStream, setCurrentCandidateStream] = useState("");
  const [lastError, setLastError] = useState<string | null>(null);
  const [overallScore, setOverallScore] = useState<number | null>(null);
  const [verdict, setVerdict] = useState<InterviewVerdict | null>(null);
  const [finalReport, setFinalReport] = useState<RubricEvaluationReport | null>(null);

  const socketRef = useRef<WebSocket | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isManuallyClosedRef = useRef(false);
  const connectRef = useRef<() => void>(() => {});

  // Callbacks refs updated in useEffect to satisfy React 19 rules-of-hooks
  const onAiAudioChunkRef = useRef(onAiAudioChunk);
  const onInterruptRef = useRef(onInterrupt);
  const onSessionCompletedRef = useRef(onSessionCompleted);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onAiAudioChunkRef.current = onAiAudioChunk;
    onInterruptRef.current = onInterrupt;
    onSessionCompletedRef.current = onSessionCompleted;
    onErrorRef.current = onError;
  }, [onAiAudioChunk, onInterrupt, onSessionCompleted, onError]);

  const connect = useCallback(() => {
    if (!sessionId || !token || !enabled) return;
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

    // Detach and clean up any existing socket before opening a new one
    if (socketRef.current) {
      try {
        const oldWs = socketRef.current;
        oldWs.onopen = null;
        oldWs.onmessage = null;
        oldWs.onerror = null;
        oldWs.onclose = null;
        oldWs.close();
      } catch {}
      socketRef.current = null;
    }

    try {
      const baseUrl = getWsBaseUrl();
      const wsUrl = `${baseUrl}/ws/interview/${sessionId}?token=${encodeURIComponent(token)}`;
      console.warn(`[useInterviewSocket] Connecting to: ${wsUrl}`);
      const ws = new WebSocket(wsUrl);
      ws.binaryType = "arraybuffer";
      socketRef.current = ws;

      ws.onopen = () => {
        if (socketRef.current !== ws) return;
        console.log(`[useInterviewSocket] Connected successfully to: ${wsUrl}`);
        setStatus("CONNECTED");
        reconnectAttemptsRef.current = 0;
      };

      ws.onmessage = (event) => {
        if (socketRef.current !== ws) return;
        // 1. Binary frames = 24kHz PCM audio from Gemini
        if (event.data instanceof ArrayBuffer) {
          if (onAiAudioChunkRef.current) {
            onAiAudioChunkRef.current(event.data);
          }
          return;
        }

        // 2. Text frames = JSON control & transcript events
        try {
          const data: WsServerMessage = JSON.parse(event.data);

          switch (data.type) {
            case "AI_TRANSCRIPT":
              if (data.text) {
                setCurrentAiStream((prev) => prev + " " + data.text);
                setMessages((prev) => {
                  const last = prev[prev.length - 1];
                  if (last && last.speaker === "AI" && last.isStreaming) {
                    return [
                      ...prev.slice(0, -1),
                      { ...last, text: last.text + " " + data.text },
                    ];
                  }
                  return [
                    ...prev,
                    {
                      id: `msg-ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      speaker: "AI",
                      text: data.text || "",
                      timestamp: new Date(),
                      isStreaming: true,
                    },
                  ];
                });
              }
              break;

            case "CANDIDATE_TRANSCRIPT":
              if (data.text) {
                if (data.isInterim) {
                  setCurrentCandidateStream(data.text);
                } else {
                  setCurrentCandidateStream("");
                  setMessages((prev) => {
                    const last = prev[prev.length - 1];
                    if (last && last.speaker === "CANDIDATE" && last.isStreaming) {
                      return [
                        ...prev.slice(0, -1),
                        {
                          ...last,
                          text: last.text ? `${last.text} ${data.text}`.trim() : data.text,
                          isStreaming: false,
                        },
                      ];
                    }
                    return [
                      ...prev,
                      {
                        id: `msg-cand-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        speaker: "CANDIDATE",
                        text: data.text || "",
                        timestamp: new Date(),
                        isStreaming: false,
                      },
                    ];
                  });
                }
              }
              break;

            case "INTERRUPT":
              setMessages((prev) =>
                prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m))
              );
              setCurrentAiStream("");
              if (onInterruptRef.current) {
                onInterruptRef.current();
              }
              break;

            case "SESSION_COMPLETED":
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
              const err = data.detail || `Server error code ${data.code}`;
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
        if (socketRef.current !== ws || isManuallyClosedRef.current) return;
        console.warn("[useInterviewSocket] WebSocket error event:", err);
        setLastError("Lỗi kết nối máy chủ phỏng vấn.");
        setStatus("ERROR");
        if (onErrorRef.current) onErrorRef.current("Lỗi kết nối máy chủ.");
      };

      ws.onclose = (event) => {
        if (socketRef.current !== ws) return;
        console.warn(`[useInterviewSocket] WebSocket closed: code=${event.code}, reason='${event.reason}', clean=${event.wasClean}`);
        if (isManuallyClosedRef.current) {
          setStatus("DISCONNECTED");
          return;
        }

        // Fatal auth or forbidden error -> do not loop reconnect
        if (event.code === 4401 || event.code === 4403) {
          setStatus("ERROR");
          setLastError(event.code === 4401 ? "Token không hợp lệ hoặc đã hết hạn." : "Phiên phỏng vấn đã đóng hoặc bị từ chối.");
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
          setStatus("DISCONNECTED");
          setLastError(`Mất kết nối với máy chủ phỏng vấn (code: ${event.code}).`);
        }
      };
    } catch (err) {
      console.error("Failed to establish WebSocket:", err);
      setStatus("ERROR");
      setLastError("Không thể khởi tạo WebSocket.");
    }
  }, [sessionId, token, enabled]);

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
        } catch {}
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

  const sendComplete = useCallback(() => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: "COMPLETE" }));
    }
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
      } catch {}
    }
    setStatus("DISCONNECTED");
  }, []);

  return {
    status,
    messages,
    currentAiStream,
    currentCandidateStream,
    lastError,
    overallScore,
    verdict,
    finalReport,
    sendAudioChunk,
    sendText,
    sendAudioStreamEnd,
    sendComplete,
    disconnect,
  };
}
