"use client";

import React, { useState, useEffect, useRef, use, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getInterviewSessionApi } from "@/lib/api/interview";
import { getPublicJobApi } from "@/lib/api/job";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { useAudioRecorder } from "@/hooks/useAudioRecorder";
import { useInterviewSocket } from "@/hooks/useInterviewSocket";
import { useVAD } from "@/hooks/useVAD";
import { InterviewSessionResponse, RubricEvaluationReport } from "@/types";
import {
  Sparkles,
  Mic,
  MicOff,
  Clock,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  MessageSquare,
  Volume2,
  PhoneOff,
  ArrowLeft,
  Bot,
  User,
  Radio,
  Award,
  Pause,
  Check,
  FileCheck2,
  Code2,
  Lightbulb,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Send,
  RefreshCw,
  Keyboard,
} from "lucide-react";

function formatVerdictDisplay(verdict: string | null | undefined): { label: string; colorClass: string } {
  switch ((verdict || "").toUpperCase()) {
    case "STRONG_HIRE":
      return { label: "Rất sẵn sàng (Strong Hire)", colorClass: "text-emerald-700" };
    case "HIRE":
      return { label: "Đạt chuẩn tuyển dụng (Hire)", colorClass: "text-teal-700" };
    case "LEAN_HIRE":
      return { label: "Khá tiềm năng (Lean Hire)", colorClass: "text-amber-700" };
    case "LEAN_NO_HIRE":
      return { label: "Cần rèn luyện thêm (Lean No Hire)", colorClass: "text-orange-700" };
    case "NO_HIRE":
    case "REJECT":
      return { label: "Chưa đạt yêu cầu (No Hire)", colorClass: "text-rose-700" };
    default:
      return { label: "Đã hoàn tất đánh giá", colorClass: "text-slate-700" };
  }
}

/**
 * Canonical Stage Normalizer ensuring exact mapping from backend events to UI steps.
 */
function normalizeStageKey(stage: string | null | undefined): string {
  if (!stage) return "INTRODUCTION";
  const s = stage.toUpperCase().trim();
  if (s.includes("INTRO")) return "INTRODUCTION";
  if (s.includes("CV") || s.includes("VERIFY")) return "CV_VERIFICATION";
  if (
    s.includes("TECH") ||
    s.includes("DEEP_DIVE") ||
    s.includes("SKILL_GAP") ||
    s.includes("ROLE") ||
    s.includes("STAGE_2") ||
    s.includes("STAGE_3")
  ) {
    return "TECHNICAL_SKILL_ASSESSMENT";
  }
  if (s.includes("PROBLEM") || s.includes("SOLV") || s.includes("BEHAVIOR")) {
    return "PROBLEM_SOLVING";
  }
  if (s.includes("CLOS") || s.includes("SUMMAR") || s.includes("STAGE_4")) return "CLOSING";
  if (s.includes("COMPLET")) return "COMPLETED";
  return "INTRODUCTION";
}

