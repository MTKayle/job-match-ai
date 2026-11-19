"use client";

import React, { useState, useEffect, useRef, use, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getInterviewSessionApi } from "@/lib/api/interview";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { useAudioRecorder } from "@/hooks/useAudioRecorder";
import { useInterviewSocket } from "@/hooks/useInterviewSocket";
import { useVAD } from "@/hooks/useVAD";
import { InterviewSessionResponse, RubricEvaluationReport } from "@/types";

const STAGE_DISPLAY_NAMES: Record<string, string> = {
  INTRODUCTION: "1. Giới thiệu",
  CV_VERIFICATION: "2. Xác thực CV",
  ROLE_ALIGNMENT: "3. Mục tiêu vị trí",
  TECHNICAL_DEEP_DIVE: "4. Chuyên sâu kỹ thuật",
  SKILL_GAP_PROBING: "5. Khảo sát kỹ năng",
  PROBLEM_SOLVING: "6. Xử lý tình huống",
  BEHAVIORAL: "7. Câu hỏi hành vi (STAR)",
  CLOSING: "8. Tổng kết & Q&A",
  COMPLETED: "9. Hoàn thành",
};
import {
  Sparkles,
  Mic,
  MicOff,
  Send,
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
} from "lucide-react";

export default function LiveInterviewSessionPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const resolvedParams = use(params);
  const router = useRouter();
  const sessionId = resolvedParams.sessionId;

  const [session, setSession] = useState<InterviewSessionResponse | null>(null);
  const [token, setToken] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return sessionStorage.getItem(`session_token_${sessionId}`) || "";
    }
    return "";
  });
  const [loadingSession, setLoadingSession] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const [textInput, setTextInput] = useState("");
  const [timerSeconds, setTimerSeconds] = useState(0);

  // Modal & Action states
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false); // Tạm dừng / Rời phòng
  const [showExitConfirm, setShowExitConfirm] = useState(false); // Kết thúc & Chấm điểm
  const [isEvaluating, setIsEvaluating] = useState(false); // Đang chờ AI chấm điểm Rubric
  const [evaluationTimeoutWarning, setEvaluationTimeoutWarning] = useState(false);
  const [isDoneSpeakingSent, setIsDoneSpeakingSent] = useState(false);
  const [showDoneConfirmation, setShowDoneConfirmation] = useState(false); // Hybrid VAD: hiển thị thanh hỏi đã nói xong chưa
  const [completedReport, setCompletedReport] = useState<RubricEvaluationReport | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const doneSpeakingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const hasAutoStartedRef = useRef(false);
  const hasCandidateSpokenInTurnRef = useRef(false);
  // Ignore microphone-onset VAD control events until the interviewer has
  // actually delivered audio. Raw mic frames still flow to STT, so a candidate
  // who speaks early is not discarded.
  const hasReceivedAiAudioRef = useRef(false);

  // 1. Audio Player for 24kHz PCM from Gemini Live / EdgeTTS
  const audioPlayer = useAudioPlayer(24000);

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
    onAiResponseInterrupted: (responseId) => {
      audioPlayer.cancelResponse(responseId);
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

  // Stable references for VAD callbacks to prevent stale closures
  const isAudioPlayingRef = useRef(audioPlayer.isPlaying);
  const aiSpeechStartTimeRef = useRef<number>(0);
  const lastAiSpeechEndTimeRef = useRef<number>(0);
  const hasCandidateSpeechActiveRef = useRef<boolean>(false);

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

  // 3. Client-Side VAD for Speech Boundary Detection & Level 1 Barge-In with Acoustic Echo Suppression
  const vad = useVAD(
    {
      onSpeechStarted: useCallback((rms?: number) => {
        const now = Date.now();
        const currentRms = rms ?? 0;

        // Post-AI playback acoustic reverberation / echo suppression (500ms room tail window)
        const postAiDuration = now - lastAiSpeechEndTimeRef.current;
        if (lastAiSpeechEndTimeRef.current > 0 && postAiDuration < 500 && currentRms < 0.06) {
          console.log(
            `[VAD] Suppressed post-playback room echo (${postAiDuration}ms, RMS: ${currentRms.toFixed(3)}).`
          );
          hasCandidateSpeechActiveRef.current = false;
          return;
        }

        // Acoustic Echo Suppression: when AI audio is currently playing through speakers
        if (isAudioPlayingRef.current) {
          const aiDuration = now - aiSpeechStartTimeRef.current;

          // 1. Initial grace period to suppress speaker onset acoustic shock
          if (aiDuration < 800 && currentRms < 0.08) {
            console.log(
              `[VAD] Suppressed echo during AI playback grace window (${aiDuration}ms, RMS: ${currentRms.toFixed(3)}).`
            );
            hasCandidateSpeechActiveRef.current = false;
            return;
          }

          // 2. Speaker bleed vs intentional barge-in threshold (speaker bleed is typically < 0.055)
          if (currentRms < 0.06) {
            console.log(
              `[VAD] Suppressed echo: mic RMS (${currentRms.toFixed(3)}) below barge-in threshold (0.06).`
            );
            hasCandidateSpeechActiveRef.current = false;
            return;
          }

          // Confirmed intentional candidate barge-in: halt AI playback immediately and notify backend
          console.log(
            `[VAD] Confirmed candidate intentional barge-in (RMS: ${currentRms.toFixed(3)}) -> stopping AI playback.`
          );
          stopPlayerRef.current();
          sendInterruptRef.current("CANDIDATE_SPEECH_STARTED");
        }

        if (hasReceivedAiAudioRef.current || isAudioPlayingRef.current) {
          hasCandidateSpeechActiveRef.current = true;
          hasCandidateSpokenInTurnRef.current = true;
          // Hide confirmation prompt immediately if candidate speaks/resumes speaking
          setShowDoneConfirmation(false);
          sendSpeechStartedRef.current();
        } else {
          hasCandidateSpeechActiveRef.current = false;
          console.debug("[VAD] Ignoring microphone-onset SPEECH_STARTED before AI audio.");
        }
      }, []),

      onSpeechEnded: useCallback((reason?: "SILENCE" | "MAX_DURATION" | "MANUAL") => {
        if (!hasCandidateSpeechActiveRef.current && !hasCandidateSpokenInTurnRef.current) {
          // Suppressed echo event; ignore to avoid spurious CANDIDATE_SPEECH_ENDED signals
          return;
        }

        if (reason === "SILENCE") {
          // HYBRID VAD: Do NOT auto-finalize turn on silence!
          // Show subtle floating confirmation bar prompting candidate if they are finished.
          // If candidate resumes speaking, onSpeechStarted will hide it automatically.
          console.log("[VAD] 1.5s silence detected -> Showing confirmation prompt.");
          setShowDoneConfirmation(true);
          return;
        }

        // For MAX_DURATION or MANUAL (e.g. forced by user action):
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
        // Drop acoustic echo frames while AI is speaking unless intentional barge-in has been confirmed
        if (isAudioPlayingRef.current && !hasCandidateSpeechActiveRef.current) {
          return;
        }
        // Stream pre-speech flushed buffer and active speech frames to WebSocket
        sendAudioChunkRef.current(chunk);
      }, []),
    },
    {
      silenceDurationMs: 1500, // 1.5s silence threshold before prompting confirmation
      minSpeechDurationMs: 150,
      preSpeechBufferMs: 250,
      maxTurnDurationMs: 120000,
      energyThreshold: 0.035,
      zcrThreshold: 0.12,
    }
  );

  // 4. Audio Recorder for 16kHz PCM to feed to VAD
  const handleAudioChunk = useCallback(
    (chunk: ArrayBuffer) => {
      const int16 = new Int16Array(chunk);
      vad.processAudioChunk(int16);
    },
    [vad.processAudioChunk]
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

  // Strict unmount cleanup: runs ONLY once when navigating away from the page
  useEffect(() => {
    return () => {
      console.log("[LiveInterview] Page unmounting - releasing microphone, player, VAD, and socket.");
      vad.resetVAD();
      stopRecordingRef.current();
      stopPlayerRef.current();
      disconnectRef.current();
    };
  }, [vad.resetVAD]);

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

  const isDoneSpeakingActive = isDoneSpeakingSent && !audioPlayer.isPlaying;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    socket.sendText(textInput);
    setTextInput("");
  };

  // 1. Action: "Bật / Tắt / Mute micro"
  const handleMicToggle = () => {
    if (!isRecording) {
      startRecording();
    } else {
      toggleMute();
    }
  };

  // 2. Action: "Xác nhận nói xong" (Manual turn finalization override via Space or Button)
  const handleConfirmDoneSpeaking = useCallback(() => {
    if (socket.status !== "CONNECTED") return;
    if (audioPlayer.isPlaying) return; // Không nộp lượt trong lúc AI đang nói

    console.log("[VoiceInterview] Candidate confirmed turn completion (Space/Button).");
    setShowDoneConfirmation(false);
    hasCandidateSpeechActiveRef.current = false;
    hasCandidateSpokenInTurnRef.current = false;

    sendSpeechEndedRef.current();
    vad.resetVAD();

    setIsDoneSpeakingSent(true);
    if (doneSpeakingTimeoutRef.current) clearTimeout(doneSpeakingTimeoutRef.current);
    doneSpeakingTimeoutRef.current = setTimeout(() => {
      setIsDoneSpeakingSent(false);
    }, 2500);
  }, [socket.status, audioPlayer.isPlaying, vad]);

  const handleDoneSpeaking = () => {
    handleConfirmDoneSpeaking();
  };

  // 3. Global Keyboard Listener: Phím Space để xác nhận nói xong
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        const target = e.target as HTMLElement | null;
        // Bỏ qua nếu ứng viên đang gõ văn bản trong ô input/textarea
        if (
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable)
        ) {
          return;
        }

        if (socket.status === "CONNECTED" && !audioPlayer.isPlaying) {
          e.preventDefault(); // Ngăn trình duyệt cuộn trang
          handleConfirmDoneSpeaking();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [socket.status, audioPlayer.isPlaying, handleConfirmDoneSpeaking]);

  // 2. Action: "Tạm dừng & Rời phòng" (Early leave without completing)
  const handleLeaveEarly = () => {
    setShowLeaveConfirm(false);
    stopRecording();
    audioPlayer.stopImmediately();
    socket.disconnect();
    router.push("/interview");
  };

  // 3. Action: "Nộp bài & Chấm điểm" (End Interview & Rubric Evaluation)
  const handleCompleteSession = () => {
    setShowExitConfirm(false);
    setIsEvaluating(true);
    stopRecording();
    audioPlayer.stopImmediately();
    socket.sendComplete();
  };

  if (loadingSession) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center py-20 text-slate-500 text-xs gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-zinc-900" />
        <span className="text-sm font-semibold text-slate-700">Đang chuẩn bị phòng phỏng vấn trực tiếp...</span>
      </div>
    );
  }

  if (sessionError || !session) {
    return (
      <div className="max-w-md mx-auto my-20 p-6 bg-white rounded-2xl border border-red-200 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-slate-900">Không thể kết nối phòng phỏng vấn</h2>
        <p className="text-xs text-slate-500">{sessionError}</p>
        <Link
          href="/interview/new"
          className="inline-flex items-center gap-2 px-4 py-2 bg-zinc-900 text-white rounded-xl text-xs font-bold hover:bg-black transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Tạo phiên phỏng vấn mới</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 w-full flex-1 flex flex-col min-h-[calc(100vh-5rem)]">
      {/* Top Header Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowLeaveConfirm(true)}
            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 transition cursor-pointer"
            title="Tạm dừng & Rời phòng"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-900">
                AI Mock Interview
              </span>
              <span className="flex items-center gap-1.5 px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>
                  {socket.status === "CONNECTED"
                    ? (session.voice_provider || session.voiceProvider || "LIVE_S2S")
                    : socket.status === "CONNECTING"
                    ? "CONNECTING"
                    : socket.status}
                </span>
              </span>
              {/* 9-Canonical Stage Badge */}
              <span className="text-[10px] bg-zinc-900 text-white px-2.5 py-0.5 rounded-full font-bold shadow-2xs">
                {STAGE_DISPLAY_NAMES[socket.currentState] || socket.currentState || "1. Giới thiệu"}
              </span>
              <span className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-semibold border border-slate-200">
                {session.mode}
              </span>
            </div>
            <h1 className="text-base font-bold text-slate-900 mt-0.5">
              Phiên phỏng vấn luyện tập • ID: <span className="font-mono text-xs text-slate-500">{sessionId.slice(0, 8)}...</span>
            </h1>
            {socket.currentObjective && (
              <p className="text-[11px] text-zinc-500 mt-0.5 flex items-center gap-1.5">
                <span className="font-bold text-zinc-700">Mục tiêu hiện tại:</span>
                <span>{socket.currentObjective}</span>
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 rounded-xl text-xs font-semibold text-slate-700">
            <Clock className="w-4 h-4 text-slate-500" />
            <span>{formatTimer(timerSeconds)}</span>
          </div>

          <button
            type="button"
            onClick={() => setShowExitConfirm(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl text-xs font-bold transition cursor-pointer"
            title="Nộp bài và nhận đánh giá Rubric"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            <span>Kết thúc</span>
          </button>
        </div>
      </div>

      {/* Main Interview Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1 items-start">
        {/* LEFT COLUMN: Visualizer Stage & Voice Controls (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-slate-950 text-white rounded-3xl p-6 shadow-xl border border-slate-800 text-center relative overflow-hidden">
            {/* Ambient Voice Aura */}
            <div
              className="absolute inset-0 bg-radial from-zinc-700/20 via-transparent to-transparent pointer-events-none transition-transform duration-300"
              style={{
                transform: `scale(${1 + audioPlayer.audioLevel * 0.4 + audioLevel * 0.4})`,
              }}
            />

            {/* AI Avatar Orb */}
            <div className="relative w-32 h-32 mx-auto mb-4 mt-2">
              <div
                className={`absolute inset-0 rounded-full blur-xl transition-all duration-200 ${
                  audioPlayer.isPlaying
                    ? "bg-emerald-500/20"
                    : socket.isThinking
                    ? "bg-amber-500/25 animate-pulse"
                    : "bg-emerald-500/10"
                }`}
                style={{
                  transform: `scale(${1 + audioPlayer.audioLevel * 0.8})`,
                  opacity: audioPlayer.isPlaying ? 0.8 : socket.isThinking ? 0.7 : 0.2,
                }}
              />
              <div className="relative w-full h-full rounded-full bg-gradient-to-tr from-slate-900 via-zinc-900 to-black flex items-center justify-center text-white font-extrabold text-3xl shadow-2xl border-2 border-white/20">
                <Bot className="w-12 h-12 text-zinc-200" />
              </div>
            </div>

            <h2 className="font-bold text-base text-white">Chuyên viên Phỏng vấn AI</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {session.voice_provider === "CASCADED" || session.voice_provider === "PIPELINE" || session.voiceProvider === "CASCADED" || session.voiceProvider === "PIPELINE"
                ? "Cascaded Voice (Pipeline STT + Gemini + Edge TTS)"
                : "Gemini 3.8 Live Speech-to-Speech"}
            </p>

            <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-center">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                  audioPlayer.isPlaying
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 animate-pulse"
                    : socket.isThinking
                    ? "bg-amber-500/20 text-amber-300 border border-amber-500/30 animate-pulse"
                    : vad.isSpeaking || (isRecording && audioLevel > 0.05)
                    ? "bg-blue-500/20 text-blue-300 border border-blue-500/30"
                    : "bg-white/10 text-slate-300 border border-white/10"
                }`}
              >
                {audioPlayer.isPlaying ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5 animate-bounce" />
                    <span>AI đang nói...</span>
                  </>
                ) : socket.isThinking ? (
                  <>
                    <Sparkles className="w-3.5 h-3.5 animate-spin text-amber-400" />
                    <span>AI đang suy nghĩ...</span>
                  </>
                ) : vad.isSpeaking || (isRecording && audioLevel > 0.05) ? (
                  <>
                    <Radio className="w-3.5 h-3.5 animate-pulse text-blue-400" />
                    <span>Đang lắng nghe câu trả lời...</span>
                  </>
                ) : (
                  <>
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    <span>Sẵn sàng trao đổi</span>
                  </>
                )}
              </span>
            </div>

            {/* Candidate Voice Controls */}
            <div className="mt-6 pt-4 border-t border-slate-800/80 space-y-3">
              <div className="flex items-center justify-center gap-3">
                {/* 1. Mute / Unmute / Start Mic Button */}
                <button
                  type="button"
                  onClick={handleMicToggle}
                  disabled={socket.status !== "CONNECTED"}
                  className={`px-4 py-3 rounded-2xl border transition flex items-center justify-center gap-2 text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    !isRecording
                      ? "bg-amber-500/20 text-amber-300 border-amber-500/50 hover:bg-amber-500/30 ring-2 ring-amber-500/30"
                      : isMuted
                      ? "bg-red-500/20 text-red-300 border-red-500/50 hover:bg-red-500/30 ring-2 ring-red-500/30"
                      : "bg-white/10 text-white border-white/20 hover:bg-white/20"
                  }`}
                  title={
                    !isRecording
                      ? "Bấm để bật micro và bắt đầu ghi âm"
                      : isMuted
                      ? "Bấm để mở lại micro"
                      : "Bấm để tắt micro tạm thời"
                  }
                >
                  {!isRecording ? (
                    <>
                      <MicOff className="w-4 h-4 text-amber-400" />
                      <span>Bật micro</span>
                    </>
                  ) : isMuted ? (
                    <>
                      <MicOff className="w-4 h-4 text-red-400" />
                      <span>Đã tắt mic</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4 text-emerald-400" />
                      <span>Micro đang bật</span>
                    </>
                  )}
                </button>

                {/* 2. Done Speaking Button */}
                <button
                  type="button"
                  onClick={handleDoneSpeaking}
                  disabled={socket.status !== "CONNECTED" || isDoneSpeakingActive || audioPlayer.isPlaying}
                  className={`px-4 py-3 rounded-2xl border text-xs font-bold transition flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    isDoneSpeakingActive
                      ? "bg-emerald-500/25 text-emerald-300 border-emerald-500/50 ring-2 ring-emerald-500/30"
                      : "bg-zinc-800 hover:bg-zinc-700 text-white border-zinc-700"
                  }`}
                  title="Báo cho AI biết bạn đã kết thúc câu trả lời"
                >
                  {isDoneSpeakingActive ? (
                    <>
                      <Sparkles className="w-4 h-4 text-emerald-400 animate-spin" />
                      <span>Đã báo AI • Đang đợi...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span>Tôi đã nói xong</span>
                    </>
                  )}
                </button>
              </div>

              {/* Dynamic Mic Level Bar */}
              <div className="w-full bg-white/5 rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-emerald-400 h-full transition-all duration-100 rounded-full"
                  style={{ width: `${Math.round(audioLevel * 100)}%` }}
                />
              </div>

              {/* Dòng hướng dẫn phím Space xác nhận trả lời xong */}
              <p className="text-[11px] text-center text-slate-400 flex items-center justify-center gap-1.5 pt-0.5 select-none">
                <span>💡 Nhấn phím</span>
                <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-slate-800 text-amber-300 border border-slate-700 rounded shadow-sm">
                  Space
                </kbd>
                <span>hoặc nút trên khi bạn đã trả lời xong</span>
              </p>

              {/* Thanh xác nhận nhỏ gọn khi phát hiện ngừng nói 1.5s (Hybrid VAD) */}
              {showDoneConfirmation && !audioPlayer.isPlaying && (
                <div className="p-2.5 bg-emerald-950/90 border border-emerald-500/60 rounded-2xl flex items-center justify-between gap-3 shadow-lg shadow-emerald-950/50 animate-in fade-in slide-in-from-bottom-2 duration-200">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="relative flex h-2 w-2 shrink-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                    </span>
                    <div className="text-xs text-emerald-200 truncate">
                      <span className="font-semibold text-white">Bạn đã trả lời xong chưa?</span>
                      <span className="hidden sm:inline text-[11px] text-emerald-300/80 ml-1.5">
                        (Nói tiếp để bổ sung hoặc nhấn Space)
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleConfirmDoneSpeaking}
                    className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-xl transition flex items-center gap-1.5 shrink-0 shadow-sm cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Nói xong [Space]</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Tips Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 text-xs text-slate-600 space-y-2">
            <div className="flex items-center gap-1.5 font-bold text-slate-800">
              <Sparkles className="w-4 h-4 text-zinc-900" />
              <span>Mẹo phỏng vấn giọng nói:</span>
            </div>
            <ul className="space-y-1 list-disc list-inside text-[11px] text-slate-500">
              <li>Bạn có thể dừng lại suy nghĩ thoải mái, hệ thống sẽ không tự ý ngắt lời bạn.</li>
              <li>Nhấn phím <b>[Space]</b> hoặc nút <b>&ldquo;Tôi đã nói xong&rdquo;</b> khi hoàn thành câu trả lời.</li>
              <li>Bạn có thể nói chen ngang tự nhiên, AI sẽ tự động dừng câu hỏi.</li>
              <li>Nếu micro bị ồn, bạn có thể gõ trực tiếp ở khung chat bên phải.</li>
            </ul>
          </div>
        </div>

        {/* RIGHT COLUMN: Real-time Transcript & Chat Feed (7 cols) */}
        <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 shadow-sm flex flex-col h-[650px] overflow-hidden">
          {/* Transcript Feed Header */}
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-zinc-900" />
              <h3 className="font-bold text-xs uppercase tracking-wider text-slate-800">
                Phiên âm & Trao đổi Trực tiếp
              </h3>
            </div>
            <span className="text-[11px] text-slate-500 font-medium">
              {socket.messages.length} lượt tương tác
            </span>
          </div>

          {/* Messages Scroll Area */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4 custom-scrollbar bg-slate-50/30">
            {socket.status === "ERROR" || socket.status === "DISCONNECTED" ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-500 space-y-3">
                <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800">Không thể kết nối với chuyên viên AI</p>
                  <p className="text-[11px] text-red-500 mt-0.5">{socket.lastError || "Mất kết nối với máy chủ phỏng vấn."}</p>
                </div>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="px-4 py-2 bg-zinc-900 hover:bg-black text-white text-xs font-bold rounded-xl transition cursor-pointer"
                >
                  Tải lại phòng phỏng vấn
                </button>
              </div>
            ) : !token && !loadingSession ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-500 space-y-3">
                <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800">Không tìm thấy mã xác thực phiên phỏng vấn</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Phiên phỏng vấn này có thể đã hết hạn hoặc bạn chưa được cấp token kết nối.</p>
                </div>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="px-4 py-2 bg-zinc-900 hover:bg-black text-white text-xs font-bold rounded-xl transition cursor-pointer"
                >
                  Tải lại phòng phỏng vấn
                </button>
              </div>
            ) : socket.messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin mb-2 text-zinc-900" />
                <p className="text-xs font-medium text-slate-600">Đang chờ AI mở lời chào phỏng vấn...</p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Đảm bảo loa hoặc tai nghe của bạn đã bật để nghe câu hỏi.
                </p>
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
                      <div className="w-7 h-7 rounded-full bg-zinc-900 text-white flex items-center justify-center shrink-0 text-xs font-bold shadow-xs">
                        AI
                      </div>
                    )}
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed shadow-2xs ${
                        isAi
                          ? "bg-white border border-slate-200/90 text-slate-800"
                          : "bg-zinc-900 text-white"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className={`text-[10px] font-bold ${isAi ? "text-zinc-900" : "text-zinc-300"}`}>
                          {isAi ? "Phỏng vấn viên AI" : "Bạn"}
                        </span>
                        <span className={`text-[9px] ${isAi ? "text-slate-400" : "text-zinc-400"}`}>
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
            {socket.currentCandidateStream && (
              <div className="flex items-start gap-2.5 justify-end">
                <div className="max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed bg-zinc-800 text-zinc-100 border border-zinc-700 shadow-2xs">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[10px] font-bold text-zinc-400 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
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
            {socket.isThinking && !socket.currentAiStream && (
              <div className="flex items-start gap-2.5 justify-start animate-pulse">
                <div className="w-7 h-7 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0 text-xs font-bold shadow-xs">
                  <Sparkles className="w-3.5 h-3.5 animate-spin text-white" />
                </div>
                <div className="rounded-2xl px-4 py-2.5 text-xs bg-amber-50 border border-amber-200 text-amber-900 flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" />
                  <span className="font-medium">AI đang suy nghĩ câu trả lời...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Fallback Text Input Bar */}
          <form
            onSubmit={handleSendText}
            className="p-3 border-t border-slate-200 bg-white flex items-center gap-2"
          >
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Nhập câu trả lời bằng văn bản nếu không dùng micro..."
              className="flex-1 px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900 transition text-slate-800"
            />
            <button
              type="submit"
              disabled={!textInput.trim() || socket.status !== "CONNECTED"}
              className="p-2 bg-zinc-900 hover:bg-black text-white rounded-xl transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              title="Gửi câu trả lời văn bản"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>

      {/* 1. Modal: Tạm dừng & Rời phòng (Early leave without finishing) */}
      {showLeaveConfirm && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 text-center space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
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
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 text-center space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-full bg-red-100 text-red-700 flex items-center justify-center mx-auto">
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
                className="flex-1 py-2.5 px-3 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Xác nhận nộp bài
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Full-screen Loading Overlay: AI Evaluator at work */}
      {isEvaluating && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-7 shadow-2xl border border-slate-100 text-center space-y-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="relative w-16 h-16 mx-auto">
              <div className="absolute inset-0 rounded-full bg-zinc-900/10 animate-ping" />
              <div className="relative w-full h-full rounded-2xl bg-zinc-900 text-white flex items-center justify-center shadow-lg">
                <Loader2 className="w-8 h-8 animate-spin text-white" />
              </div>
            </div>

            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-900 bg-slate-100 px-3 py-1 rounded-full border border-slate-200">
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
              <div className="flex items-center gap-2 text-zinc-900 font-bold">
                <Loader2 className="w-4 h-4 animate-spin text-zinc-900 shrink-0" />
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
                  className="inline-flex items-center gap-1.5 text-xs text-zinc-900 font-bold underline hover:text-black"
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
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-100 text-center space-y-5 animate-in fade-in zoom-in-95 duration-200">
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
                  {Math.round((completedReport.overall_score || (socket.overallScore ?? 0)) * 100)}/100
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">Kết quả đánh giá</span>
                <span className="text-sm font-extrabold text-emerald-700 block mt-1">
                  {completedReport.verdict || socket.verdict || "HIRE"}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => router.push(`/interview/${sessionId}/report`)}
              className="w-full py-3.5 px-4 bg-zinc-900 hover:bg-black text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 shadow-lg cursor-pointer"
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
