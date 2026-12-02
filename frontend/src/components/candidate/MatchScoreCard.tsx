"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { MatchBreakdown } from "@/types";
import { useAppStore } from "@/store/useAppStore";
import {
  Sparkles,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  BookOpen,
  RotateCw,
  Cpu,
  Briefcase,
  GraduationCap,
  FileText,
} from "lucide-react";

interface MatchScoreCardProps {
  jobId: string;
  jobTitle: string;
  match: MatchBreakdown;
  sourceLabel?: string;
  educationStatus?: string;
  language?: "vi" | "en";
  onStartInterview?: () => void;
  onRefresh?: () => void;
  refreshing?: boolean;
}

interface ParsedExplanationItem {
  key: string;
  title: string;
  body: string;
}

function parseExplanationSections(text: string): ParsedExplanationItem[] {
  const lines = text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length <= 1) {
    return lines.map((line, idx) => ({
      key: `line-${idx}`,
      title: "",
      body: line,
    }));
  }

  return lines.map((line, idx) => {
    const match = line.match(/^(\d+\.\s*[^:]+:)\s*(.*)$/);
    if (match) {
      return {
        key: `sec-${idx}`,
        title: match[1].replace(/^\d+\.\s*/, "").replace(/:$/, "").trim(),
        body: match[2].trim(),
      };
    }
    return {
      key: `line-${idx}`,
      title: "",
      body: line,
    };
  });
}

function getBarColor(score: number): string {
  if (score >= 80) return "bg-emerald-500";
  if (score >= 60) return "bg-blue-500";
  if (score >= 40) return "bg-amber-500";
  return "bg-rose-500";
}

