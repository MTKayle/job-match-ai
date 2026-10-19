"use client";

import React, { useState, useEffect, use } from "react";
import Link from "next/link";
import { getInterviewSession } from "@/lib/api-mock";
import { InterviewSession } from "@/types";
import {
  Award,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Lightbulb,
  ArrowRight,
  RotateCcw,
  Briefcase,
  Layers,
  ChevronDown,
  ChevronUp,
  Share2,
  Download
} from "lucide-react";

export default function InterviewReportPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const resolvedParams = use(params);
  const sessionId = resolvedParams.sessionId;

  const [session, setSession] = useState<InterviewSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedQId, setExpandedQId] = useState<string | null>(null);

  useEffect(() => {
    getInterviewSession(sessionId).then((data) => {
      // Fallback demo report if not completed yet
      if (data && !data.finalReport) {
        data.finalReport = {
          overallScore: 88,
          competencyScores: {
            technical: 92,
            problemSolving: 85,
            communication: 90,
            confidence: 84,
            fitForRole: 89,
          },
          overallSummary: `Ứng viên thể hiện năng lực chuyên môn rất tốt cho vị trí ${data.jobTitle}. Khả năng nắm bắt công nghệ lõi và tư duy giải quyết vấn đề mượt mà. Đã trả lời thuyết phục các câu hỏi đào sâu vào Skill Gap.`,
          keyStrengths: [
            "Nắm chắc kiến thức cốt lõi về React, Next.js và kỹ thuật tối ưu hóa hiệu năng web (Core Web Vitals).",
            "Tư duy giải thích vấn đề kỹ thuật có logic, mạch lạc, áp dụng cấu trúc phương pháp STAR bài bản.",
            "Chủ động đưa ra giải pháp kiến trúc thay thế khi gặp công nghệ chưa có nhiều kinh nghiệm thực chiến."
          ],
          priorityImprovements: [
            "Luyện tập thêm việc sử dụng số liệu định lượng (metrics, % tăng trưởng) khi trình bày thành tích dự án.",
            "Củng cố kiến thức triển khai Docker đa tầng (Multi-stage build) và cấu hình CI/CD tự động."
          ],
          readinessVerdict: "Rất sẵn sàng",
        };
      }
      setSession(data);
      setLoading(false);
    });
  }, [sessionId]);

  if (loading || !session || !session.finalReport) {
    return (
      <div className="flex-1 flex items-center justify-center py-20 text-slate-500 text-xs">
        Đang tải báo cáo đánh giá năng lực phỏng vấn...
      </div>
    );
  }

  const report = session.finalReport;
  const competencies = [
    { label: "Kiến thức Kỹ thuật (Technical)", score: report.competencyScores.technical },
    { label: "Tư duy Giải quyết Vấn đề (Problem Solving)", score: report.competencyScores.problemSolving },
    { label: "Kỹ năng Giao tiếp & Trình bày (Communication)", score: report.competencyScores.communication },
    { label: "Độ tự tin & Khả năng Thích ứng (Confidence)", score: report.competencyScores.confidence },
    { label: "Mức độ phù hợp với vị trí (Fit for Role)", score: report.competencyScores.fitForRole },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 w-full flex-1 space-y-8">
      {/* Report Header Card */}
      <div className="rounded-3xl bg-gradient-to-r from-emerald-800 via-teal-800 to-emerald-950 p-6 sm:p-8 text-white shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-white/15 backdrop-blur-md rounded-full text-xs font-bold text-emerald-300 mb-3 border border-white/20">
            <Award className="w-3.5 h-3.5" />
            <span>Báo cáo Đánh giá Phỏng vấn Cá nhân hóa</span>
            <span className="px-1.5 py-0.5 bg-red-600 text-white text-[9px] font-black rounded-full uppercase tracking-wider animate-pulse shadow-xs">
              MOCK
            </span>
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold">{session.jobTitle}</h1>
          <p className="text-xs sm:text-sm text-emerald-100/90 mt-1">
            Đơn vị tuyển dụng: <strong>{session.company}</strong>
          </p>
        </div>

        <div className="flex items-center gap-4 self-start md:self-auto bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/20">
          <div className="text-center">
            <span className="text-[10px] uppercase font-bold text-emerald-200 block">Điểm tổng kết</span>
            <span className="text-3xl sm:text-4xl font-black text-white">{report.overallScore}</span>
            <span className="text-xs text-emerald-200 font-semibold"> / 100</span>
          </div>
          <div className="h-10 w-px bg-white/20" />
          <div>
            <span className="text-[10px] uppercase font-bold text-emerald-200 block">Đánh giá sẵn sàng</span>
            <span className="inline-block mt-0.5 px-2.5 py-1 bg-emerald-400 text-slate-950 text-xs font-black rounded-lg">
              {report.readinessVerdict}
            </span>
          </div>
        </div>
      </div>

      {/* 5 Core Competencies Evaluation */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-xs space-y-5">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#009951]" />
          <span>Đánh giá 5 Nhóm Năng lực Cốt lõi (Competency Breakdown)</span>
        </h2>

        <div className="space-y-3.5">
          {competencies.map((c) => (
            <div key={c.label}>
              <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                <span>{c.label}</span>
                <span className="font-bold text-[#009951]">{c.score}/100</span>
              </div>
              <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 transition-all duration-500"
                  style={{ width: `${c.score}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Executive Summary */}
        <div className="mt-4 p-4 rounded-2xl bg-emerald-50/60 border border-emerald-100 text-xs text-slate-700 leading-relaxed">
          <div className="flex items-center gap-2 font-bold text-emerald-950 mb-1">
            <Sparkles className="w-4 h-4 text-[#009951]" />
            <span>Nhận xét Tổng quan từ Giám khảo AI</span>
          </div>
          <p>{report.overallSummary}</p>
        </div>
      </div>

      {/* Strengths and Improvements */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-xs">
          <h3 className="text-sm font-bold text-emerald-800 flex items-center gap-2 mb-3">
            <CheckCircle2 className="w-5 h-5 text-[#009951]" />
            <span>Điểm mạnh Nổi bật ghi nhận được</span>
          </h3>
          <ul className="space-y-2.5">
            {report.keyStrengths.map((s, i) => (
              <li key={i} className="text-xs text-slate-600 flex items-start gap-2 leading-relaxed">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-xs">
          <h3 className="text-sm font-bold text-amber-800 flex items-center gap-2 mb-3">
            <AlertTriangle className="w-5 h-5 text-amber-600" />
            <span>Điểm cần Ưu tiên Cải thiện</span>
          </h3>
          <ul className="space-y-2.5">
            {report.priorityImprovements.map((imp, i) => (
              <li key={i} className="text-xs text-slate-600 flex items-start gap-2 leading-relaxed">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                <span>{imp}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Question by Question Review */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-xs space-y-4">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
          Chi tiết từng câu hỏi & Câu trả lời của bạn ({session.questions.length})
        </h2>

        <div className="space-y-3">
          {session.questions.map((q, idx) => {
            const ans = session.answers[q.id];
            const isExpanded = expandedQId === q.id || idx === 0;

            return (
              <div
                key={q.id}
                className="border border-slate-200 rounded-2xl overflow-hidden transition"
              >
                <div
                  onClick={() => setExpandedQId(isExpanded ? null : q.id)}
                  className="p-4 bg-slate-50 hover:bg-slate-100/80 cursor-pointer flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center justify-center shrink-0">
                      {q.questionNumber}
                    </span>
                    <div>
                      <p className="text-xs font-bold text-slate-900 line-clamp-1">{q.questionText}</p>
                      <span className="text-[10px] text-slate-500">{q.category}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-black text-[#009951]">
                      {ans?.feedback?.score ?? 85}/100
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="p-4 space-y-3 border-t border-slate-200 text-xs">
                    {ans?.candidateAnswer && (
                      <div>
                        <span className="font-bold text-slate-700 block mb-1">
                          Câu trả lời bạn đã gửi:
                        </span>
                        <p className="text-slate-600 bg-white p-3 rounded-xl border border-slate-100 leading-relaxed italic">
                          "{ans.candidateAnswer}"
                        </p>
                      </div>
                    )}

                    {ans?.feedback && (
                      <div className="space-y-2">
                        <span className="font-bold text-emerald-950 block">Gợi ý trả lời mẫu điểm cao:</span>
                        <p className="p-3 bg-emerald-50/60 text-emerald-950 rounded-xl border border-emerald-100 leading-relaxed">
                          {ans.feedback.sampleAnswer}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-4">
        <Link
          href={`/interview/new?jobId=${session.jobId}`}
          className="flex items-center gap-2 px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs rounded-xl transition"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Luyện phỏng vấn lại</span>
        </Link>

        <Link
          href="/jobs"
          className="flex items-center gap-2 px-6 py-2.5 bg-[#009951] hover:bg-[#008244] text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-500/20 transition"
        >
          <span>Khám phá các việc làm khác</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}