export default function LiveInterviewSessionPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const resolvedParams = use(params);
  const router = useRouter();
  const sessionId = resolvedParams.sessionId;

  const [session, setSession] = useState<InterviewSessionResponse | null>(null);
  const [jobTitle, setJobTitle] = useState<string>("");
  const [token, setToken] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return sessionStorage.getItem(`session_token_${sessionId}`) || "";
    }
    return "";
  });
  const [loadingSession, setLoadingSession] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const [timerSeconds, setTimerSeconds] = useState(0);
  const [showTranscriptDrawer, setShowTranscriptDrawer] = useState(false);

  // Modal & Action states
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false); // Tạm dừng / Rời phòng
  const [showExitConfirm, setShowExitConfirm] = useState(false); // Kết thúc & Chấm điểm
  const [isEvaluating, setIsEvaluating] = useState(false); // Chờ AI chấm điểm Rubric
  const [evaluationTimeoutWarning, setEvaluationTimeoutWarning] = useState(false);
  const [isDoneSpeakingSent, setIsDoneSpeakingSent] = useState(false);
  const [showDoneConfirmation, setShowDoneConfirmation] = useState(false); // Hybrid VAD prompt
  const [completedReport, setCompletedReport] = useState<RubricEvaluationReport | null>(null);
  const [textAnswer, setTextAnswer] = useState("");

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const doneSpeakingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const hasAutoStartedRef = useRef(false);
  const hasCandidateSpokenInTurnRef = useRef(false);
  const hasReceivedAiAudioRef = useRef(false);

  // 1. Audio Player for 24kHz PCM from Gemini Live / EdgeTTS
  const audioPlayer = useAudioPlayer(24000);

  // Shared by socket cleanup and VAD callbacks.
  const isAudioPlayingRef = useRef(audioPlayer.isPlaying);
  const aiSpeechStartTimeRef = useRef<number>(0);
  const lastAiSpeechEndTimeRef = useRef<number>(0);
  const hasCandidateSpeechActiveRef = useRef<boolean>(false);

  // 2. WebSocket Connection (Protocol v2)
  const socket = useInterviewSocket({
    sessionId,
    token,
    enabled: Boolean(token),
    onAiAudioChunk: (chunk, responseId) => {
      hasReceivedAiAudioRef.current = true;
      audioPlayer.queueAudioChunk(chunk, responseId);
    },
    onInterrupt: () => {
      audioPlayer.stopImmediately();
    },
    onSessionSuperseded: () => {
      stopRecording();
      audioPlayer.stopImmediately();
      resetVAD();
      hasAutoStartedRef.current = false;
      hasCandidateSpeechActiveRef.current = false;
      hasCandidateSpokenInTurnRef.current = false;
      hasReceivedAiAudioRef.current = false;
      if (doneSpeakingTimeoutRef.current) clearTimeout(doneSpeakingTimeoutRef.current);
      setIsDoneSpeakingSent(false);
      setShowDoneConfirmation(false);
      setShowExitConfirm(false);
      setShowLeaveConfirm(false);
      setIsEvaluating(false);
      setEvaluationTimeoutWarning(false);
    },
    onAiResponseInterrupted: (responseId) => {
      audioPlayer.cancelResponse(responseId);
    },
    onSessionFinalizing: () => {
      setIsEvaluating(true);
      stopRecording();
      audioPlayer.stopImmediately();
    },
    onSessionCompleted: (report) => {
      setIsEvaluating(false);
      setEvaluationTimeoutWarning(false);
      stopRecording();
      audioPlayer.stopImmediately();
      if (report) {
        setCompletedReport(report);
      }
    },
    onError: (err) => {
      console.warn("WebSocket error:", err);
      setIsEvaluating(false);
      setEvaluationTimeoutWarning(false);
    },
  });

  useEffect(() => {
    if (audioPlayer.isPlaying && !isAudioPlayingRef.current) {
      aiSpeechStartTimeRef.current = Date.now();
      setShowDoneConfirmation(false);
      hasCandidateSpokenInTurnRef.current = false;
    } else if (!audioPlayer.isPlaying && isAudioPlayingRef.current) {
      aiSpeechStartTimeRef.current = 0;
      lastAiSpeechEndTimeRef.current = Date.now();
    }
    isAudioPlayingRef.current = audioPlayer.isPlaying;
  }, [audioPlayer.isPlaying]);

  const sendInterruptRef = useRef(socket.sendInterrupt);
  const sendSpeechStartedRef = useRef(socket.sendSpeechStarted);
  const sendSpeechEndedRef = useRef(socket.sendSpeechEnded);
  const sendAudioChunkRef = useRef(socket.sendAudioChunk);
  const stopPlayerRef = useRef(audioPlayer.stopImmediately);

  useEffect(() => {
    sendInterruptRef.current = socket.sendInterrupt;
    sendSpeechStartedRef.current = socket.sendSpeechStarted;
    sendSpeechEndedRef.current = socket.sendSpeechEnded;
    sendAudioChunkRef.current = socket.sendAudioChunk;
    stopPlayerRef.current = audioPlayer.stopImmediately;
  }, [
    socket.sendInterrupt,
    socket.sendSpeechStarted,
    socket.sendSpeechEnded,
    socket.sendAudioChunk,
    audioPlayer.stopImmediately,
  ]);

  // 3. Client-Side VAD for Speech Boundary Detection
  const vad = useVAD(
    {
      onSpeechStarted: useCallback((rms?: number) => {
        if (isAudioPlayingRef.current) {
          hasCandidateSpeechActiveRef.current = false;
          return;
        }

        const now = Date.now();
        const currentRms = rms ?? 0;

        const postAiDuration = now - lastAiSpeechEndTimeRef.current;
        if (lastAiSpeechEndTimeRef.current > 0 && postAiDuration < 500 && currentRms < 0.06) {
          console.log(
            `[VAD] Suppressed post-playback room echo (${postAiDuration}ms, RMS: ${currentRms.toFixed(3)}).`
          );
          hasCandidateSpeechActiveRef.current = false;
          return;
        }

        if (hasReceivedAiAudioRef.current) {
          hasCandidateSpeechActiveRef.current = true;
          hasCandidateSpokenInTurnRef.current = true;
          setShowDoneConfirmation(false);
          sendSpeechStartedRef.current();
        } else {
          hasCandidateSpeechActiveRef.current = false;
          console.debug("[VAD] Ignoring microphone-onset SPEECH_STARTED before AI audio.");
        }
      }, []),

      onSpeechEnded: useCallback((reason?: "SILENCE" | "MAX_DURATION" | "MANUAL") => {
        if (!hasCandidateSpeechActiveRef.current && !hasCandidateSpokenInTurnRef.current) {
          return;
        }

        if (reason === "SILENCE") {
          console.log("[VAD] 1.5s silence detected -> Showing confirmation prompt.");
          setShowDoneConfirmation(true);
          return;
        }

        hasCandidateSpeechActiveRef.current = false;
        hasCandidateSpokenInTurnRef.current = false;
        setShowDoneConfirmation(false);
        console.log(`[VAD] Candidate speech ended (reason: ${reason || "SILENCE"}).`);
        sendSpeechEndedRef.current();
        setIsDoneSpeakingSent(true);
        if (doneSpeakingTimeoutRef.current) clearTimeout(doneSpeakingTimeoutRef.current);
        doneSpeakingTimeoutRef.current = setTimeout(() => {
          setIsDoneSpeakingSent(false);
        }, 2500);
      }, []),

      onSpeechChunk: useCallback((chunk: ArrayBuffer) => {
        if (isAudioPlayingRef.current) return;
        if (!hasCandidateSpeechActiveRef.current) return;
        sendAudioChunkRef.current(chunk);
      }, []),
    },
    {
      silenceDurationMs: 1500,
      minSpeechDurationMs: 150,
      preSpeechBufferMs: 250,
      maxTurnDurationMs: 120000,
      energyThreshold: 0.035,
      zcrThreshold: 0.12,
    }
  );

  const { resetVAD, processAudioChunk } = vad;

  // 4. Audio Recorder for 16kHz PCM to feed to VAD
  const handleAudioChunk = useCallback(
    (chunk: ArrayBuffer) => {
      if (isAudioPlayingRef.current) return;
      const int16 = new Int16Array(chunk);
      processAudioChunk(int16);
    },
    [processAudioChunk]
  );

  const audioRecorder = useAudioRecorder({
    onAudioChunk: handleAudioChunk,
    targetSampleRate: 16000,
  });

  const {
    startRecording,
    stopRecording,
    toggleMute,
    isRecording,
    isMuted,
    audioLevel,
  } = audioRecorder;

  // Load Session and Token
  useEffect(() => {
    let storedToken = "";
    if (typeof window !== "undefined") {
      storedToken = sessionStorage.getItem(`session_token_${sessionId}`) || "";
    }

    getInterviewSessionApi(sessionId)
      .then((data) => {
        setSession(data);
        const resolvedToken = storedToken || data.sessionToken || "";
        if (resolvedToken) {
          setToken((prev) => (prev !== resolvedToken ? resolvedToken : prev));
        }
        setLoadingSession(false);

        if (data.jobId) {
          getPublicJobApi(data.jobId)
            .then((j) => {
              if (j?.title) setJobTitle(j.title);
            })
            .catch((e) => console.debug("Could not fetch job title:", e));
        }
      })
      .catch((err) => {
        console.warn("Failed to load interview session:", err);
        setSessionError("Không tìm thấy phiên phỏng vấn hoặc phiên đã kết thúc.");
        setLoadingSession(false);
      });
  }, [sessionId]);

  // Auto-start microphone ONCE when connected in VOICE mode
  useEffect(() => {
    if (
      socket.status === "CONNECTED" &&
      session?.mode === "VOICE" &&
      !hasAutoStartedRef.current
    ) {
      hasAutoStartedRef.current = true;
      startRecording();
    }
  }, [socket.status, session?.mode, startRecording]);

  // Session duration timer
  useEffect(() => {
    if (socket.status !== "CONNECTED") return;
    const timer = setInterval(() => {
      setTimerSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [socket.status]);

  // Scroll to bottom as transcripts update
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [socket.messages, socket.currentAiStream, socket.currentCandidateStream]);

  const disconnectRef = useRef(socket.disconnect);
  const stopRecordingRef = useRef(stopRecording);

  useEffect(() => {
    disconnectRef.current = socket.disconnect;
    stopRecordingRef.current = stopRecording;
  }, [socket.disconnect, stopRecording]);

  // Strict unmount cleanup
  useEffect(() => {
    return () => {
      console.log("[LiveInterview] Page unmounting - releasing microphone, player, VAD, and socket.");
      resetVAD();
      stopRecordingRef.current();
      stopPlayerRef.current();
      disconnectRef.current();
    };
  }, [resetVAD]);

  // Timeout warning if AI evaluation takes longer than 20 seconds
  useEffect(() => {
    if (!isEvaluating) return;
    const timer = setTimeout(() => {
      setEvaluationTimeoutWarning(true);
    }, 20000);
    return () => {
      clearTimeout(timer);
    };
  }, [isEvaluating]);

  // -------------------------------------------------------------------------
  // Dynamic Stages Pipeline Configuration (With CV vs Without CV)
  // -------------------------------------------------------------------------
  const hasCv = Boolean(session?.cvId);

  const stages = useMemo(() => {
    if (hasCv) {
      return [
        { key: "INTRODUCTION", label: "Giới thiệu", shortLabel: "Giới thiệu", icon: User },
        { key: "CV_VERIFICATION", label: "Xác thực CV", shortLabel: "Xác thực CV", icon: FileCheck2 },
        { key: "TECHNICAL_SKILL_ASSESSMENT", label: "Chuyên môn kỹ thuật", shortLabel: "Chuyên môn", icon: Code2 },
        { key: "PROBLEM_SOLVING", label: "Xử lý tình huống", shortLabel: "Tình huống", icon: Lightbulb },
        { key: "CLOSING", label: "Tổng kết & Q&A", shortLabel: "Tổng kết", icon: Award },
      ];
    }
    return [
      { key: "INTRODUCTION", label: "Giới thiệu", shortLabel: "Giới thiệu", icon: User },
      { key: "TECHNICAL_SKILL_ASSESSMENT", label: "Chuyên môn kỹ thuật", shortLabel: "Chuyên môn", icon: Code2 },
      { key: "PROBLEM_SOLVING", label: "Xử lý tình huống", shortLabel: "Tình huống", icon: Lightbulb },
      { key: "CLOSING", label: "Tổng kết & Q&A", shortLabel: "Tổng kết", icon: Award },
    ];
  }, [hasCv]);

  const normalizedCurrentKey = useMemo(() => {
    return normalizeStageKey(socket.currentState);
  }, [socket.currentState]);

  const currentStageIndex = useMemo(() => {
    if (socket.currentState === "COMPLETED") return stages.length;
    const idx = stages.findIndex((s) => s.key === normalizedCurrentKey);
    return idx !== -1 ? idx : 0;
  }, [stages, normalizedCurrentKey, socket.currentState]);

  // Progress Bar percentage calculation for native <progress>
  const progressPercent = useMemo(() => {
    if (socket.currentState === "COMPLETED") return 100;
    const stepWeight = 100 / stages.length;
    return Math.min(100, Math.max(10, Math.round((currentStageIndex + 0.5) * stepWeight)));
  }, [currentStageIndex, stages.length, socket.currentState]);

  // Extract Latest AI Message (or streaming text)
  const latestAiMessage = useMemo(() => {
    for (let i = socket.messages.length - 1; i >= 0; i--) {
      if (socket.messages[i].speaker === "AI") {
        return socket.messages[i];
      }
    }
    return null;
  }, [socket.messages]);

  // Turn count
  const currentTurn = useMemo(() => {
    const aiCount = socket.messages.filter((m) => m.speaker === "AI").length;
    return Math.max(1, aiCount);
  }, [socket.messages]);

  // Contextual Hint based on active stage
  const currentHint = useMemo(() => {
    if (socket.currentObjective) {
      return socket.currentObjective;
    }
    switch (normalizedCurrentKey) {
      case "CV_VERIFICATION":
        return "Tập trung giải thích kiến trúc thực tế, vai trò cụ thể của bạn trong dự án ghi trên CV và cách bạn giải quyết bài toán kỹ thuật trọng điểm.";
      case "TECHNICAL_SKILL_ASSESSMENT":
        return "Phân tích rõ nguyên lý hoạt động, ưu nhược điểm, cơ chế xử lý ngoại lệ và các đánh đổi (trade-offs) khi thiết kế giải pháp hệ thống.";
      case "PROBLEM_SOLVING":
        return "Áp dụng phương pháp STAR: Tình huống (Situation) -> Nhiệm vụ (Task) -> Hành động cụ thể (Action) -> Kết quả đạt được (Result).";
      case "CLOSING":
        return "Chia sẻ định hướng phát triển, tóm tắt sự phù hợp của bạn với vị trí và bạn có thể đặt câu hỏi tìm hiểu văn hóa đội ngũ.";
      case "INTRODUCTION":
      default:
        return "Bạn có thể giới thiệu ngắn gọn về bản thân, chuyên ngành, vị trí mục tiêu và kinh nghiệm làm việc hoặc dự án bạn tự tin nhất.";
    }
  }, [normalizedCurrentKey, socket.currentObjective]);

  const isDoneSpeakingActive = isDoneSpeakingSent && !audioPlayer.isPlaying;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const handleMicToggle = () => {
    if (socket.status !== "CONNECTED") return;
    if (!isRecording) {
      startRecording();
    } else {
      toggleMute();
    }
  };

  const handleConfirmDoneSpeaking = useCallback(() => {
    if (socket.status !== "CONNECTED") return;
    if (audioPlayer.isPlaying) return;

    console.log("[VoiceInterview] Candidate confirmed turn completion (Space/Button).");
    setShowDoneConfirmation(false);
    hasCandidateSpeechActiveRef.current = false;
    hasCandidateSpokenInTurnRef.current = false;

    sendSpeechEndedRef.current();
    resetVAD();

    setIsDoneSpeakingSent(true);
    if (doneSpeakingTimeoutRef.current) clearTimeout(doneSpeakingTimeoutRef.current);
    doneSpeakingTimeoutRef.current = setTimeout(() => {
      setIsDoneSpeakingSent(false);
    }, 2500);
  }, [socket.status, audioPlayer.isPlaying, resetVAD]);

  const handleDoneSpeaking = () => {
    handleConfirmDoneSpeaking();
  };

  const handleSendTextAnswer = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = textAnswer.trim();
    if (!trimmed || socket.status !== "CONNECTED" || audioPlayer.isPlaying || socket.isThinking) {
      return;
    }
    setShowDoneConfirmation(false);
    hasCandidateSpeechActiveRef.current = false;
    hasCandidateSpokenInTurnRef.current = false;
    resetVAD();
    socket.sendText(trimmed);
    setTextAnswer("");
  };

  // Global Keyboard Listener: Spacebar for turn completion
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable)
        ) {
          return;
        }

        if (socket.status === "CONNECTED" && !audioPlayer.isPlaying) {
          e.preventDefault();
          handleConfirmDoneSpeaking();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [socket.status, audioPlayer.isPlaying, handleConfirmDoneSpeaking]);

  const handleLeaveEarly = () => {
    setShowLeaveConfirm(false);
    stopRecording();
    audioPlayer.stopImmediately();
    socket.disconnect();
    router.push("/interview");
  };

  const handleCompleteSession = () => {
    if (socket.status !== "CONNECTED") return;
    setShowExitConfirm(false);
    setIsEvaluating(true);
    stopRecording();
    audioPlayer.stopImmediately();
    socket.sendComplete();
  };

  if (loadingSession) {
    return (
      <div className="min-h-[85vh] flex flex-col items-center justify-center py-20 text-slate-500 text-xs gap-3">
        <div className="relative w-14 h-14">
          <div className="absolute inset-0 rounded-2xl bg-emerald-500/20 blur-xl animate-pulse" />
          <div className="relative w-full h-full rounded-2xl bg-white/70 backdrop-blur-xl border border-white/60 shadow-lg flex items-center justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-emerald-600" />
          </div>
        </div>
        <span className="text-sm font-semibold text-slate-700 mt-2">
          Đang khởi tạo không gian phỏng vấn trực tiếp...
        </span>
      </div>
    );
  }

  if (sessionError || !session) {
    return (
      <div className="max-w-md mx-auto my-24 p-8 bg-white/80 backdrop-blur-2xl rounded-3xl border border-rose-200/80 text-center space-y-4 shadow-[0_16px_40px_rgba(225,29,72,0.06)]">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-200/60 shadow-inner">
          <AlertTriangle className="w-7 h-7" />
        </div>
        <h2 className="text-lg font-bold text-slate-900">Không thể kết nối phòng phỏng vấn</h2>
        <p className="text-xs text-slate-500 leading-relaxed">{sessionError}</p>
        <Link
          href="/interview/new"
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 text-white rounded-2xl text-xs font-bold hover:bg-emerald-700 transition shadow-md shadow-emerald-600/20 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Tạo phiên phỏng vấn mới</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-6 w-full flex-1 flex flex-col min-h-[calc(100vh-5rem)]">
      {/* Liquid Glass Background Ambient Glows */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[450px] bg-gradient-to-tr from-emerald-500/10 via-teal-500/8 to-emerald-400/5 blur-[120px] rounded-full" />
        <div className="absolute bottom-1/4 right-10 w-[450px] h-[350px] bg-gradient-to-bl from-teal-400/8 via-emerald-400/5 to-transparent blur-[100px] rounded-full" />
      </div>

      {/* ------------------------------------------------------------------- */}
      {/* TOP HEADER: Liquid Glass Stage Tracker & Stepper                    */}
      {/* ------------------------------------------------------------------- */}
      <header className="relative z-10 bg-white/70 backdrop-blur-2xl rounded-3xl border border-white/80 p-5 shadow-[0_8px_32px_rgba(0,135,90,0.05)] ring-1 ring-black/[0.03] mb-6 transition-all duration-300">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Left: Exit/Pause & Session info */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setShowLeaveConfirm(true)}
              className="w-10 h-10 rounded-2xl bg-white/80 hover:bg-white text-slate-600 transition flex items-center justify-center cursor-pointer shrink-0 border border-slate-200/80 shadow-xs hover:shadow-sm"
              title="Tạm dừng & Rời phòng"
              aria-label="Tạm dừng và rời phòng"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 bg-emerald-50/90 backdrop-blur-md px-2.5 py-0.5 rounded-full border border-emerald-200/80 flex items-center gap-1.5 shadow-2xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  AI Interview
                </span>
                {jobTitle && (
                  <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-white/80 backdrop-blur-md px-2.5 py-0.5 rounded-full border border-slate-200/90 truncate max-w-[170px] shadow-2xs">
                    <Briefcase className="w-3 h-3 text-emerald-600 shrink-0" />
                    <span className="truncate">{jobTitle}</span>
                  </span>
                )}
                <span className="text-[10px] bg-white/70 text-slate-600 px-2 py-0.5 rounded-full font-semibold border border-slate-200/70">
                  {session.mode}
                </span>
              </div>
              <h1 className="text-sm font-bold text-slate-900 mt-0.5 flex items-center gap-2">
                <span>Phòng phỏng vấn AI</span>
                <span className="text-xs font-mono font-normal text-slate-400">
                  #{sessionId.slice(0, 8)}
                </span>
              </h1>
            </div>
          </div>

          {/* Center: Dynamic Connected Multi-Stage Stepper Bar */}
          <nav aria-label="Giai đoạn phỏng vấn" className="flex-1 max-w-xl mx-auto px-2 min-w-0">
            {/* Desktop & Tablet Stepper */}
            <ol className="hidden sm:flex items-center justify-between w-full">
              {stages.map((stg, idx) => {
                const isCompleted = idx < currentStageIndex || socket.currentState === "COMPLETED";
                const isActive = idx === currentStageIndex && socket.currentState !== "COMPLETED";
                const isLast = idx === stages.length - 1;

                return (
                  <li key={stg.key} className="flex-1 flex items-center last:flex-none min-w-0">
                    <div className="flex items-center gap-1.5 sm:gap-2 relative group shrink-0">
                      {/* Step Circle Indicator */}
                      <div
                        className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all duration-300 shrink-0 ${
                          isCompleted
                            ? "bg-emerald-600 text-white shadow-sm shadow-emerald-600/30 ring-2 ring-emerald-600/20"
                            : isActive
                            ? "bg-gradient-to-tr from-emerald-600 to-teal-500 text-white ring-4 ring-emerald-500/25 shadow-md shadow-emerald-600/30 scale-105"
                            : "bg-white/90 text-slate-400 border border-slate-200/80 shadow-2xs"
                        }`}
                        aria-current={isActive ? "step" : undefined}
                      >
                        {isCompleted ? (
                          <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
                        ) : (
                          <span>{idx + 1}</span>
                        )}
                      </div>

                      {/* Step Label */}
                      <div className="hidden md:block">
                        <span
                          className={`text-xs block whitespace-nowrap transition-colors ${
                            isActive
                              ? "font-extrabold text-emerald-800"
                              : isCompleted
                              ? "font-semibold text-slate-800"
                              : "font-medium text-slate-400"
                          }`}
                        >
                          {stg.shortLabel || stg.label}
                        </span>
                      </div>
                    </div>

                    {/* Connecting line to next step */}
                    {!isLast && (
                      <div className="flex-1 mx-1.5 sm:mx-2.5 h-0.5 rounded-full overflow-hidden bg-slate-200/80">
                        <div
                          className={`h-full transition-all duration-500 ease-out ${
                            idx < currentStageIndex ? "w-full bg-emerald-600" : "w-0"
                          }`}
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>

            {/* Mobile Responsive Compact Stepper */}
            <div className="sm:hidden flex items-center justify-between bg-white/80 backdrop-blur-md p-2 rounded-2xl border border-white/80 shadow-xs">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px] font-bold">
                  {currentStageIndex + 1}
                </div>
                <span className="text-xs font-bold text-slate-900 truncate">
                  {stages[currentStageIndex]?.label || "Giai đoạn phỏng vấn"}
                </span>
              </div>
              <span className="text-[11px] font-semibold text-emerald-700 shrink-0">
                {currentStageIndex + 1}/{stages.length}
              </span>
            </div>
          </nav>

          {/* Right: Timer & Exit Button */}
          <div className="flex items-center gap-2 shrink-0 justify-end">
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-white/80 backdrop-blur-md rounded-2xl text-xs font-bold text-slate-700 border border-slate-200/80 shadow-xs">
              <Clock className="w-3.5 h-3.5 text-emerald-600" />
              <span className="font-mono text-xs">{formatTimer(timerSeconds)}</span>
            </div>

            <button
              type="button"
              onClick={() => setShowExitConfirm(true)}
              disabled={socket.status !== "CONNECTED"}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-50/90 hover:bg-rose-100 text-rose-700 border border-rose-200/80 rounded-2xl text-xs font-bold transition cursor-pointer shadow-xs whitespace-nowrap shrink-0"
              title="Nộp bài và nhận đánh giá Rubric"
            >
              <PhoneOff className="w-3.5 h-3.5 shrink-0" />
              <span>Kết thúc</span>
            </button>
          </div>
        </div>

        {/* Row 2: Sub-bar Progress Indicator (Compliant with modern-web-guidance) */}
        <div className="mt-4 pt-3.5 border-t border-slate-100/80 flex items-center gap-3">
          <button
            type="button"
            disabled
            className="w-6 h-6 rounded-full flex items-center justify-center text-slate-300 opacity-60 cursor-not-allowed"
            aria-hidden="true"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <div className="flex-1 relative flex items-center">
            <progress
              id="interview-stage-progress"
              value={progressPercent}
              max={100}
              aria-label="Tiến độ phỏng vấn"
              className="w-full h-1.5 appearance-none overflow-clip rounded-full bg-slate-200/60 [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-gradient-to-r [&::-webkit-progress-value]:from-emerald-600 [&::-webkit-progress-value]:to-teal-500 [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:transition-all [&::-webkit-progress-value]:duration-500 [&::-moz-progress-bar]:bg-emerald-600"
            />
          </div>
          <button
            type="button"
            disabled
            className="w-6 h-6 rounded-full flex items-center justify-center text-slate-300 opacity-60 cursor-not-allowed"
            aria-hidden="true"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Connection / Fatal Error Banner */}
      {(socket.status === "ERROR" || socket.status === "DISCONNECTED" || socket.status === "SUPERSEDED" || socket.lastError) &&
        !completedReport &&
        !isEvaluating && (
          <div
            role="alert"
            className="relative z-10 mb-5 p-4 rounded-2xl bg-rose-50/95 backdrop-blur-xl border border-rose-200/90 text-rose-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-rose-900">
                  {socket.status === "SUPERSEDED"
                    ? "Phiên phỏng vấn đã được chuyển sang tab hoặc thiết bị khác"
                    : socket.status === "ERROR"
                    ? "Không thể duy trì kết nối máy chủ phỏng vấn AI"
                    : "Kết nối phòng phỏng vấn đã bị gián đoạn"}
                </p>
                <p className="text-[11px] text-rose-700 mt-0.5 break-words">
                  {socket.lastError ||
                    "Máy chủ phỏng vấn hiện không phản hồi. Vui lòng kiểm tra kết nối hoặc thử kết nối lại."}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => socket.reconnect()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer shadow-xs"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{socket.status === "SUPERSEDED" ? "Tiếp quản phiên tại tab này" : "Thử kết nối lại"}</span>
              </button>
              <Link
                href="/interview/new"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold transition"
              >
                <span>Quay lại</span>
              </Link>
            </div>
          </div>
        )}

      {/* ------------------------------------------------------------------- */}
      {/* MAIN STAGE: Split Layout with Liquid Glass Aesthetic                */}
      {/* ------------------------------------------------------------------- */}
      <main className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1 items-start">
        {/* LEFT COLUMN: Question & Scenario & History (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          {/* Question Hero Card in Frosted Liquid Glass */}
          <div className="bg-white/80 backdrop-blur-2xl rounded-3xl border border-white/80 p-6 sm:p-7 shadow-[0_8px_32px_rgba(0,135,90,0.06)] ring-1 ring-black/[0.02] relative overflow-hidden">
            {/* Top Meta info */}
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-emerald-800 bg-emerald-50/90 border border-emerald-200/80 px-3 py-1 rounded-full shadow-2xs">
                  Câu hỏi {currentTurn}
                </span>
                <span className="text-xs font-semibold text-slate-500">
                  • {stages[currentStageIndex]?.label}
                </span>
              </div>

              {/* Status Pill */}
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold backdrop-blur-md shadow-2xs ${
                  audioPlayer.isPlaying
                    ? "bg-emerald-50/90 text-emerald-700 border border-emerald-200 animate-pulse"
                    : socket.isThinking
                    ? "bg-amber-50/90 text-amber-700 border border-amber-200 animate-pulse"
                    : vad.isSpeaking || (isRecording && audioLevel > 0.05)
                    ? "bg-blue-50/90 text-blue-700 border border-blue-200"
                    : "bg-slate-100/80 text-slate-600 border border-slate-200/70"
                }`}
                role="status"
                aria-live="polite"
              >
                {socket.status === "SUPERSEDED" ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Đã chuyển phiên</span>
                  </>
                ) : audioPlayer.isPlaying ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5 animate-bounce text-emerald-600" />
                    <span>AI đang đặt câu hỏi...</span>
                  </>
                ) : socket.isThinking ? (
                  <>
                    <Sparkles className="w-3.5 h-3.5 animate-spin text-amber-500" />
                    <span>AI đang phân tích câu trả lời...</span>
                  </>
                ) : vad.isSpeaking || (isRecording && audioLevel > 0.05) ? (
                  <>
                    <Radio className="w-3.5 h-3.5 animate-pulse text-blue-500" />
                    <span>Đang lắng nghe bạn nói...</span>
                  </>
                ) : (
                  <>
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span>Sẵn sàng ghi nhận</span>
                  </>
                )}
              </span>
            </div>

            {/* Main AI Question (Large, Prominent Liquid Typography) */}
            <div className="min-h-[90px] flex items-center">
              {socket.status === "SUPERSEDED" ? (
                <p className="text-base font-semibold text-slate-600">
                  Bạn có thể tiếp tục ở tab đang hoạt động hoặc bấm tiếp quản phiên tại tab này.
                </p>
              ) : socket.currentAiStream ? (
                <p className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug tracking-tight">
                  {socket.currentAiStream}
                  <span className="inline-block w-2 h-5 ml-1.5 bg-emerald-600 animate-pulse align-middle" />
                </p>
              ) : latestAiMessage ? (
                <p className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug tracking-tight">
                  {latestAiMessage.text}
                </p>
              ) : socket.status === "ERROR" || socket.status === "DISCONNECTED" ? (
                <div className="w-full p-4 rounded-2xl bg-rose-50/70 border border-rose-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-bold text-rose-900">
                        Chưa thể khởi tạo câu hỏi từ Chuyên viên AI
                      </p>
                      <p className="text-xs text-rose-700 mt-0.5 leading-relaxed">
                        {socket.lastError || "Kết nối với máy chủ phỏng vấn đã bị đóng. Vui lòng thử kết nối lại."}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => socket.reconnect()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer shrink-0 self-start sm:self-center"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Kết nối lại</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-3 text-slate-400 py-3">
                  <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
                  <p className="text-base font-semibold text-slate-600">
                    Chuyên viên AI đang chuẩn bị câu hỏi mở đầu buổi phỏng vấn...
                  </p>
                </div>
              )}
            </div>

            {/* Scenario Hint Box (Gợi ý kịch bản trả lời) */}
            <div className="mt-5 p-4 sm:p-5 bg-gradient-to-br from-emerald-50/50 via-white/60 to-teal-50/30 backdrop-blur-md rounded-2xl border border-emerald-100/90 shadow-2xs space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <Lightbulb className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Gợi ý kịch bản trả lời</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed font-normal">
                {currentHint}
              </p>
              {socket.currentObjective && socket.currentObjective !== currentHint && (
                <p className="text-[11px] text-emerald-700 font-medium pt-1 border-t border-emerald-100/60">
                  🎯 <b>Trọng tâm:</b> {socket.currentObjective}
                </p>
              )}
            </div>

            {/* Bottom Meta & Toggle */}
            <div className="mt-5 pt-4 border-t border-slate-100/80 flex items-center justify-between gap-3 text-xs text-slate-500">
              <div className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>Thời lượng nói khuyến nghị: <b>01:30 - 02:00</b></span>
              </div>
              <button
                type="button"
                onClick={() => setShowTranscriptDrawer(!showTranscriptDrawer)}
                className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1.5 transition cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>{showTranscriptDrawer ? "Ẩn lịch sử trao đổi" : `Xem lịch sử trao đổi (${socket.messages.length})`}</span>
                {showTranscriptDrawer ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Transcript Feed Card (Voice-only History without text input) */}
          {showTranscriptDrawer && (
            <div className="bg-white/75 backdrop-blur-2xl rounded-3xl border border-white/80 shadow-[0_8px_32px_rgba(0,135,90,0.05)] ring-1 ring-black/[0.02] flex flex-col overflow-hidden transition-all duration-300">
              <div className="px-5 py-3 border-b border-slate-100/80 flex items-center justify-between bg-white/40">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-emerald-600" />
                  <h3 className="font-bold text-xs uppercase tracking-wider text-slate-800">
                    Lịch sử trao đổi bằng giọng nói
                  </h3>
                </div>
                <span className="text-[11px] text-slate-500 font-medium">
                  {socket.messages.length} lượt hội thoại
                </span>
              </div>

              {/* Messages Area */}
              <div className="h-[280px] overflow-y-auto p-4 space-y-3.5 custom-scrollbar bg-slate-50/20">
                {socket.messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin mb-2 text-emerald-600" />
                    <p className="text-xs font-medium text-slate-600">Đang chuẩn bị phiên âm trao đổi...</p>
                  </div>
                ) : (
                  socket.messages.map((msg) => {
                    const isAi = msg.speaker === "AI";
                    return (
                      <div
                        key={msg.id}
                        className={`flex items-start gap-2.5 ${isAi ? "justify-start" : "justify-end"}`}
                      >
                        {isAi && (
                          <div className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 text-xs font-bold shadow-xs">
                            AI
                          </div>
                        )}
                        <div
                          className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed shadow-2xs ${
                            isAi
                              ? "bg-white/90 border border-slate-200/80 text-slate-800 backdrop-blur-md"
                              : "bg-slate-900 text-white shadow-md shadow-slate-900/10"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className={`text-[10px] font-bold ${isAi ? "text-emerald-700" : "text-emerald-300"}`}>
                              {isAi ? "Chuyên viên AI" : "Bạn"}
                            </span>
                            <span className={`text-[9px] ${isAi ? "text-slate-400" : "text-slate-400"}`}>
                              {new Date(msg.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap">{msg.text}</p>
                          {msg.isStreaming && (
                            <span className="inline-block w-1.5 h-3 ml-1 bg-current animate-pulse" />
                          )}
                        </div>
                        {!isAi && (
                          <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 text-xs font-bold">
                            <User className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                    );
                  })
                )}

                {/* Candidate Live Stream */}
                {socket.currentCandidateStream && (
                  <div className="flex items-start gap-2.5 justify-end">
                    <div className="max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed bg-slate-800/95 text-slate-100 border border-slate-700 shadow-2xs backdrop-blur-md">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[10px] font-bold text-emerald-400 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          <span>Bạn (Đang nói...)</span>
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap">{socket.currentCandidateStream}</p>
                      <span className="inline-block w-1.5 h-3 ml-1 bg-current animate-pulse" />
                    </div>
                    <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 text-xs font-bold">
                      <User className="w-4 h-4" />
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Futuristic Liquid Glass AI Studio & Voice Controls (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          {/* Futuristic Liquid Glass AI Video Studio Card */}
          <div className="bg-gradient-to-b from-slate-950 via-slate-900 to-black text-white rounded-3xl p-5 sm:p-6 shadow-[0_16px_48px_rgba(0,0,0,0.35)] border border-white/10 ring-1 ring-white/5 text-center relative overflow-hidden aspect-video sm:aspect-4/3 flex flex-col justify-between">
            {/* Multi-layered Liquid Ambient Glow Aura */}
            <div
              className="absolute inset-0 bg-radial from-emerald-500/25 via-teal-500/10 to-transparent pointer-events-none transition-all duration-300"
              style={{
                transform: `scale(${1 + audioPlayer.audioLevel * 0.6 + audioLevel * 0.5})`,
                opacity: audioPlayer.isPlaying ? 0.9 : socket.isThinking ? 0.75 : 0.4,
              }}
            />

            {/* Video Header: Live Badge & Timer */}
            <div className="relative z-10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 backdrop-blur-xl border border-white/15 text-[10px] font-bold tracking-wider text-emerald-300 shadow-sm">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>AI INTERVIEWER</span>
              </div>
              <div className="px-3 py-1 rounded-full bg-white/10 backdrop-blur-xl border border-white/15 text-[10px] font-mono font-bold text-slate-200 shadow-sm">
                {formatTimer(timerSeconds)}
              </div>
            </div>

            {/* Dynamic Liquid Glass Floating AI Orb */}
            <div className="relative w-32 h-32 sm:w-36 sm:h-36 mx-auto my-auto z-10 flex items-center justify-center">
              {/* Outer Pulsing Wave Ripple 1 */}
              <div
                className={`absolute inset-0 rounded-full transition-all duration-500 ${
                  audioPlayer.isPlaying
                    ? "bg-gradient-to-tr from-emerald-500/40 to-teal-400/30 blur-2xl scale-150 animate-pulse"
                    : socket.isThinking
                    ? "bg-gradient-to-tr from-amber-500/30 to-emerald-400/20 blur-xl scale-125 animate-spin"
                    : vad.isSpeaking || audioLevel > 0.05
                    ? "bg-gradient-to-tr from-blue-500/30 to-teal-400/25 blur-xl scale-135"
                    : "bg-emerald-500/15 blur-lg scale-110"
                }`}
              />

              {/* Concentric Rotating Sheen Ring */}
              <div
                className={`absolute -inset-2 rounded-full border border-white/20 transition-all duration-700 ${
                  audioPlayer.isPlaying
                    ? "border-emerald-400/60 scale-110 animate-spin"
                    : socket.isThinking
                    ? "border-amber-400/50 animate-spin"
                    : "border-white/10"
                }`}
                style={{ animationDuration: "8s" }}
              />

              {/* Core Liquid Orb */}
              <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-gradient-to-tr from-slate-900 via-emerald-950/80 to-slate-900 backdrop-blur-2xl flex items-center justify-center text-white shadow-[0_0_50px_rgba(16,185,129,0.35)] border-2 border-emerald-400/40 group overflow-hidden">
                {/* Internal Refraction Sheen */}
                <div className="absolute inset-0 bg-gradient-to-b from-white/25 via-transparent to-black/40 pointer-events-none rounded-full" />
                <Bot
                  className={`w-12 h-12 text-emerald-300 drop-shadow-[0_0_12px_rgba(52,211,153,0.8)] transition-all duration-200 ${
                    audioPlayer.isPlaying
                      ? "scale-110"
                      : socket.isThinking
                      ? "scale-105 text-amber-300 drop-shadow-[0_0_12px_rgba(251,191,36,0.8)]"
                      : ""
                  }`}
                />
              </div>
            </div>

            {/* Bottom Visualizer Waveform & Live Subtitle */}
            <div className="relative z-10 space-y-2">
              {/* Dynamic Sound Wave Equalizer 20 Bars */}
              <div className="flex items-center justify-center gap-1 h-6">
                {[...Array(20)].map((_, i) => {
                  const factor = Math.sin((i + 1) * 0.6) * 0.5 + 0.5;
                  const activeLevel = audioPlayer.isPlaying
                    ? audioPlayer.audioLevel
                    : vad.isSpeaking || audioLevel > 0.05
                    ? audioLevel
                    : 0.12;
                  return (
                    <span
                      key={i}
                      className={`w-1 rounded-full transition-all duration-100 ${
                        audioPlayer.isPlaying
                          ? "bg-gradient-to-t from-emerald-500 to-teal-300 shadow-[0_0_8px_rgba(52,211,153,0.6)]"
                          : vad.isSpeaking || audioLevel > 0.05
                          ? "bg-gradient-to-t from-blue-500 to-cyan-300 shadow-[0_0_8px_rgba(56,189,248,0.6)]"
                          : "bg-slate-800"
                      }`}
                      style={{
                        height: `${Math.max(15, Math.min(100, Math.round(factor * activeLevel * 200 + 15)))}%`,
                      }}
                    />
                  );
                })}
              </div>

              {/* Liquid Glass Subtitle Strip */}
              <div className="px-3 py-1 rounded-xl bg-white/10 backdrop-blur-md border border-white/10 text-[11px] text-slate-200 font-medium truncate max-w-sm mx-auto shadow-2xs">
                {audioPlayer.isPlaying
                  ? "Chuyên viên AI đang nói..."
                  : socket.isThinking
                  ? "AI đang xử lý thông tin..."
                  : vad.isSpeaking || audioLevel > 0.05
                  ? "Đang ghi nhận giọng nói của bạn..."
                  : "Chuyên viên AI sẵn sàng trao đổi"}
              </div>
            </div>
          </div>

          {/* Prominent Action Controls in Liquid Glass Styling */}
          <div className="space-y-3">
            {/* Primary Action Button: "Kết thúc câu trả lời" */}
            <button
              type="button"
              onClick={handleDoneSpeaking}
              disabled={socket.status !== "CONNECTED" || isDoneSpeakingActive || audioPlayer.isPlaying}
              className={`w-full py-4 px-6 rounded-2xl font-extrabold text-sm transition-all duration-300 flex items-center justify-center gap-2.5 shadow-xl cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                isDoneSpeakingActive
                  ? "bg-emerald-600 text-white ring-4 ring-emerald-500/40 animate-pulse shadow-emerald-600/50"
                  : audioPlayer.isPlaying
                  ? "bg-slate-100 text-slate-400 border border-slate-200"
                  : "bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-[0_8px_24px_rgba(0,135,90,0.35)] hover:shadow-[0_12px_28px_rgba(0,135,90,0.5)] hover:scale-[1.01] active:scale-[0.99] ring-2 ring-emerald-400/40"
              }`}
              title="Báo cho AI biết bạn đã kết thúc câu trả lời"
            >
              {isDoneSpeakingActive ? (
                <>
                  <Sparkles className="w-5 h-5 text-emerald-200 animate-spin" />
                  <span>Đã thông báo AI • Đang đợi...</span>
                </>
              ) : audioPlayer.isPlaying ? (
                <>
                  <Volume2 className="w-5 h-5 text-slate-400 animate-bounce" />
                  <span>AI đang hỏi • Vui lòng lắng nghe</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-5 h-5 text-white" />
                  <span>Kết thúc câu trả lời [Space]</span>
                </>
              )}
            </button>

            {/* Secondary Controls Bar: Mic toggle & Volume level meter */}
            <div className="bg-white/80 backdrop-blur-2xl rounded-2xl border border-white/80 p-3.5 shadow-xs flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleMicToggle}
                disabled={socket.status !== "CONNECTED"}
                className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition flex items-center gap-2 cursor-pointer disabled:opacity-50 shadow-2xs ${
                  !isRecording
                    ? "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
                    : isMuted
                    ? "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
                    : "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                }`}
              >
                {!isRecording ? (
                  <>
                    <MicOff className="w-4 h-4 text-amber-600" />
                    <span>Bật micro</span>
                  </>
                ) : isMuted ? (
                  <>
                    <MicOff className="w-4 h-4 text-rose-600" />
                    <span>Mic tắt</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4 text-emerald-600" />
                    <span>Mic bật</span>
                  </>
                )}
              </button>

              {/* Dynamic Mic Level Meter */}
              <div className="flex-1 max-w-[140px] bg-slate-200/60 rounded-full h-2 overflow-hidden border border-slate-200/50">
                <div
                  className="bg-gradient-to-r from-emerald-500 to-teal-400 h-full transition-all duration-75 rounded-full"
                  style={{ width: `${Math.round(audioLevel * 100)}%` }}
                />
              </div>

              {/* Shortcut Tag */}
              <span className="text-[11px] text-slate-400 font-medium">
                Phím tắt: <kbd className="font-mono font-bold bg-white px-1.5 py-0.5 rounded text-slate-700 border border-slate-200 shadow-2xs">Space</kbd>
              </span>
            </div>

            {/* Text Input Fallback Bar (for candidates without mic or in quiet spaces) */}
            <form
              onSubmit={handleSendTextAnswer}
              className="bg-white/80 backdrop-blur-2xl rounded-2xl border border-white/80 p-3 shadow-xs space-y-2"
            >
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 px-0.5">
                <span className="flex items-center gap-1.5">
                  <Keyboard className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Hoặc nhập câu trả lời bằng văn bản</span>
                </span>
                <span className="text-[10px] text-slate-400">Nhấn Enter để gửi</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={textAnswer}
                  onChange={(e) => setTextAnswer(e.target.value)}
                  disabled={socket.status !== "CONNECTED" || audioPlayer.isPlaying || socket.isThinking}
                  placeholder={
                    audioPlayer.isPlaying
                      ? "Đang lắng nghe AI đặt câu hỏi..."
                      : socket.isThinking
                      ? "AI đang phân tích câu trả lời..."
                      : "Nhập câu trả lời của bạn tại đây..."
                  }
                  aria-label="Nhập câu trả lời bằng văn bản"
                  className="flex-1 px-3.5 py-2 text-xs bg-slate-50/90 border border-slate-200/80 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 text-slate-800 placeholder:text-slate-400 disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={
                    !textAnswer.trim() ||
                    socket.status !== "CONNECTED" ||
                    audioPlayer.isPlaying ||
                    socket.isThinking
                  }
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0 shadow-xs"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Gửi</span>
                </button>
              </div>
            </form>

            {/* Hybrid VAD Prompt: Candidate paused speaking */}
            {showDoneConfirmation && !audioPlayer.isPlaying && (
              <div className="p-3 bg-emerald-950/95 backdrop-blur-xl border border-emerald-500/50 rounded-2xl flex items-center justify-between gap-3 shadow-xl shadow-emerald-950/40 animate-in fade-in slide-in-from-bottom-2 duration-200">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                  <div className="text-xs text-emerald-100 truncate">
                    <span className="font-bold text-white">Bạn đã trả lời xong chưa?</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleConfirmDoneSpeaking}
                  className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-xl transition flex items-center gap-1.5 shrink-0 shadow-md cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Xác nhận [Space]</span>
                </button>
              </div>
            )}
          </div>

          {/* Quick Interview Tips */}
          <div className="bg-white/70 backdrop-blur-2xl rounded-3xl border border-white/80 p-5 text-xs text-slate-600 space-y-2.5 shadow-[0_8px_32px_rgba(0,135,90,0.04)] ring-1 ring-black/[0.02]">
            <div className="flex items-center gap-2 font-bold text-slate-800">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              <span>Bí quyết đạt điểm cao:</span>
            </div>
            <ul className="space-y-1.5 list-disc list-inside text-[11px] text-slate-500 leading-relaxed">
              <li>Bạn có thể dừng lại suy nghĩ thoải mái, hệ thống sẽ không tự ý ngắt lời bạn.</li>
              <li>Lắng nghe trọn vẹn câu hỏi của AI trước khi bắt đầu trả lời.</li>
              <li>Nhấn phím <b>[Space]</b> hoặc nút <b>&ldquo;Kết thúc câu trả lời&rdquo;</b> khi hoàn thành.</li>
              <li>Trình bày có cấu trúc rõ ràng, tập trung vào dẫn chứng và giải pháp cụ thể.</li>
            </ul>
          </div>
        </div>
      </main>

      {/* ------------------------------------------------------------------- */}
      {/* MODALS & OVERLAYS                                                   */}
      {/* ------------------------------------------------------------------- */}

      {/* 1. Modal: Tạm dừng & Rời phòng */}
      {showLeaveConfirm && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white/90 backdrop-blur-2xl rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-white/80 text-center space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto border border-amber-200">
              <Pause className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900">Tạm dừng buổi phỏng vấn?</h3>
              <p className="text-xs text-slate-500 leading-relaxed mt-1">
                Phiên phỏng vấn của bạn sẽ được giữ ở trạng thái <b>đang diễn ra (chưa nộp bài)</b>. Bạn có thể quay lại tiếp tục bất cứ lúc nào.
              </p>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowLeaveConfirm(false)}
                className="flex-1 py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Tiếp tục phỏng vấn
              </button>
              <button
                type="button"
                onClick={handleLeaveEarly}
                className="flex-1 py-2.5 px-3 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Rời khỏi phòng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Modal: Xác nhận Kết thúc & Nộp bài Chấm điểm */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white/90 backdrop-blur-2xl rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-white/80 text-center space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center mx-auto border border-rose-200">
              <PhoneOff className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900">Nộp bài & Chấm điểm?</h3>
              <p className="text-xs text-slate-500 leading-relaxed mt-1">
                AI sẽ tổng hợp các câu trả lời bạn đã thực hiện để <b>chấm điểm theo 5 tiêu chí Rubric</b> và xuất báo cáo đánh giá năng lực toàn diện.
              </p>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="flex-1 py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Tiếp tục phỏng vấn
              </button>
              <button
                type="button"
                onClick={handleCompleteSession}
                className="flex-1 py-2.5 px-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Xác nhận nộp bài
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Full-screen Loading Overlay: AI Evaluator at work */}
      {isEvaluating && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white/95 backdrop-blur-2xl rounded-3xl max-w-md w-full p-7 shadow-2xl border border-white/80 text-center space-y-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="relative w-16 h-16 mx-auto">
              <div className="absolute inset-0 rounded-full bg-emerald-600/10 animate-ping" />
              <div className="relative w-full h-full rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-lg">
                <Loader2 className="w-8 h-8 animate-spin text-white" />
              </div>
            </div>

            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                AI Evaluator Active
              </span>
              <h3 className="text-lg font-extrabold text-slate-900 mt-2.5">
                AI Đang Phân Tích & Chấm Điểm
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
                Hệ thống đang tổng hợp toàn bộ câu trả lời và đánh giá theo 5 tiêu chí Rubric chuẩn quốc tế. Quá trình này mất khoảng 5 - 10 giây.
              </p>
            </div>

            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200/80 text-left space-y-2.5 text-xs text-slate-600">
              <div className="flex items-center gap-2 text-emerald-700 font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Đã lưu đoạn hội thoại & phiên âm</span>
              </div>
              <div className="flex items-center gap-2 text-emerald-800 font-bold">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-600 shrink-0" />
                <span>Đang chấm điểm Rubric (Technical, STAR, Cultural...)</span>
              </div>
              <div className="flex items-center gap-2 text-slate-400">
                <Sparkles className="w-4 h-4 text-slate-300 shrink-0" />
                <span>Đang tạo khuyến nghị cải thiện & lộ trình phát triển</span>
              </div>
            </div>

            {evaluationTimeoutWarning && (
              <div className="pt-2 text-center space-y-2">
                <p className="text-[11px] text-amber-600">Quá trình đánh giá đang mất nhiều thời gian hơn dự kiến.</p>
                <Link
                  href={`/interview/${sessionId}/report`}
                  className="inline-flex items-center gap-1.5 text-xs text-emerald-700 font-bold underline hover:text-emerald-800"
                >
                  <span>Chuyển thẳng đến trang báo cáo</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. Session Completed Celebration / Report Modal */}
      {completedReport && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white/95 backdrop-blur-2xl rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-white/80 text-center space-y-5 animate-in fade-in zoom-in-95 duration-200">
            <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto shadow-xs">
              <Award className="w-8 h-8" />
            </div>

            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                Phỏng vấn Hoàn tất
              </span>
              <h3 className="text-xl font-extrabold text-slate-900 mt-2">
                Báo cáo Năng lực Đã Sẵn Sàng
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                AI đã phân tích câu trả lời của bạn theo 5 tiêu chí Rubric chuyên sâu.
              </p>
            </div>

            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200/80 grid grid-cols-2 gap-3 text-center">
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">Điểm tổng kết</span>
                <span className="text-2xl font-black text-slate-900">
                  {(() => {
                    const rawScore = completedReport.overall_score ?? socket.overallScore ?? 0;
                    const pct = rawScore <= 1 ? rawScore * 100 : rawScore;
                    return `${Math.round(pct)}/100`;
                  })()}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">Kết quả đánh giá</span>
                {(() => {
                  const vDisplay = formatVerdictDisplay(completedReport.verdict || socket.verdict);
                  return (
                    <span className={`text-sm font-extrabold block mt-1 ${vDisplay.colorClass}`}>
                      {vDisplay.label}
                    </span>
                  );
                })()}
              </div>
            </div>

            <button
              type="button"
              onClick={() => router.push(`/interview/${sessionId}/report`)}
              className="w-full py-3.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-bold transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/30 cursor-pointer"
            >
              <span>Xem báo cáo đánh giá chi tiết</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