export function MatchScoreCard({
  jobId,
  jobTitle: _jobTitle,
  match,
  sourceLabel,
  educationStatus,
  language: propLanguage,
  onRefresh,
  refreshing,
}: MatchScoreCardProps) {
  const storeLanguage = useAppStore((s) => s.language);
  const isEn = (propLanguage ?? storeLanguage) === "en";

  const getScoreBadge = (score: number) => {
    if (score >= 80) {
      return {
        text: isEn ? "Strong Fit" : "Rất phù hợp",
        bg: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
      };
    }
    if (score >= 60) {
      return {
        text: isEn ? "Good Fit" : "Phù hợp cơ bản",
        bg: "bg-blue-500/20 text-blue-300 border-blue-500/30",
      };
    }
    return {
      text: isEn ? "Needs Improvement" : "Cần trau dồi thêm",
      bg: "bg-amber-500/20 text-amber-300 border-amber-500/30",
    };
  };

  const badge = getScoreBadge(match.overallScore);
  const effectiveEduStatus = educationStatus ?? match.educationStatus;

  const explanationSections = useMemo(() => {
    const fallback = isEn
      ? `Compatibility reached ${match.overallScore}%. Your profile covers key requirements for this role.`
      : `Độ tương thích đạt ${match.overallScore}%. Hồ sơ đáp ứng tốt các yêu cầu chính của vị trí.`;
    return parseExplanationSections(match.explanation || fallback);
  }, [match.explanation, match.overallScore, isEn]);

  const eduIsNotRequired =
    effectiveEduStatus === "NOT_REQUIRED_NA" &&
    (match.categoryScores?.education === undefined || match.categoryScores?.education === null);

  const subCards = match.categoryScores
    ? [
        {
          key: "skills",
          label: isEn ? "Technical Skills" : "Kỹ năng chuyên môn",
          score: match.categoryScores.skills,
          icon: Cpu,
          isNa: false,
        },
        {
          key: "experience",
          label: isEn ? "Role Experience" : "Kinh nghiệm thực tế",
          score: match.categoryScores.experience,
          icon: Briefcase,
          isNa: false,
        },
        {
          key: "education",
          label: isEn ? "Education / Degree" : "Học vấn / Bằng cấp",
          score: match.categoryScores.education ?? null,
          icon: GraduationCap,
          isNa: eduIsNotRequired || match.categoryScores.education === undefined || match.categoryScores.education === null,
        },
      ]
    : [];

  return (
    <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-xs overflow-hidden">
      {/* Header with AI Sparkle and Overall Score */}
      <div className="bg-gradient-to-r from-[#041f18] via-[#06382b] to-[#0f172a] px-5 py-4 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-emerald-800/60">
        <div className="flex items-start sm:items-center gap-3">
          <div className="p-2 bg-white/10 backdrop-blur-md rounded-xl border border-white/10 shrink-0">
            <Sparkles className="w-5 h-5 text-emerald-300" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-bold text-sm sm:text-base">
                {isEn ? "AI Fast Match Breakdown" : "Đánh giá độ tương thích AI (Fast Match)"}
              </h3>
              <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${badge.bg}`}>
                {badge.text}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-emerald-100/85">
              <FileText className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span>
                {sourceLabel
                  ? `${isEn ? "Scoring source:" : "Đang chấm điểm theo:"} ${sourceLabel}`
                  : isEn
                  ? "Automated compatibility based on your selected profile/CV"
                  : "Kết quả so khớp tự động theo hồ sơ / CV của bạn"}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 self-end sm:self-auto shrink-0">
          <div className="text-right bg-white/10 border border-white/15 rounded-xl px-3.5 py-1.5">
            <span className="text-[10px] uppercase tracking-wider text-emerald-200/80 font-semibold block">
              {isEn ? "Overall Score" : "Điểm tổng hợp"}
            </span>
            <span className="text-2xl font-black text-white leading-tight">{match.overallScore}%</span>
          </div>

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-emerald-200 hover:text-white border border-white/10 transition cursor-pointer disabled:opacity-50"
              title={isEn ? "Recompute latest AI match score" : "Tính toán lại điểm so khớp AI mới nhất"}
            >
              <RotateCw className={`w-4 h-4 ${refreshing ? "animate-spin text-amber-400" : ""}`} />
            </button>
          )}
        </div>
      </div>

      <div className="p-5 space-y-5">
        {/* Sub-scores (Skill, Experience, Education) */}
        {subCards.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {subCards.map((card) => {
              const Icon = card.icon;
              const numericScore = typeof card.score === "number" ? card.score : 0;
              return (
                <div
                  key={card.key}
                  className="bg-zinc-50 border border-zinc-200/90 rounded-2xl p-3.5 flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-zinc-700">
                      <Icon className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <span>{card.label}</span>
                    </span>
                    <span className="text-sm font-black text-zinc-950 font-mono">
                      {card.isNa ? (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-zinc-200/70 text-zinc-600">
                          {isEn ? "Not req (N/A)" : "Không YC (N/A)"}
                        </span>
                      ) : (
                        `${numericScore}%`
                      )}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-zinc-200/80 rounded-full overflow-hidden">
                    {!card.isNa && (
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${getBarColor(numericScore)}`}
                        style={{ width: `${Math.min(Math.max(numericScore, 0), 100)}%` }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* AI Explanation Structured Blocks */}
        <div className="bg-zinc-50 rounded-2xl p-4 sm:p-5 border border-zinc-200/90 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-zinc-900">
            <Sparkles className="w-4 h-4 text-emerald-700" />
            <span className="uppercase tracking-wider">
              {isEn ? "Detailed Match Explanation" : "Chi tiết giải trình đánh giá (Fast Match)"}
            </span>
          </div>
          <div className="space-y-2.5">
            {explanationSections.map((sec, idx) => (
              <div
                key={sec.key}
                className="bg-white rounded-xl border border-zinc-200/80 p-3 text-xs sm:text-[13px] text-zinc-700 leading-relaxed"
              >
                {sec.title ? (
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-emerald-100 text-emerald-800 font-bold text-[10px] shrink-0">
                        {idx + 1}
                      </span>
                      <span className="font-bold text-zinc-900">{sec.title}</span>
                    </div>
                    <p className="pl-7 text-zinc-700 leading-relaxed">{sec.body}</p>
                  </div>
                ) : (
                  <p className="whitespace-pre-line">{sec.body}</p>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Matched Skills vs Missing Skills Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-zinc-50 border border-zinc-200/90 rounded-2xl p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5 text-zinc-900 font-bold text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{isEn ? "Matched Skills" : "Kỹ năng đáp ứng (Matched)"}</span>
              </div>
              <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-bold text-[10px] rounded-full">
                {match.matchedSkills?.length || 0}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {match.matchedSkills && match.matchedSkills.length > 0 ? (
                match.matchedSkills.map((s) => (
                  <span
                    key={s}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-white text-zinc-800 text-xs font-semibold rounded-lg border border-zinc-200 shadow-2xs"
                  >
                    <span className="text-emerald-600 font-bold">✓</span> {s}
                  </span>
                ))
              ) : (
                <span className="text-xs text-zinc-400 italic">
                  {isEn ? "No matched skills detected yet" : "Chưa phát hiện kỹ năng phù hợp"}
                </span>
              )}
            </div>
          </div>

          <div className="bg-zinc-50 border border-zinc-200/90 rounded-2xl p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5 text-zinc-900 font-bold text-xs">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{isEn ? "Missing Skills" : "Kỹ năng cần bổ sung (Missing)"}</span>
              </div>
              <span className="px-2 py-0.5 bg-amber-100 text-amber-800 font-bold text-[10px] rounded-full">
                {match.missingSkills?.length || 0}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {match.missingSkills && match.missingSkills.length > 0 ? (
                match.missingSkills.map((s) => (
                  <span
                    key={s}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-white text-amber-900 text-xs font-semibold rounded-lg border border-amber-200/80 shadow-2xs"
                  >
                    <span className="text-amber-500 font-bold">!</span> {s}
                  </span>
                ))
              ) : (
                <span className="text-xs text-emerald-700 font-medium">
                  {isEn ? "All required skills are covered!" : "Hồ sơ đã bao phủ đầy đủ các kỹ năng yêu cầu!"}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* CTA: Start Adaptive Mock Interview for this Job */}
        <div className="pt-1">
          <Link
            href={`/interview/new?jobId=${jobId}`}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-[#009951] hover:bg-[#008043] text-white font-bold text-xs rounded-xl shadow-md transition group"
          >
            <BookOpen className="w-4 h-4" />
            <span>{isEn ? "Practice Smart AI Interview for This Role" : "Luyện phỏng vấn thông minh cho vị trí này"}</span>
            <span className="px-1.5 py-0.5 bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 text-[9px] font-bold rounded-full uppercase tracking-wider">
              AI STAR
            </span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition ml-auto sm:ml-0" />
          </Link>
          <p className="text-[11px] text-center text-slate-500 mt-2">
            {isEn
              ? "Interview questions will be tailored to your profile and skill gaps."
              : "Câu hỏi phỏng vấn sẽ được sinh thích ứng dựa trên hồ sơ và các kỹ năng cần bổ sung của bạn."}
          </p>
        </div>
      </div>
    </div>
  );
}
