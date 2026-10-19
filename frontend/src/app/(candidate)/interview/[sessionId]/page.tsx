"use client";

import React, { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { getInterviewSession, submitInterviewAnswer } from "@/lib/api-mock";
import { InterviewSession, InterviewQuestion, InterviewAnswerFeedback } from "@/types";
import {
  Sparkles,
  Mic,
  MicOff,
  Send,
  HelpCircle,
  Clock,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Lightbulb,
  Award,
  Loader2,
  MessageSquare,
  Volume2
} from "lucide-react";

export default function LiveInterviewSessionPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const resolvedParams = use(params);
  const router = useRouter();
  const sessionId = resolvedParams.sessionId;

  const [session, setSession] = useState<InterviewSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [answerText, setAnswerText] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [currentFeedback, setCurrentFeedback] = useState<InterviewAnswerFeedback | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);

  useEffect(() => {
    getInterviewSession(sessionId).then((data) => {
      setSession(data);
      setLoading(false);
    });
  }, [sessionId]);

  // Timer simulation
  useEffect(() => {
    const timer = setInterval(() => {
      setTimerSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const currentQIndex = session?.currentQuestionIndex ?? 0;
  const currentQuestion: InterviewQuestion | undefined = session?.questions[currentQIndex];

  // Quick Demo Answers for instant evaluation during presentation
  const demoAnswers: Record<string, string> = {
    "q-1": "Tại TechNova, tôi nhận thấy bundle kích thước lớn làm FCP chậm tới 2.4s. Tôi đã tái cấu trúc trang bằng Next.js App Router, chuyển các widget nặng sang Server Components để giảm tải JavaScript về Client. Tiếp đó tôi áp dụng next/image với priority hợp lý và lazy-load các module phụ bằng dynamic import. Kết quả sau 2 sprint, chỉ số FCP giảm xuống 1.1s và điểm Lighthouse Performance tăng từ 64 lên 94/100.",
    "q-2": "Zustand phù hợp nhất để quản lý Client State cục bộ và toàn cục như: theme, user authentication tokens, trạng thái mở modal hay giỏ hàng tạm. Trong khi đó, TanStack Query là giải pháp tiêu chuẩn cho Server State: nó xử lý caching dữ liệu API, tự động làm mới (revalidation), hủy request trùng lặp và phân trang mượt mà.",
    "q-3": "Để tối ưu Docker image cho Next.js production, tôi sử dụng Multi-stage build gồm 3 stage: deps (chỉ cài dependencies), builder (chạy next build) và runner (chỉ copy các tệp cần thiết từ thư mục standalone và public). Bằng cách bật output: 'standalone' trong next.config.js, dung lượng image giảm đáng kể từ hơn 1GB xuống dưới 140MB, tăng tốc độ pull và khởi động container.",
    "q-4": "Khi đồng nghiệp muốn dùng Redux Saga trong khi dự án chủ yếu là CRUD REST API, tôi đã chủ động tổ chức buổi trao đổi ngắn để phân tích chi phí bảo trì và bundle size. Tôi chuẩn bị một bản Proof-of-Concept nhỏ chứng minh TanStack Query giải quyết trọn vẹn yêu cầu với ít hơn 60% dòng mã. Đồng nghiệp và Team Lead đã đồng thuận chuyển đổi và dự án hoàn thành sớm 3 ngày.",
  };

  const handleFillDemo = () => {
    if (currentQuestion) {
      const sample = demoAnswers[currentQuestion.id] || "Tôi sẽ áp dụng kiến thức chuyên môn và phương pháp giải quyết vấn đề bài bản để tối ưu hệ thống.";
      setAnswerText(sample);
    }
  };

  const handleToggleMic = () => {
    if (!isRecording) {
      setIsRecording(true);
      // Simulate speech-to-text typing
      const textToSimulate = demoAnswers[currentQuestion?.id || "q-1"] || "Đang nhận diện giọng nói từ microphone...";
      let i = 0;
      setAnswerText("");
      const interval = setInterval(() => {
        i += 8;
        setAnswerText(textToSimulate.slice(0, i));
        if (i >= textToSimulate.length) {
          clearInterval(interval);
          setIsRecording(false);
        }
      }, 150);
    } else {
      setIsRecording(false);
    }
  };

  const handleSubmitAnswer = async () => {
    if (!answerText.trim() || !currentQuestion || evaluating) return;
    setEvaluating(true);

    try {
      const res = await submitInterviewAnswer(sessionId, currentQuestion.id, answerText);
      setCurrentFeedback(res.feedback);
      setSession(res.session);
    } catch (err) {
      console.error(err);
    } finally {
      setEvaluating(false);
    }
  };

  const handleNextQuestion = () => {
    setCurrentFeedback(null);
    setAnswerText("");
    setShowHint(false);

    if (session && session.status === "completed") {
      router.push(`/interview/${sessionId}/report`);
    }
  };

  if (loading || !session) {
    return (
      <div className="flex-1 flex items-center justify-center py-20 text-slate-500 text-xs gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
        <span>Đang kết nối vào phòng phỏng vấn thích ứng...</span>
      </div>
    );
  }

  const isCompleted = session.status === "completed" && !currentFeedback;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 w-full flex-1 flex flex-col">
      {/* Session Top Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#009951]">
              Phòng Phỏng vấn Trực tiếp JobMatch
            </span>
            <span className="px-1.5 py-0.5 bg-red-600 text-white text-[9px] font-black rounded-full uppercase tracking-wider animate-pulse shadow-xs">
              MOCK
            </span>
          </div>
          <h1 className="text-base sm:text-lg font-bold text-slate-900 mt-0.5">
            {session.jobTitle} • <span className="text-slate-600 font-medium">{session.company}</span>
          </h1>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 rounded-xl text-xs font-semibold text-slate-700">
            <Clock className="w-4 h-4 text-slate-500" />
            <span>Thời gian: {formatTimer(timerSeconds)}</span>
          </div>

          <div className="text-xs font-bold px-3 py-1.5 bg-emerald-50 text-emerald-800 rounded-xl border border-emerald-200">
            Câu {Math.min(currentQIndex + 1, session.questions.length)} / {session.questions.length}
          </div>
        </div>
      </div>

      {/* Main Question & Simulation Area */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1 items-start">
        {/* Left Column: AI Interviewer Interactive Box (4 cols) */}
        <div className="lg:col-span-4 bg-slate-900 rounded-3xl p-5 sm:p-6 text-white text-center shadow-lg border border-slate-800 relative lg:sticky lg:top-24">
          <div className="relative w-28 h-28 mx-auto mb-4">
            <div
              className={`absolute inset-0 rounded-full blur-xl transition-all duration-500 ${
                evaluating
                  ? "bg-teal-500/50 animate-pulse"
                  : isRecording
                  ? "bg-emerald-500/50 animate-ping"
                  : "bg-emerald-500/30"
              }`}
            />
            <div className="relative w-full h-full rounded-full bg-gradient-to-tr from-emerald-600 via-teal-600 to-emerald-800 flex items-center justify-center text-white font-black text-3xl shadow-xl border-2 border-white/20">
              AI
            </div>
          </div>

          <h2 className="font-bold text-base">Chuyên viên Phỏng vấn AI</h2>
          <p className="text-xs text-slate-400 mt-0.5">Mô hình Đánh giá Năng lực Phỏng vấn</p>

          <div className="mt-4 pt-4 border-t border-slate-800/80">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                evaluating
                  ? "bg-teal-500/20 text-teal-300 border border-teal-400/30"
                  : isRecording
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 animate-pulse"
                  : "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30"
              }`}
            >
              {evaluating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>AI đang chấm điểm & phân tích...</span>
                </>
              ) : isRecording ? (
                <>
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Đang lắng nghe câu trả lời...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Đang chờ câu trả lời của bạn</span>
                </>
              )}
            </span>
          </div>

          <div className="mt-6 text-left bg-slate-800/60 rounded-2xl p-3.5 text-xs text-slate-300 border border-slate-700/50">
            <span className="font-semibold text-amber-400 block mb-1 flex items-center gap-1">
              <Lightbulb className="w-3.5 h-3.5" /> Lời khuyên khi trả lời:
            </span>
            <p className="text-[11px] leading-relaxed text-slate-400">
              Cố gắng nêu bối cảnh dự án cụ thể và cách bạn khắc phục các điểm thiếu sót (Skill Gap). Trả lời trên 50 từ để AI đánh giá đầy đủ nhất.
            </p>
          </div>
        </div>

        {/* Right Column: Question Content, Answer Input & Instant Feedback (8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          {currentQuestion && !isCompleted && (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm space-y-6">
              {/* Question Header */}
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 rounded-lg text-xs font-bold">
                    Câu hỏi #{currentQuestion.questionNumber}
                  </span>

                  <span
                    className={`px-2.5 py-0.5 rounded-lg text-xs font-semibold ${
                      currentQuestion.category === "Skill Gap Deep-dive"
                        ? "bg-amber-100 text-amber-800 border border-amber-200"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {currentQuestion.category === "Skill Gap Deep-dive" ? "🎯 Thử thách Skill Gap" : currentQuestion.category}
                  </span>

                  <span className="px-2 py-0.5 bg-slate-100 text-slate-500 rounded-lg text-xs">
                    Độ khó: <strong>{currentQuestion.difficulty}</strong>
                  </span>
                </div>

                <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                  {currentQuestion.questionText}
                </h3>

                {/* Context why asked */}
                <div className="mt-3 p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs text-slate-600 flex items-start gap-2">
                  <Sparkles className="w-4 h-4 text-[#009951] shrink-0 mt-0.5" />
                  <span>
                    <strong>Cơ sở đặt câu hỏi từ AI:</strong> {currentQuestion.contextWhyAsked}
                  </span>
                </div>
              </div>

              {/* Hint accordion */}
              <div>
                <button
                  onClick={() => setShowHint(!showHint)}
                  className="flex items-center gap-1.5 text-xs text-[#009951] hover:underline font-semibold"
                >
                  <HelpCircle className="w-4 h-4" />
                  <span>{showHint ? "Ẩn gợi ý ý tưởng" : "Xem gợi ý ý tưởng trả lời từ AI"}</span>
                </button>
                {showHint && (
                  <div className="mt-2 p-3.5 bg-emerald-50/60 rounded-xl border border-emerald-200 text-xs text-emerald-950 leading-relaxed animate-in fade-in">
                    💡 <strong>Gợi ý:</strong> {currentQuestion.hint}
                  </div>
                )}
              </div>

              {/* Answer Input Area */}
              {!currentFeedback ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <label className="font-bold text-slate-700">
                      Câu trả lời của bạn:
                    </label>
                    <button
                      type="button"
                      onClick={handleFillDemo}
                      className="text-[#009951] hover:underline font-medium text-[11px]"
                    >
                      ⚡ Điền câu trả lời mẫu (Phục vụ Demo nhanh)
                    </button>
                  </div>

                  <textarea
                    rows={6}
                    value={answerText}
                    onChange={(e) => setAnswerText(e.target.value)}
                    placeholder="Nhập chi tiết câu trả lời của bạn tại đây hoặc bấm nút ghi âm giọng nói..."
                    className="w-full text-xs sm:text-sm p-4 rounded-2xl border border-slate-200 focus:border-[#009951] focus:ring-1 focus:ring-[#009951] outline-hidden leading-relaxed"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleToggleMic}
                        className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                          isRecording
                            ? "bg-red-500 text-white animate-pulse"
                            : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                        }`}
                      >
                        {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                        <span>{isRecording ? "Đang ghi âm (Bấm dừng)" : "Nói câu trả lời (Speech-to-text)"}</span>
                      </button>

                      <span className="text-xs text-slate-400">
                        {answerText.trim().split(/\s+/).filter(Boolean).length} từ
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleSubmitAnswer}
                      disabled={!answerText.trim() || evaluating}
                      className="flex items-center gap-2 px-6 py-2.5 bg-[#009951] hover:bg-[#008244] text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-500/20 transition disabled:opacity-50"
                    >
                      {evaluating ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>AI đang chấm điểm...</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          <span>Gửi câu trả lời & AI chấm điểm</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                /* Instant LLM Assessment Result */
                <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-5 animate-in fade-in">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                    <div className="flex items-center gap-2">
                      <Award className="w-5 h-5 text-amber-500" />
                      <span className="font-bold text-slate-900 text-sm">
                        Kết quả đánh giá từ AI cho câu hỏi này
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 bg-white px-3 py-1 rounded-xl border border-slate-200 shadow-2xs">
                      <span className="text-xs text-slate-500 font-semibold">Điểm:</span>
                      <span className="text-base font-black text-[#009951]">
                        {currentFeedback.score}/100
                      </span>
                    </div>
                  </div>

                  {/* Strengths */}
                  <div>
                    <span className="text-xs font-bold text-emerald-800 flex items-center gap-1 mb-1.5">
                      <CheckCircle2 className="w-4 h-4 text-[#009951]" /> Điểm mạnh ghi nhận:
                    </span>
                    <ul className="space-y-1 list-disc pl-5 text-xs text-slate-600">
                      {currentFeedback.strengths.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>

                  {/* Weaknesses / Suggested improvement */}
                  <div>
                    <span className="text-xs font-bold text-amber-800 flex items-center gap-1 mb-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600" /> Điểm cần cải thiện:
                    </span>
                    <p className="text-xs text-slate-600 leading-relaxed bg-white p-3 rounded-xl border border-slate-200/80">
                      {currentFeedback.suggestedImprovement}
                    </p>
                  </div>

                  {/* Sample Answer */}
                  <div>
                    <span className="text-xs font-bold text-emerald-900 flex items-center gap-1 mb-1.5">
                      <Lightbulb className="w-4 h-4 text-[#009951]" /> Câu trả lời mẫu điểm cao (Tham khảo):
                    </span>
                    <p className="text-xs text-slate-700 italic bg-emerald-50/50 p-3.5 rounded-xl border border-emerald-200 leading-relaxed">
                      {currentFeedback.sampleAnswer}
                    </p>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={handleNextQuestion}
                      className="flex items-center gap-2 px-6 py-2.5 bg-[#009951] hover:bg-[#008244] text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-500/20 transition"
                    >
                      <span>
                        {session.currentQuestionIndex >= session.questions.length
                          ? "Xem Báo cáo Tổng kết Năng lực"
                          : "Sang câu hỏi tiếp theo"}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {isCompleted && (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-10 text-center space-y-4 shadow-xs">
              <div className="w-16 h-16 bg-emerald-100 text-[#009951] rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold text-slate-900">Buổi phỏng vấn đã hoàn tất!</h3>
              <p className="text-xs text-slate-600 max-w-md mx-auto">
                AI đã tổng hợp toàn bộ câu trả lời, tiến hành chấm điểm năng lực kỹ thuật, giao tiếp và khả năng giải quyết vấn đề.
              </p>
              <div className="pt-2">
                <button
                  onClick={() => router.push(`/interview/${sessionId}/report`)}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-[#009951] hover:bg-[#008244] text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-500/20 transition"
                >
                  <span>Xem Báo cáo Đánh giá Toàn diện</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
