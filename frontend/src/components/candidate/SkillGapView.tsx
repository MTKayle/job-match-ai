"use client";

import React from "react";
import { MatchBreakdown } from "@/types";
import { AlertTriangle, Lightbulb, Target, ArrowUpRight } from "lucide-react";

interface SkillGapViewProps {
  match: MatchBreakdown;
}

export function SkillGapView({ match }: SkillGapViewProps) {
  const getBadgeColor = (importance: "High" | "Medium" | "Low") => {
    switch (importance) {
      case "High":
        return "bg-red-100 text-red-800 border-red-200";
      case "Medium":
        return "bg-amber-100 text-amber-800 border-amber-200";
      case "Low":
        return "bg-emerald-100 text-emerald-800 border-emerald-200";
    }
  };

  return (
    <div className="space-y-6">
      {/* Skill Gap Analysis Section */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-base">
              Phân tích Khoảng trống Kỹ năng
            </h3>
            <p className="text-xs text-slate-500">
              Các kỹ năng trong yêu cầu tuyển dụng mà hồ sơ của bạn chưa đề cập hoặc cần bổ sung minh chứng
            </p>
          </div>
        </div>

        {match.skillGapAnalysis.length === 0 ? (
          <p className="text-xs text-emerald-700 bg-emerald-50 p-4 rounded-xl border border-emerald-200">
            Tuyệt vời! Hồ sơ của bạn đã bao phủ đầy đủ các kỹ năng trọng tâm của vị trí này.
          </p>
        ) : (
          <div className="space-y-3">
            {match.skillGapAnalysis.map((item, idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 hover:bg-emerald-50/30 transition"
              >
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-slate-900">{item.missingSkill}</span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${getBadgeColor(
                        item.importance
                      )}`}
                    >
                      Mức độ ưu tiên: {item.importance === "High" ? "Cao" : item.importance === "Medium" ? "Trung bình" : "Thấp"}
                    </span>
                  </div>
                  <Target className="w-4 h-4 text-slate-400" />
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{item.recommendation}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Actionable Tips to Prepare for Interview */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
            <Lightbulb className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-base">Gợi ý Ôn tập Phỏng vấn Từ Trí tuệ Nhân tạo</h3>
            <p className="text-xs text-slate-500">
              Nhà tuyển dụng có xu hướng hỏi sâu vào các điểm sau trong buổi phỏng vấn
            </p>
          </div>
        </div>

        <ul className="space-y-2.5">
          {match.interviewPreparationTips.map((tip, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2.5 text-xs text-slate-700 bg-emerald-50/40 p-3 rounded-xl border border-emerald-100"
            >
              <ArrowUpRight className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span className="leading-relaxed font-medium">{tip}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
