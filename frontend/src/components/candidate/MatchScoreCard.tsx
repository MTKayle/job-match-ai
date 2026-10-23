"use client";

import React from "react";
import Link from "next/link";
import { MatchBreakdown } from "@/types";
import { Sparkles, CheckCircle2, AlertCircle, ArrowRight, BookOpen } from "lucide-react";

interface MatchScoreCardProps {
  jobId: string;
  jobTitle: string;
  match: MatchBreakdown;
  onStartInterview?: () => void;
}

export function MatchScoreCard({ jobId, jobTitle, match }: MatchScoreCardProps) {
  const getScoreColor = (score: number) => {
    if (score >= 85) return "text-zinc-950 bg-zinc-100 border-zinc-200 ring-zinc-900/10";
    if (score >= 70) return "text-zinc-800 bg-zinc-100 border-zinc-200 ring-zinc-900/10";
    return "text-amber-600 bg-amber-50 border-amber-200 ring-amber-500/20";
  };

  const getScoreBarColor = (score: number) => {
    if (score >= 85) return "bg-zinc-900";
    if (score >= 70) return "bg-zinc-700";
    return "bg-amber-500";
  };

  const categories = [
    { label: "Kỹ năng chuyên môn", score: match.categoryScores.skills },
    { label: "Kinh nghiệm làm việc", score: match.categoryScores.experience },
    { label: "Trình độ học vấn", score: match.categoryScores.education },
    { label: "Chứng chỉ nghề nghiệp", score: match.categoryScores.certifications },
    { label: "Trình độ ngoại ngữ", score: match.categoryScores.language },
  ];

  return (
    <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-xs overflow-hidden">
      {/* Header with AI Sparkle */}
      <div className="bg-gradient-to-r from-zinc-900 via-zinc-950 to-black px-5 py-4 text-white flex items-center justify-between border-b border-zinc-800">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 bg-white/10 backdrop-blur-md rounded-lg border border-white/10">
            <Sparkles className="w-5 h-5 text-zinc-200" />
          </div>
          <div>
            <h3 className="font-bold text-sm sm:text-base">Đánh giá độ tương thích hồ sơ</h3>
            <p className="text-xs text-zinc-400">Phân tích đa chiều bằng mô hình trí tuệ nhân tạo</p>
          </div>
        </div>
        <div className="text-right">
          <span className="text-xs uppercase tracking-wider text-zinc-400 font-semibold block">Điểm so khớp</span>
          <span className="text-2xl sm:text-3xl font-black text-white">{match.overallScore}%</span>
        </div>
      </div>

      <div className="p-5 space-y-6">
        {/* Breakdown by 5 Criteria */}
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
            Điểm chi tiết theo từng nhóm tiêu chí
          </h4>
          <div className="space-y-2.5">
            {categories.map((cat) => (
              <div key={cat.label}>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                  <span>{cat.label}</span>
                  <span className="font-bold text-slate-800">{cat.score}%</span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${getScoreBarColor(cat.score)}`}
                    style={{ width: `${cat.score}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* AI LLM Rationale Box */}
        <div className="bg-zinc-50 rounded-2xl p-4 border border-zinc-200">
          <div className="flex items-center gap-2 text-xs font-bold text-zinc-900 mb-1.5">
            <Sparkles className="w-4 h-4 text-zinc-900" />
            <span>Đánh giá chuyên sâu từ JobMatch</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">{match.explanation}</p>
          <p className="text-xs text-slate-500 mt-2 italic border-t border-zinc-200 pt-2">
            💡 {match.relevantExperienceSummary}
          </p>
        </div>

        {/* Quick Skill Comparison */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-3.5">
            <div className="flex items-center gap-1.5 text-zinc-900 font-semibold text-xs mb-2">
              <CheckCircle2 className="w-4 h-4 text-zinc-900 shrink-0" />
              <span>Kỹ năng đáp ứng ({match.matchedSkills.length})</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {match.matchedSkills.map((s) => (
                <span
                  key={s}
                  className="px-2 py-0.5 bg-white text-zinc-800 text-[11px] font-medium rounded-md border border-zinc-200 shadow-2xs"
                >
                  {s}
                </span>
              ))}
            </div>
          </div>

          <div className="bg-amber-50/60 border border-amber-200 rounded-2xl p-3.5">
            <div className="flex items-center gap-1.5 text-amber-800 font-semibold text-xs mb-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Kỹ năng cần bổ sung ({match.missingSkills.length})</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {match.missingSkills.map((s) => (
                <span
                  key={s}
                  className="px-2 py-0.5 bg-white text-amber-800 text-[11px] font-medium rounded-md border border-amber-200 shadow-2xs"
                >
                  {s}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* CTA: Start Adaptive Mock Interview for this Job */}
        <div className="pt-2">
          <Link
            href={`/interview/new?jobId=${jobId}`}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-zinc-900 hover:bg-black text-white font-bold text-xs rounded-xl shadow-md transition group"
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
