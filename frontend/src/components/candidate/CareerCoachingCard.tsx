"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CandidateDeepMatchResult } from "@/types";
import { getCandidateCoachingApi } from "@/lib/api/match";
import { useAppStore } from "@/store/useAppStore";
import {
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Lightbulb,
  MessageSquareCode,
  ArrowRight,
  RefreshCw,
  Loader2,
  Bot,
  Zap,
  Target
} from "lucide-react";

interface CareerCoachingCardProps {
  jobId: string;
  jobTitle: string;
  companyName: string;
}

export function CareerCoachingCard({ jobId, jobTitle, companyName }: CareerCoachingCardProps) {
  const { language } = useAppStore();
  const isEn = language === "en";
  const [coaching, setCoaching] = useState<CandidateDeepMatchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchCoaching = async (forceRefresh: boolean = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await getCandidateCoachingApi(jobId, undefined, forceRefresh, language);
      if (res) {
        setCoaching(res);
      } else {
        setError(isEn ? "No in-depth coaching analysis available for this position." : "Chưa có dữ liệu phân tích chuyên sâu cho vị trí này.");
      }
    } catch {
      setError(isEn ? "AI service is busy or unavailable. Please try again later." : "Dịch vụ AI đang bận hoặc chưa sẵn sàng. Vui lòng thử lại sau.");
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    if (coaching) {
      fetchCoaching(false);
    }
  }, [language]);

  return (
    <div className="bg-white rounded-2xl border border-zinc-200/90 shadow-xs overflow-hidden mt-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-zinc-900 via-zinc-950 to-black px-5 py-4 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-white/10 backdrop-blur-md rounded-xl border border-white/10 text-amber-400">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-sm sm:text-base text-white">
                {isEn ? "Advanced AI Career Coach" : "AI Career Coach Chuyên Sâu"}
              </h3>
              <span className="px-2 py-0.5 bg-amber-400/20 text-amber-300 border border-amber-400/30 text-[10px] font-bold rounded-full">
                B2C Deep Match
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              {isEn ? "Interview guidance & JD skill-gap coaching" : "Cố vấn định hướng phỏng vấn và khắc phục điểm yếu theo JD"}
            </p>
          </div>
        </div>

        {coaching && (
          <button
            onClick={() => fetchCoaching(true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold border border-white/15 transition cursor-pointer self-start sm:self-auto disabled:opacity-50"
            title={isEn ? "Re-analyze AI coaching" : "Làm mới phân tích AI"}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>{isEn ? "Re-analyze" : "Phân tích lại"}</span>
          </button>
        )}
      </div>

      <div className="p-5">
        {!coaching && !loading && (
          <div className="text-center py-6 px-4 bg-zinc-50 rounded-2xl border border-zinc-200">
            <div className="w-12 h-12 rounded-2xl bg-white border border-zinc-200 shadow-2xs mx-auto flex items-center justify-center text-zinc-900 mb-3">
              <Sparkles className="w-6 h-6 text-amber-500" />
            </div>
            <h4 className="text-sm font-bold text-zinc-900 mb-1">
              {isEn ? "Get Strategic Application Guidance from AI Senior Coach" : "Nhận tư vấn chiến lược ứng tuyển từ AI Senior Coach"}
            </h4>
            <p className="text-xs text-zinc-600 max-w-md mx-auto mb-4 leading-relaxed">
              {isEn ? (
                <>
                  The AI model will match your CV against <strong>{jobTitle}</strong> at <strong>{companyName}</strong>, identifying core strengths and actionable interview tips.
                </>
              ) : (
                <>
                  Mô hình AI sẽ đối sánh toàn diện CV của bạn với vị trí <strong>{jobTitle}</strong> tại <strong>{companyName}</strong>, chỉ ra thế mạnh và bộ mẹo phỏng vấn độc quyền.
                </>
              )}
            </p>
            <button
              onClick={() => fetchCoaching(false)}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-zinc-900 hover:bg-black text-white text-xs font-bold rounded-xl shadow-md transition cursor-pointer hover:scale-[1.02]"
            >
              <Zap className="w-4 h-4 text-amber-400 fill-amber-400" />
              <span>{isEn ? "Activate AI Career Coaching" : "Kích hoạt AI Career Coaching"}</span>
            </button>
          </div>
        )}

        {loading && (
          <div className="py-12 text-center text-xs text-zinc-500 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-6 h-6 animate-spin text-zinc-900" />
            <span>{isEn ? "AI is analyzing your profile in depth and structuring interview strategies..." : "AI đang phân tích chiều sâu hồ sơ và bóc tách chiến lược phỏng vấn..."}</span>
          </div>
        )}

        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center justify-between">
            <span>{error}</span>
            <button
              onClick={() => fetchCoaching(false)}
              className="font-bold underline hover:text-red-900 cursor-pointer ml-3 shrink-0"
            >
              {isEn ? "Retry" : "Thử lại"}
            </button>
          </div>
        )}

        {coaching && !loading && (
          <div className="space-y-5 text-xs">
            {/* Score & Verdict Banner */}
            <div className="p-4 bg-zinc-50 rounded-2xl border border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-bold uppercase text-zinc-500 tracking-wider block">
                  {isEn ? "In-depth Competency Match" : "Độ tương thích năng lực chuyên sâu"}
                </span>
                <span className="text-2xl font-black text-zinc-950">
                  {Math.round(coaching.matchScore <= 1 ? coaching.matchScore * 100 : coaching.matchScore)}% {isEn ? "Match Score" : "Điểm Phù Hợp"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-full font-bold text-xs flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  {isEn ? "Interview Ready" : "Sẵn sàng phỏng vấn"}
                </span>
              </div>
            </div>

            {/* Strengths & Skill Gaps Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Strengths */}
              <div className="p-4 bg-emerald-50/50 border border-emerald-200/80 rounded-2xl space-y-2.5">
                <div className="flex items-center gap-1.5 text-emerald-900 font-bold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{isEn ? `Core Strengths (${coaching.strengths.length})` : `Thế mạnh cốt lõi nổi bật (${coaching.strengths.length})`}</span>
                </div>
                <ul className="space-y-2 text-slate-700">
                  {coaching.strengths.map((s, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0 mt-1.5" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Skill Gaps */}
              <div className="p-4 bg-amber-50/50 border border-amber-200/80 rounded-2xl space-y-2.5">
                <div className="flex items-center gap-1.5 text-amber-900 font-bold">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{isEn ? `Areas to Improve Before Interview (${coaching.skillGaps.length})` : `Điểm cần hoàn thiện trước phỏng vấn (${coaching.skillGaps.length})`}</span>
                </div>
                <ul className="space-y-2 text-slate-700">
                  {coaching.skillGaps.map((g, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-600 shrink-0 mt-1.5" />
                      <span>{g}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Preparation Advice */}
            {coaching.preparationAdvice && (
              <div className="p-4 bg-blue-50/50 border border-blue-200/80 rounded-2xl space-y-2">
                <div className="flex items-center gap-1.5 text-blue-900 font-bold">
                  <Lightbulb className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>{isEn ? "Preparation Advice from Senior Coach" : "Lời khuyên chuẩn bị hồ sơ từ Senior Coach"}</span>
                </div>
                <p className="text-slate-700 leading-relaxed">{coaching.preparationAdvice}</p>
              </div>
            )}

            {/* Interview Tips */}
            {coaching.interviewTips && coaching.interviewTips.length > 0 && (
              <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-2xl space-y-2.5">
                <div className="flex items-center gap-1.5 text-zinc-900 font-bold">
                  <Target className="w-4 h-4 text-zinc-900 shrink-0" />
                  <span>{isEn ? `Key Interview Tips (${coaching.interviewTips.length} strategies)` : `Mẹo phỏng vấn then chốt (${coaching.interviewTips.length} chiến lược)`}</span>
                </div>
                <div className="space-y-2">
                  {coaching.interviewTips.map((tip, idx) => (
                    <div key={idx} className="flex items-start gap-2.5 p-2 bg-white rounded-xl border border-zinc-200/80">
                      <span className="w-5 h-5 rounded-lg bg-zinc-900 text-white font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span className="text-slate-700 leading-relaxed">{tip}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Action CTA */}
            <div className="pt-2">
              <Link
                href={`/interview/new?jobId=${jobId}`}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-zinc-900 hover:bg-black text-white font-bold text-xs rounded-xl shadow-md transition group"
              >
                <MessageSquareCode className="w-4 h-4" />
                <span>{isEn ? "Start AI Mock Interview for this position" : "Bắt đầu luyện phỏng vấn AI dựa trên bộ câu hỏi vị trí này"}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition ml-1" />
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
