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
  Target,
  FileText
} from "lucide-react";

interface CareerCoachingCardProps {
  jobId: string;
  jobTitle: string;
  companyName: string;
  cvId?: string;
  sourceLabel?: string;
  matchScore?: number;
}

export function CareerCoachingCard({
  jobId,
  jobTitle,
  companyName,
  cvId,
  sourceLabel,
  matchScore,
}: CareerCoachingCardProps) {
  const { language, syncSubscription, cvs } = useAppStore();
  const isEn = language === "en";
  const [coaching, setCoaching] = useState<CandidateDeepMatchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missingCv, setMissingCv] = useState(false);
  const prevTargetRef = React.useRef<{ jobId: string; cvId?: string }>({ jobId, cvId });

  const missingCvMessage = isEn
    ? "You need to upload or create at least 1 CV to activate AI Career Coaching."
    : "Bạn cần tải lên hoặc tạo ít nhất 1 CV để kích hoạt AI Career Coaching chuyên sâu.";

  const fetchCoaching = async (forceRefresh: boolean = false) => {
    if (!cvId && (!cvs || cvs.length === 0)) {
      setMissingCv(true);
      setError(missingCvMessage);
      return;
    }
    setLoading(true);
    setError(null);
    setMissingCv(false);
    try {
      const res = await getCandidateCoachingApi(jobId, cvId, forceRefresh, language);
      if (res) {
        setCoaching(res);
        syncSubscription().catch(() => {});
      } else {
        setError(isEn ? "No in-depth coaching analysis available for this position." : "Chưa có dữ liệu phân tích chuyên sâu cho vị trí này.");
      }
    } catch (err: any) {
      if (err?.status === 404) {
        setMissingCv(true);
        setError(missingCvMessage);
      } else if (err?.status === 402) {
        setError(
          isEn
            ? "You have used all Deep Match Coaching credits for this period. Please upgrade your plan."
            : "Bạn đã hết lượt Deep Match & Coaching trong kỳ này. Vui lòng nâng cấp gói."
        );
      } else {
        setError(isEn ? "AI service is busy or unavailable. Please try again later." : "Dịch vụ AI đang bận hoặc chưa sẵn sàng. Vui lòng thử lại sau.");
      }
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    const targetChanged =
      prevTargetRef.current.jobId !== jobId || prevTargetRef.current.cvId !== cvId;
    prevTargetRef.current = { jobId, cvId };
    if (targetChanged) {
      setCoaching(null);
      setError(null);
      setMissingCv(false);
      return;
    }
    if (coaching) {
      fetchCoaching(false);
    }
  }, [jobId, cvId, language]);

  // Safe normalized fields to prevent any TypeError crashes on undefined properties
  const strengths: string[] = Array.isArray(coaching?.strengths)
    ? coaching.strengths
    : Array.isArray((coaching as any)?.core_strengths)
    ? (coaching as any).core_strengths
    : [];

  const skillGaps: string[] = Array.isArray(coaching?.skillGaps)
    ? coaching.skillGaps
    : Array.isArray((coaching as any)?.skill_gaps)
    ? (coaching as any).skill_gaps
    : [];

  const cvTips: string[] = Array.isArray(coaching?.cvCustomizationTips)
    ? coaching.cvCustomizationTips
    : Array.isArray((coaching as any)?.cv_custom_tips)
    ? (coaching as any).cv_custom_tips
    : Array.isArray((coaching as any)?.cv_customization_tips)
    ? (coaching as any).cv_customization_tips
    : [];

  const interviewTips: string[] = Array.isArray(coaching?.interviewTips)
    ? coaching.interviewTips
    : Array.isArray((coaching as any)?.interviewTalkingPoints)
    ? (coaching as any).interviewTalkingPoints
    : Array.isArray((coaching as any)?.interview_talking_points)
    ? (coaching as any).interview_talking_points
    : [];

  // Prefer DeepMatch's own calibrated score when available; fall back to FastMatch score prop
  const rawDeepScore = typeof coaching?.matchScore === "number" ? coaching.matchScore : 0;
  const normalizedDeepScore =
    rawDeepScore > 0 ? (rawDeepScore <= 1 ? Math.round(rawDeepScore * 100) : Math.round(rawDeepScore)) : 0;
  const effectiveScore = normalizedDeepScore > 0 ? normalizedDeepScore : typeof matchScore === "number" ? matchScore : 0;

  const getVerdict = (score: number) => {
    if (score >= 80) {
      return {
        badgeText: isEn ? "Interview Ready" : "Sẵn sàng phỏng vấn",
        badgeBg: "bg-emerald-50 text-emerald-800 border-emerald-200",
        icon: CheckCircle2,
        iconColor: "text-emerald-600",
        headline: isEn ? "High Technical Alignment — Ready to Excel" : "Độ tương thích kỹ năng cao — Sẵn sàng phỏng vấn",
        summary: isEn
          ? "Your profile aligns well with the position's core requirements. Focus on the strategic talking points below to ace the interview."
          : "Hồ sơ của bạn đáp ứng rất tốt các tiêu chuẩn trọng yếu của vị trí. Hãy tập trung vào các mẹo và chiến lược phỏng vấn đào sâu dưới đây.",
      };
    }
    if (score >= 60) {
      return {
        badgeText: isEn ? "Solid Foundation" : "Phù hợp cơ bản",
        badgeBg: "bg-blue-50 text-blue-800 border-blue-200",
        icon: CheckCircle2,
        iconColor: "text-blue-600",
        headline: isEn ? "Solid Foundation — Target Specific Gaps" : "Nền tảng kỹ năng cơ bản — Cần hoàn thiện điểm khuyết",
        summary: isEn
          ? "You meet the core qualifications. Tailor your resume using the coach tips below to address missing competencies."
          : "Bạn đáp ứng các yêu cầu nền tảng của công việc. Hãy áp dụng các mẹo tối ưu CV và chuẩn bị kỹ câu hỏi phỏng vấn để ghi điểm tối đa.",
      };
    }
    return {
      badgeText: isEn ? "Transferable Potential" : "Có tiềm năng chuyển đổi ngành",
      badgeBg: "bg-amber-50 text-amber-900 border-amber-200",
      icon: Target,
      iconColor: "text-amber-600",
      headline: isEn ? "Transferable Skill Potential — Strategic Preparation Needed" : "Tiềm năng chuyển đổi — Cần chiến lược phỏng vấn để bứt phá",
      summary: isEn
        ? "Your current profile has skill gaps for this specific title, but your technical background provides strong foundation. Leverage the coaching advice below to present your transferable strengths."
        : "Hồ sơ hiện tại còn khoảng trống về kỹ năng chuyên môn đặc thù, nhưng nền tảng công nghệ và tư duy logic là lợi thế lớn. Hãy tận dụng bộ chiến lược bên dưới để thể hiện tiềm năng thích ứng.",
    };
  };

  const verdict = getVerdict(effectiveScore);
  const VerdictIcon = verdict.icon;

  return (
    <div className="bg-white rounded-2xl border border-zinc-200/90 shadow-xs overflow-hidden mt-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-[#041f18] via-[#06382b] to-[#0f172a] px-5 py-4 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-emerald-800/60">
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
            <p className="text-xs text-emerald-200/80 flex flex-wrap items-center gap-1.5">
              <span>
                {isEn ? "Interview guidance & JD skill-gap coaching" : "Cố vấn định hướng phỏng vấn và khắc phục điểm yếu theo JD"}
              </span>
              {sourceLabel && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 text-emerald-100 border border-white/15 text-[10px] font-semibold">
                  <FileText className="w-3 h-3" />
                  {sourceLabel}
                </span>
              )}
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
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#009951] hover:bg-[#008043] text-white text-xs font-bold rounded-xl shadow-md transition cursor-pointer hover:scale-[1.02]"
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
          <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            {missingCv ? (
              <Link
                href="/cv"
                className="px-3 py-1.5 rounded-lg bg-[#009951] hover:bg-[#008043] text-white font-bold shrink-0 transition"
              >
                {isEn ? "Upload / Create CV" : "Tải lên / Tạo CV ngay"}
              </Link>
            ) : (
              <button
                onClick={() => fetchCoaching(false)}
                className="font-bold underline hover:text-red-900 cursor-pointer shrink-0"
              >
                {isEn ? "Retry" : "Thử lại"}
              </button>
            )}
          </div>
        )}

        {coaching && !loading && (
          <div className="space-y-5 text-xs">
            {/* Executive Coaching Verdict Banner (Qualitative Analysis, No duplicate score) */}
            <div className="p-4 sm:p-5 bg-gradient-to-br from-zinc-50 to-slate-50 rounded-2xl border border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold uppercase text-zinc-500 tracking-wider">
                    {isEn ? "Executive Coach Assessment" : "Đánh giá định hướng từ Senior Career Coach"}
                  </span>
                </div>
                <h4 className="text-sm sm:text-base font-bold text-zinc-950">
                  {verdict.headline}
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
                  {verdict.summary}
                </p>
              </div>
              <div className="shrink-0 self-start sm:self-auto flex items-center gap-2">
                {effectiveScore > 0 && (
                  <span className="px-3 py-1.5 rounded-full font-extrabold text-xs bg-white border border-zinc-200 text-zinc-900 font-mono shadow-2xs">
                    {isEn ? `Deep Match: ${effectiveScore}%` : `Điểm Deep Match: ${effectiveScore}%`}
                  </span>
                )}
                <span className={`px-3.5 py-1.5 rounded-full font-bold text-xs flex items-center gap-1.5 border shadow-2xs ${verdict.badgeBg}`}>
                  <VerdictIcon className={`w-4 h-4 ${verdict.iconColor}`} />
                  {verdict.badgeText}
                </span>
              </div>
            </div>

            {/* Strengths & Skill Gaps Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Strengths */}
              <div className="p-4 bg-emerald-50/50 border border-emerald-200/80 rounded-2xl space-y-2.5">
                <div className="flex items-center gap-1.5 text-emerald-900 font-bold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{isEn ? `Core Strengths (${strengths.length})` : `Thế mạnh cốt lõi nổi bật (${strengths.length})`}</span>
                </div>
                {strengths.length > 0 ? (
                  <ul className="space-y-2 text-slate-700">
                    {strengths.map((s, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0 mt-1.5" />
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-400 italic text-xs">{isEn ? "No specific strengths highlighted." : "Chưa có dữ liệu thế mạnh đặc thù."}</p>
                )}
              </div>

              {/* Skill Gaps */}
              <div className="p-4 bg-amber-50/50 border border-amber-200/80 rounded-2xl space-y-2.5">
                <div className="flex items-center gap-1.5 text-amber-900 font-bold">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{isEn ? `Areas to Improve Before Interview (${skillGaps.length})` : `Điểm cần hoàn thiện trước phỏng vấn (${skillGaps.length})`}</span>
                </div>
                {skillGaps.length > 0 ? (
                  <ul className="space-y-2 text-slate-700">
                    {skillGaps.map((g, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-600 shrink-0 mt-1.5" />
                        <span>{g}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-emerald-700 font-medium text-xs">
                    {isEn ? "Great match! No critical skill gaps identified." : "Hồ sơ đáp ứng tốt, không có thiếu sót kỹ năng trọng yếu nào."}
                  </p>
                )}
              </div>
            </div>

            {/* Preparation Advice & CV Customization */}
            {(cvTips.length > 0 || coaching.preparationAdvice) && (
              <div className="p-4 bg-blue-50/50 border border-blue-200/80 rounded-2xl space-y-2.5">
                <div className="flex items-center gap-1.5 text-blue-900 font-bold">
                  <Lightbulb className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>{isEn ? "CV Customization & Strategy from Senior Coach" : "Lời khuyên tối ưu CV & Chiến lược từ Senior Coach"}</span>
                </div>
                {cvTips.length > 0 ? (
                  <ul className="space-y-2 text-slate-700">
                    {cvTips.map((tip, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0 mt-1.5" />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-700 leading-relaxed">{coaching.preparationAdvice}</p>
                )}
              </div>
            )}

            {/* Interview Talking Points / Tips */}
            {interviewTips.length > 0 && (
              <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-2xl space-y-2.5">
                <div className="flex items-center gap-1.5 text-zinc-900 font-bold">
                  <Target className="w-4 h-4 text-zinc-900" />
                  <span>{isEn ? `Key Interview Talking Points (${interviewTips.length} strategies)` : `Chiến lược trả lời phỏng vấn then chốt (${interviewTips.length} chiến lược)`}</span>
                </div>
                <div className="space-y-2">
                  {interviewTips.map((tip, idx) => (
                    <div key={idx} className="flex items-start gap-2.5 p-2 bg-white rounded-xl border border-zinc-200/80">
                      <span className="w-5 h-5 rounded-lg bg-[#009951] text-white font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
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
                className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-[#009951] hover:bg-[#008043] text-white font-bold text-xs rounded-xl shadow-md transition group"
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
