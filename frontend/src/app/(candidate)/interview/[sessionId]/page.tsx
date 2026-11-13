"use client";

import React, { useState, useEffect, useRef, use } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getInterviewSessionApi } from "@/lib/api/interview";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { useAudioRecorder } from "@/hooks/useAudioRecorder";
import { useInterviewSocket } from "@/hooks/useInterviewSocket";
import { InterviewSessionResponse, RubricEvaluationReport } from "@/types";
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
  const [token, setToken] = useState<string>("");
  const [loadingSession, setLoadingSession] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const [textInput, setTextInput] = useState("");
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [completedReport, setCompletedReport] = useState<RubricEvaluationReport | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // 1. Audio Player for 24kHz PCM from Gemini Live
  const audioPlayer = useAudioPlayer(24000);

  // 2. Audio Recorder for 16kHz PCM to send to Gemini Live
  const audioRecorder = useAudioRecorder({
    onAudioChunk: (chunk) => {
      socket.sendAudioChunk(chunk);
    },
    targetSampleRate: 16000,
  });

  // 3. WebSocket Connection
  const socket = useInterviewSocket({
    sessionId,
    token,
    enabled: Boolean(token),
    onAiAudioChunk: (chunk) => {
      audioPlayer.queueAudioChunk(chunk);
    },
    onInterrupt: () => {
      audioPlayer.stopImmediately();
    },
    onSessionCompleted: (report) => {
      audioRecorder.stopRecording();
      audioPlayer.stopImmediately();
      if (report) {
        setCompletedReport(report);
      }
    },
    onError: (err) => {
      console.warn("WebSocket error:", err);
    },
  });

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
        setToken(resolvedToken);
        setLoadingSession(false);
      })
      .catch((err) => {
        console.error("Failed to load interview session:", err);
        setSessionError("Không tìm thấy phiên phỏng vấn hoặc phiên đã kết thúc.");
        setLoadingSession(false);
      });
  }, [sessionId]);

  // Auto-start microphone once connected in VOICE mode
  useEffect(() => {
    if (
      socket.status === "CONNECTED" &&
      session?.mode === "VOICE" &&
      !audioRecorder.isRecording
    ) {
      audioRecorder.startRecording();
    }
  }, [socket.status, session?.mode, audioRecorder]);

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

  const handleCompleteSession = () => {
    setShowExitConfirm(false);
    audioRecorder.stopRecording();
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
          <Link
            href="/interview"
            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 transition"
            title="Về danh sách"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-900">
                AI Mock Interview
              </span>
              <span className="flex items-center gap-1.5 px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>
                  {socket.status === "CONNECTED"
                    ? "LIVE S2S"
                    : socket.status === "CONNECTING"
                    ? "CONNECTING"
                    : socket.status}
                </span>
              </span>
              <span className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-semibold border border-slate-200">
                {session.mode}
              </span>
            </div>
            <h1 className="text-base font-bold text-slate-900 mt-0.5">
              Phiên phỏng vấn luyện tập • ID: <span className="font-mono text-xs text-slate-500">{sessionId.slice(0, 8)}...</span>
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 rounded-xl text-xs font-semibold text-slate-700">
            <Clock className="w-4 h-4 text-slate-500" />
            <span>{formatTimer(timerSeconds)}</span>
          </div>

          <button
            onClick={() => setShowExitConfirm(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl text-xs font-bold transition cursor-pointer"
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
                transform: `scale(${1 + audioPlayer.audioLevel * 0.4 + audioRecorder.audioLevel * 0.4})`,
              }}
            />

            {/* AI Avatar Orb */}
            <div className="relative w-32 h-32 mx-auto mb-4 mt-2">
              <div
                className="absolute inset-0 rounded-full bg-emerald-500/20 blur-xl transition-all duration-200"
                style={{
                  transform: `scale(${1 + audioPlayer.audioLevel * 0.8})`,
                  opacity: audioPlayer.isPlaying ? 0.8 : 0.2,
                }}
              />
              <div className="relative w-full h-full rounded-full bg-gradient-to-tr from-slate-900 via-zinc-900 to-black flex items-center justify-center text-white font-extrabold text-3xl shadow-2xl border-2 border-white/20">
                <Bot className="w-12 h-12 text-zinc-200" />
              </div>
            </div>

            <h2 className="font-bold text-base text-white">Chuyên viên Phỏng vấn AI</h2>
            <p className="text-xs text-slate-400 mt-0.5">Gemini 3.8 Live Speech-to-Speech</p>

            <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-center">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                  audioPlayer.isPlaying
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 animate-pulse"
                    : audioRecorder.isRecording && audioRecorder.audioLevel > 0.05
                    ? "bg-blue-500/20 text-blue-300 border border-blue-500/30"
                    : "bg-white/10 text-slate-300 border border-white/10"
                }`}
              >
                {audioPlayer.isPlaying ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5 animate-bounce" />
                    <span>AI đang nói...</span>
                  </>
                ) : audioRecorder.isRecording && audioRecorder.audioLevel > 0.05 ? (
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
                <button
                  onClick={audioRecorder.toggleMute}
                  disabled={!audioRecorder.isRecording}
                  className={`p-3 rounded-2xl border transition flex items-center justify-center gap-2 text-xs font-bold ${
                    audioRecorder.isMuted
                      ? "bg-red-500/20 text-red-300 border-red-500/40 hover:bg-red-500/30"
                      : "bg-white/10 text-white border-white/20 hover:bg-white/20"
                  }`}
                  title={audioRecorder.isMuted ? "Bật micro" : "Tắt micro tạm thời"}
                >
                  {audioRecorder.isMuted ? <MicOff className="w-4 h-4 text-red-400" /> : <Mic className="w-4 h-4 text-emerald-400" />}
                  <span>{audioRecorder.isMuted ? "Đã tắt mic" : "Micro đang bật"}</span>
                </button>

                <button
                  onClick={() => socket.sendAudioStreamEnd()}
                  disabled={socket.status !== "CONNECTED"}
                  className="px-4 py-3 bg-zinc-800 hover:bg-zinc-700 text-white rounded-2xl border border-zinc-700 text-xs font-bold transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  title="Báo cho AI biết bạn đã kết thúc câu trả lời"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Tôi đã nói xong</span>
                </button>
              </div>

              {/* Dynamic Mic Level Bar */}
              <div className="w-full bg-white/5 rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-emerald-400 h-full transition-all duration-100 rounded-full"
                  style={{ width: `${Math.round(audioRecorder.audioLevel * 100)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Tips Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 text-xs text-slate-600 space-y-2">
            <div className="flex items-center gap-1.5 font-bold text-slate-800">
              <Sparkles className="w-4 h-4 text-zinc-900" />
              <span>Mẹo phỏng vấn giọng nói:</span>
            </div>
            <ul className="space-y-1 list-disc list-inside text-[11px] text-slate-500">
              <li>Bạn có thể nói chen ngang tự nhiên, AI sẽ tự động dừng câu hỏi.</li>
              <li>Nhấn nút <b>&ldquo;Tôi đã nói xong&rdquo;</b> nếu muốn AI phản hồi nhanh hơn.</li>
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
            {socket.messages.length === 0 ? (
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

      {/* Confirmation Modal: End Interview Early */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="font-bold text-base text-slate-900">Kết thúc buổi phỏng vấn?</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              AI sẽ tổng hợp các câu trả lời bạn đã hoàn thành để chấm điểm theo 5 tiêu chí Rubric và xuất báo cáo đánh giá.
            </p>
            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={() => setShowExitConfirm(false)}
                className="flex-1 py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition"
              >
                Tiếp tục phỏng vấn
              </button>
              <button
                onClick={handleCompleteSession}
                className="flex-1 py-2 px-3 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition"
              >
                Xác nhận kết thúc
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Session Completed Celebration / Report Modal */}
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
