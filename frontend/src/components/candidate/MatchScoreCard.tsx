"use client";

import React from "react";
import Link from "next/link";
import { MatchBreakdown } from "@/types";
import { Sparkles, CheckCircle2, AlertCircle, ArrowRight, BookOpen, RotateCw } from "lucide-react";

interface MatchScoreCardProps {
  jobId: string;
  jobTitle: string;
  match: MatchBreakdown;
  onStartInterview?: () => void;
  onRefresh?: () => void;
  refreshing?: boolean;
}

export function MatchScoreCard({ jobId, jobTitle, match, onRefresh, refreshing }: MatchScoreCardProps) {
  const getScoreBadge = (score: number) => {
    if (score >= 80) return { text: "Rất phù hợp", bg: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30" };
    if (score >= 60) return { text: "Phù hợp cơ bản", bg: "bg-blue-500/20 text-blue-300 border-blue-500/30" };
    return { text: "Cần trau dồi thêm", bg: "bg-amber-500/20 text-amber-300 border-amber-500/30" };
  };

  const badge = getScoreBadge(match.overallScore);

  return (
    <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-xs overflow-hidden">
      {/* Header with AI Sparkle and Overall Score */}
      <div className="bg-gradient-to-r from-[#041f18] via-[#06382b] to-[#0f172a] px-5 py-4 text-white flex items-center justify-between border-b border-emerald-800/60">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-white/10 backdrop-blur-md rounded-xl border border-white/10">
            <Sparkles className="w-5 h-5 text-emerald-300" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-sm sm:text-base">Đánh giá độ tương thích AI</h3>
              <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${badge.bg}`}>
                {badge.text}
              </span>
            </div>
            <p className="text-xs text-emerald-200/80">Kết quả so khớp tự động theo hồ sơ của bạn</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <span className="text-[10px] uppercase tracking-wider text-emerald-200/80 font-semibold block">Overall Score</span>
            <span className="text-2xl sm:text-3xl font-black text-white">{match.overallScore}%</span>
          </div>

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-emerald-200 hover:text-white border border-white/10 transition cursor-pointer disabled:opacity-50"
              title="Tính toán lại điểm so khớp AI mới nhất"
            >
              <RotateCw className={`w-4 h-4 ${refreshing ? "animate-spin text-amber-400" : ""}`} />
            </button>
          )}
        </div>
      </div>

      <div className="p-5 space-y-5">
        {/* Sub-scores (Skill, Experience, Education) if available */}
        {match.categoryScores && (
          <div className="grid grid-cols-3 gap-2.5">
            <div className="bg-zinc-50 border border-zinc-200/90 rounded-xl p-2.5 text-center">
              <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider block">Kỹ năng</span>
              <span className="text-sm font-extrabold text-zinc-900">{match.categoryScores.skills}%</span>
            </div>
            <div className="bg-zinc-50 border border-zinc-200/90 rounded-xl p-2.5 text-center">
              <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider block">Kinh nghiệm</span>
              <span className="text-sm font-extrabold text-zinc-900">{match.categoryScores.experience}%</span>
            </div>
            <div className="bg-zinc-50 border border-zinc-200/90 rounded-xl p-2.5 text-center">
              <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider block">Học vấn</span>
              <span className="text-sm font-extrabold text-zinc-900">
                {match.categoryScores.education !== undefined && match.categoryScores.education !== null
                  ? `${match.categoryScores.education}%`
                  : "—"}
              </span>
            </div>
          </div>
        )}
        {/* AI Explanation Box */}
        <div className="bg-zinc-50 rounded-2xl p-4 sm:p-5 border border-zinc-200/90">
          <div className="flex items-center gap-2 text-xs font-bold text-zinc-900 mb-2">
            <Sparkles className="w-4 h-4 text-zinc-900" />
            <span className="uppercase tracking-wider">Giải thích đánh giá (AI Explanation)</span>
          </div>
          <p className="text-xs sm:text-sm text-zinc-700 leading-relaxed font-normal">
            {match.explanation || `Độ tương thích đạt ${match.overallScore}%. Hồ sơ đáp ứng tốt các yêu cầu chính của vị trí.`}
          </p>
        </div>

        {/* Matched Skills vs Missing Skills Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Matched Skills (Match Skill) */}
          <div className="bg-zinc-50 border border-zinc-200/90 rounded-2xl p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5 text-zinc-900 font-bold text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Kỹ năng đáp ứng (Match Skill)</span>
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
                <span className="text-xs text-zinc-400 italic">Chưa phát hiện kỹ năng phù hợp</span>
              )}
            </div>
          </div>

          {/* Missing Skills (Missing Skill) */}
          <div className="bg-zinc-50 border border-zinc-200/90 rounded-2xl p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5 text-zinc-900 font-bold text-xs">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Kỹ năng cần bổ sung (Missing Skill)</span>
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
                <span className="text-xs text-emerald-700 font-medium">Hồ sơ đã bao phủ đầy đủ các kỹ năng yêu cầu!</span>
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
            <span>Luyện phỏng vấn thông minh cho vị trí này</span>
            <span className="px-1.5 py-0.5 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] font-bold rounded-full uppercase tracking-wider">
              AI STAR
            </span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition ml-auto sm:ml-0" />
          </Link>
          <p className="text-[11px] text-center text-slate-500 mt-2">
            Câu hỏi phỏng vấn sẽ được sinh thích ứng dựa trên hồ sơ và các kỹ năng cần bổ sung của bạn.
          </p>
        </div>
      </div>
    </div>
  );
}
