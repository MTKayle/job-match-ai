"use client";

import React, { useState, useEffect, use } from "react";
import Link from "next/link";
import { getInterviewReportApi, getInterviewSessionApi } from "@/lib/api/interview";
import {
  InterviewReportResponse,
  RubricEvaluationReport,
  InterviewVerdict,
  EvidenceReportItem,
  TranscriptReportItem,
  QaHistoryReportItem,
} from "@/types";
import {
  Award,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  RotateCcw,
  Layers,
  ArrowLeft,
  Loader2,
  Printer,
  ShieldCheck,
  MessageSquare,
  User,
  Bot,
  Clock,
  Briefcase,
  FileText,
  HelpCircle,
  TrendingUp,
  XCircle,
  ChevronDown,
  Info,
} from "lucide-react";

export default function InterviewReportPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const resolvedParams = use(params);
  const sessionId = resolvedParams.sessionId;

  const [reportData, setReportData] = useState<InterviewReportResponse | null>(null);
  const [sessionMode, setSessionMode] = useState<"VOICE" | "TEXT" | null>(null);
  const [parsedReport, setParsedReport] = useState<RubricEvaluationReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [transcriptTab, setTranscriptTab] = useState<"stream" | "turns">("stream");

  useEffect(() => {
    async function loadReport() {
      setLoading(true);
      setError(null);
      try {
        const [reportResult, sessionResult] = await Promise.allSettled([
          getInterviewReportApi(sessionId),
          getInterviewSessionApi(sessionId),
        ]);

        const sessionMeta = sessionResult.status === "fulfilled" ? sessionResult.value : null;
        if (sessionMeta?.mode) {
          setSessionMode(sessionMeta.mode);
        }

        const data = reportResult.status === "fulfilled" ? reportResult.value : null;
        if (data) {
          setReportData(data);
        }

        // Parse finalReport if it's a string
        let rubric: RubricEvaluationReport | null = null;
        if (data?.finalReport) {
          if (typeof data.finalReport === "string") {
            try {
              rubric = JSON.parse(data.finalReport);
            } catch (err) {
              console.warn("Failed to parse finalReport JSON:", err);
            }
          } else {
            rubric = data.finalReport as RubricEvaluationReport;
          }
        }

        if (rubric) {
          // Normalize rubric scores from backend without injecting synthetic default scores
          const raw = rubric as any;
          if (raw.rubric_scores) {
            if (raw.rubric_scores.technical_competence?.score !== undefined) {
              rubric.technical_competence = raw.rubric_scores.technical_competence.score;
            }
            if (raw.rubric_scores.problem_solving?.score !== undefined) {
              rubric.problem_solving = raw.rubric_scores.problem_solving.score;
            }
            if (raw.rubric_scores.practical_evidence?.score !== undefined) {
              rubric.practical_evidence = raw.rubric_scores.practical_evidence.score;
            }
            if (raw.rubric_scores.communication?.score !== undefined) {
              rubric.communication = raw.rubric_scores.communication.score;
            }
            if (raw.rubric_scores.skill_match?.score !== undefined) {
              rubric.skill_match = raw.rubric_scores.skill_match.score;
            }
          }
          if (!rubric.areas_for_improvement && raw.improvements) {
            rubric.areas_for_improvement = raw.improvements;
          }
          if (!rubric.evidences && raw.evidences) {
            rubric.evidences = raw.evidences;
          }
          if (!rubric.transcripts && raw.transcripts) {
            rubric.transcripts = raw.transcripts;
          }
          if (!rubric.qa_history && raw.qa_history) {
            rubric.qa_history = raw.qa_history;
          }
          setParsedReport(rubric);
        } else if (sessionMeta) {
          setReportData({
            sessionId: sessionMeta.id,
            candidateId: sessionMeta.candidateId,
            jobId: sessionMeta.jobId,
            status: sessionMeta.status,
            overallScore: sessionMeta.overallScore ?? null,
            finalReport: null,
            createdAt: sessionMeta.createdAt,
          });
          if (sessionMeta.status === "ACTIVE" || sessionMeta.status === "PENDING") {
            setError("Buổi phỏng vấn vẫn đang diễn ra hoặc chưa hoàn thành đánh giá. Bạn có thể quay lại phòng phỏng vấn để tiếp tục.");
          } else {
            setError("Báo cáo đánh giá đang được AI khởi tạo hoặc phiên phỏng vấn kết thúc bất thường.");
          }
        } else {
          setError("Không tìm thấy thông tin phiên phỏng vấn.");
        }
      } catch (err: unknown) {
        console.warn("Failed to load interview report:", err);
        setError("Không thể tải báo cáo đánh giá. Vui lòng kiểm tra kết nối và thử lại.");
      } finally {
        setLoading(false);
      }
    }

    loadReport();
  }, [sessionId]);

  if (loading) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center py-20 text-slate-500 text-xs gap-3">
        <div className="relative">
          <div className="w-16 h-16 rounded-full bg-emerald-500/10 animate-ping absolute inset-0" />
          <div className="w-16 h-16 rounded-2xl bg-white/80 backdrop-blur-xl border border-emerald-200 flex items-center justify-center shadow-md relative z-10">
            <Loader2 className="w-7 h-7 animate-spin text-emerald-600" />
          </div>
        </div>
        <span className="text-sm font-bold text-slate-800 mt-2">Đang tải báo cáo đánh giá năng lực AI...</span>
        <span className="text-xs text-slate-400">Đang đồng bộ dữ liệu Rubric, bằng chứng và transcript</span>
      </div>
    );
  }

  if (error || !parsedReport) {
    const canResume = reportData?.status === "ACTIVE" || reportData?.status === "PENDING";
    return (
      <div className="max-w-lg mx-auto my-20 p-8 bg-white/80 backdrop-blur-2xl rounded-3xl border border-rose-200/80 text-center space-y-4 shadow-[0_16px_40px_rgba(225,29,72,0.06)]">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-200">
          <AlertTriangle className="w-7 h-7" />
        </div>
        <h2 className="text-lg font-extrabold text-slate-900">
          {canResume ? "Phiên phỏng vấn chưa hoàn tất" : "Không tìm thấy báo cáo phỏng vấn"}
        </h2>
        <p className="text-xs text-slate-500 leading-relaxed max-w-sm mx-auto">
          {error || "Phiên phỏng vấn chưa hoàn tất hoặc không tồn tại trên hệ thống."}
        </p>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/interview"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-50 transition shadow-2xs"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Về Hub Phỏng vấn</span>
          </Link>
          {canResume ? (
            <Link
              href={`/interview/${sessionId}`}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-extrabold transition shadow-md shadow-amber-500/25"
            >
              <span>Tiếp tục phỏng vấn</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          ) : (
            <Link
              href="/interview/new"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold transition shadow-md shadow-emerald-600/25"
            >
              <span>Tạo phỏng vấn mới</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          )}
        </div>
      </div>
    );
  }

  const overallScorePercent = Math.round(
    parsedReport.overall_score <= 1.0 ? parsedReport.overall_score * 100 : parsedReport.overall_score
  );

  const formatScore = (val: number | undefined) => {
    if (val === undefined || val === null || isNaN(val)) return 0;
    return Math.round(val <= 1.0 ? val * 100 : val);
  };

  const getVerdictStyle = (v: InterviewVerdict) => {
    switch (v) {
      case "STRONG_HIRE":
        return {
          title: "Rất sẵn sàng (Strong Hire)",
          desc: "Năng lực xuất sắc, kiến thức vững chắc và kinh nghiệm thực tiễn rất phù hợp với vị trí.",
          bg: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
          pill: "bg-emerald-600 text-white",
          color: "text-emerald-400",
        };
      case "HIRE":
        return {
          title: "Đạt chuẩn tuyển dụng (Hire)",
          desc: "Đáp ứng tốt các yêu cầu cốt lõi của công việc, tư duy mạch lạc và xử lý tình huống rõ ràng.",
          bg: "bg-teal-500/15 text-teal-300 border-teal-500/30",
          pill: "bg-teal-600 text-white",
          color: "text-teal-400",
        };
      case "LEAN_HIRE":
        return {
          title: "Khá tiềm năng (Lean Hire)",
          desc: "Có tiềm năng phát triển, nắm được các khái niệm cơ bản nhưng cần bồi dưỡng thêm kinh nghiệm thực tế.",
          bg: "bg-amber-500/15 text-amber-300 border-amber-500/30",
          pill: "bg-amber-600 text-white",
          color: "text-amber-400",
        };
      case "LEAN_NO_HIRE":
        return {
          title: "Cần rèn luyện thêm (Lean No Hire)",
          desc: "Chưa đạt yêu cầu tối thiểu của vị trí tuyển dụng, còn nhiều lỗ hổng kiến thức cần ôn luyện.",
          bg: "bg-orange-500/15 text-orange-300 border-orange-500/30",
          pill: "bg-orange-600 text-white",
          color: "text-orange-400",
        };
      case "NO_HIRE":
      default:
        return {
          title: "Chưa đạt yêu cầu (No Hire)",
          desc: "Chưa hoàn thành đủ câu hỏi hoặc câu trả lời chưa đáp ứng được chuẩn kỹ thuật của vị trí.",
          bg: "bg-rose-500/15 text-rose-300 border-rose-500/30",
          pill: "bg-rose-600 text-white",
          color: "text-rose-400",
        };
    }
  };

  const verdictBadge = getVerdictStyle(parsedReport.verdict);
  const rubricScores = parsedReport.rubric_scores || {};

  const criteria = [
    {
      id: "technical_competence",
      label: "Kỹ năng chuyên môn (Technical Competence)",
      weight: "30%",
      score: formatScore(rubricScores.technical_competence?.score ?? parsedReport.technical_competence),
      feedback:
        rubricScores.technical_competence?.feedback ||
        "Đánh giá độ sâu lý thuyết, độ chính xác của các khái niệm kỹ thuật và khả năng áp dụng công nghệ.",
    },
    {
      id: "problem_solving",
      label: "Tư duy giải quyết vấn đề (Problem Solving)",
      weight: "25%",
      score: formatScore(rubricScores.problem_solving?.score ?? parsedReport.problem_solving),
      feedback:
        rubricScores.problem_solving?.feedback ||
        "Đánh giá cách tiếp cận bài toán có cấu trúc, cân nhắc các giải pháp đánh đổi và phân tích logic.",
    },
    {
      id: "practical_evidence",
      label: "Minh chứng thực tế (Practical Evidence)",
      weight: "20%",
      score: formatScore(rubricScores.practical_evidence?.score ?? parsedReport.practical_evidence),
      feedback:
        rubricScores.practical_evidence?.feedback ||
        "Đánh giá các dự án đã thực hiện, kinh nghiệm thực tiễn và số liệu đo lường cụ thể được đưa ra.",
    },
    {
      id: "communication",
      label: "Kỹ năng giao tiếp & Diễn đạt (Communication)",
      weight: "15%",
      score: formatScore(rubricScores.communication?.score ?? parsedReport.communication),
      feedback:
        rubricScores.communication?.feedback ||
        "Đánh giá khả năng trình bày gãy gọn, đúng trọng tâm câu hỏi và giao tiếp chuyên nghiệp.",
    },
    {
      id: "skill_match",
      label: "Độ khớp yêu cầu JD (Skill Match)",
      weight: "10%",
      score: formatScore(rubricScores.skill_match?.score ?? parsedReport.skill_match),
      feedback:
        rubricScores.skill_match?.feedback ||
        "Đánh giá mức độ bao phủ và đáp ứng so với các kỹ năng bắt buộc trong mô tả công việc (JD).",
    },
  ];

  const evidences = parsedReport.evidences || [];
  const transcripts = parsedReport.transcripts || [];
  const qaHistory = parsedReport.qa_history || [];
  const metSkills = parsedReport.skill_gap_analysis?.met_skills || [];
  const missingSkills = parsedReport.skill_gap_analysis?.missing_skills || [];

  return (
    <div className="relative w-full min-h-[calc(100vh-4rem)] py-6 sm:py-8">
      {/* Liquid Glass Background Ambient Glows */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[750px] h-[450px] bg-gradient-to-tr from-emerald-500/10 via-teal-500/8 to-emerald-400/5 blur-[120px] rounded-full" />
        <div className="absolute bottom-1/4 right-10 w-[450px] h-[350px] bg-gradient-to-bl from-teal-400/8 via-emerald-400/5 to-transparent blur-[100px] rounded-full" />
      </div>

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-4 w-full flex-1 space-y-7">
        {/* Navigation Top */}
        <div className="flex items-center justify-between">
          <Link
            href="/interview"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-700 transition bg-white/70 backdrop-blur-md px-3 py-1.5 rounded-xl border border-slate-200/80 shadow-2xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Về Hub Phỏng vấn</span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                if (typeof window !== "undefined") window.print();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/80 backdrop-blur-md border border-slate-200/80 text-xs font-semibold text-slate-700 hover:bg-white transition cursor-pointer shadow-2xs"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500" />
              <span>In / Xuất PDF</span>
            </button>
            <Link
              href={`/interview/new${reportData?.jobId ? `?jobId=${reportData.jobId}` : ""}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition shadow-sm shadow-emerald-600/25"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Luyện tập lại vị trí này</span>
            </Link>
          </div>
        </div>

        {/* Hero Result Banner (Dark Obsidian Glass) */}
        <div className="rounded-3xl bg-gradient-to-b from-slate-900 via-slate-950 to-black p-6 sm:p-8 text-white shadow-[0_16px_48px_rgba(0,0,0,0.35)] flex flex-col md:flex-row md:items-center justify-between gap-6 border border-white/10 ring-1 ring-white/5 relative overflow-hidden">
          {/* Ambient Glow */}
          <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/15 blur-3xl pointer-events-none rounded-full" />
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-teal-500/10 blur-3xl pointer-events-none rounded-full" />

          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/10 backdrop-blur-md rounded-full text-xs font-bold text-zinc-200 mb-3 border border-white/15 shadow-2xs">
              <Award className="w-3.5 h-3.5 text-emerald-400" />
              <span>Báo cáo Đánh giá Năng lực Phỏng vấn</span>
              <span className="px-2 py-0.2 bg-emerald-500/20 text-emerald-300 text-[10px] font-bold rounded-full border border-emerald-500/30">
                5-CRITERIA RUBRIC
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              {reportData?.jobTitle || "Vị trí Phỏng vấn Chuyên sâu"}
            </h1>
            <div className="flex items-center gap-3 mt-2 text-xs text-slate-400 flex-wrap">
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                <span>Mã phiên: <span className="font-mono text-slate-300">{sessionId.slice(0, 8)}...</span></span>
              </span>
              <span>•</span>
              <span className="text-slate-300">
                {parsedReport.total_turns || qaHistory.length || 1} lượt trao đổi
              </span>
              <span>•</span>
              <span className="text-emerald-400 font-semibold">
                {sessionMode === "TEXT" ? "Phỏng vấn Văn bản AI" : "Gemini Live Speech-to-Speech"}
              </span>
            </div>
          </div>

          {/* Score & Verdict Ring / Pill */}
          <div className="relative z-10 flex items-center gap-5 bg-white/10 backdrop-blur-md p-4 sm:p-5 rounded-2xl border border-white/15 self-start md:self-auto shrink-0 shadow-inner">
            <div className="text-center">
              <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                Điểm Tổng Kết
              </span>
              <div className="flex items-baseline justify-center gap-1 mt-0.5">
                <span className={`text-3xl sm:text-4xl font-black ${verdictBadge.color}`}>
                  {overallScorePercent}
                </span>
                <span className="text-xs text-slate-400 font-semibold">/100</span>
              </div>
            </div>
            <div className="h-10 w-px bg-white/20" />
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                Đánh giá Tuyển dụng
              </span>
              <span className={`inline-block mt-1 px-3 py-1 text-xs font-extrabold rounded-xl border ${verdictBadge.bg}`}>
                {verdictBadge.title}
              </span>
            </div>
          </div>
        </div>

        {/* Executive Summary (Liquid Glass) */}
        <div className="bg-white/75 backdrop-blur-2xl rounded-3xl border border-white/80 p-6 shadow-[0_8px_32px_rgba(0,135,90,0.05)] ring-1 ring-black/[0.02] space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              <span>Nhận xét Tổng quan từ Chuyên viên Phỏng vấn AI (Bar-Raiser)</span>
            </div>
            <span className="text-[11px] font-semibold text-slate-500 bg-slate-100/90 px-2.5 py-0.5 rounded-lg border border-slate-200/70">
              Đánh giá khách quan
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed bg-emerald-50/40 p-4 rounded-2xl border border-emerald-100/80 font-normal">
            {parsedReport.summary}
          </p>
          <p className="text-[11px] text-slate-500 italic">
            * Nhận định trên được tổng hợp tự động từ toàn bộ phiên âm giọng nói và đối chiếu với tiêu chuẩn năng lực của vị trí tuyển dụng.
          </p>
        </div>

        {/* 5-Dimension Rubric Evaluation Breakdown */}
        <div className="bg-white/75 backdrop-blur-2xl rounded-3xl border border-white/80 p-6 sm:p-7 shadow-[0_8px_32px_rgba(0,135,90,0.05)] ring-1 ring-black/[0.02] space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-600" />
                <span>Đánh giá 5 Tiêu chí Rubric Chuyên Sâu</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Mỗi tiêu chí được chấm điểm độc lập dựa trên câu trả lời thực tế và phản hồi cụ thể từ AI.
              </p>
            </div>
            <span className="text-[11px] text-emerald-800 font-bold bg-emerald-50 px-2.5 py-1 rounded-xl border border-emerald-200 shrink-0">
              Tổng trọng số 100%
            </span>
          </div>

          <div className="space-y-4">
            {criteria.map((c) => {
              const isHigh = c.score >= 70;
              const isMedium = c.score >= 50 && c.score < 70;
              const barColor = isHigh
                ? "bg-gradient-to-r from-emerald-500 to-teal-500"
                : isMedium
                ? "bg-gradient-to-r from-amber-500 to-yellow-500"
                : "bg-gradient-to-r from-rose-500 to-red-500";
              const scoreBadgeColor = isHigh
                ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                : isMedium
                ? "text-amber-700 bg-amber-50 border-amber-200"
                : "text-rose-700 bg-rose-50 border-rose-200";

              return (
                <div
                  key={c.id}
                  className="p-4 sm:p-5 rounded-2xl bg-white/70 border border-slate-200/80 space-y-2.5 hover:border-emerald-200/80 transition-all shadow-xs"
                >
                  <div className="flex items-center justify-between text-xs font-bold text-slate-900 flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs sm:text-sm">{c.label}</span>
                      <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md font-semibold border border-slate-200">
                        Trọng số: {c.weight}
                      </span>
                    </div>
                    <span className={`text-xs font-extrabold px-2.5 py-0.5 rounded-lg border ${scoreBadgeColor}`}>
                      {c.score}/100
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${barColor} transition-all duration-700`}
                      style={{ width: `${Math.max(c.score, 4)}%` }}
                    />
                  </div>

                  {/* AI Feedback on this specific criterion */}
                  <p className="text-[11px] sm:text-xs text-slate-600 leading-relaxed bg-slate-50/70 p-3 rounded-xl border border-slate-200/60">
                    <span className="font-semibold text-slate-800">Nhận xét chi tiết: </span>
                    {c.feedback}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Explainable AI Evidence & Quotes Section (RẤT QUAN TRỌNG) */}
        <div className="bg-white/75 backdrop-blur-2xl rounded-3xl border border-white/80 p-6 sm:p-7 shadow-[0_8px_32px_rgba(0,135,90,0.05)] ring-1 ring-black/[0.02] space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Minh chứng & Căn cứ Đánh giá từ AI (Explainable Evidence)</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Các trích dẫn nguyên văn câu trả lời của bạn kèm nhận định lập luận vì sao AI cho điểm số tương ứng.
              </p>
            </div>
            <span className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full font-bold shrink-0">
              {evidences.length} căn cứ xác thực
            </span>
          </div>

          {evidences.length > 0 ? (
            <div className="space-y-3 pt-2">
              {evidences.map((ev, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-2xl bg-white/80 border border-slate-200/90 space-y-2.5 hover:border-emerald-300 transition shadow-xs"
                >
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white text-xs font-bold">
                        {ev.skill_name}
                      </span>
                      {ev.turn_index && (
                        <span className="text-[11px] text-slate-500 font-semibold bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200/80">
                          Lượt hỏi đáp #{ev.turn_index}
                        </span>
                      )}
                    </div>
                    {ev.score !== undefined && (
                      <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-lg border border-emerald-200">
                        Điểm năng lực: {Math.round(ev.score * 100)}/100
                      </span>
                    )}
                  </div>

                  {/* AI Justification / Claim */}
                  <p className="text-xs font-semibold text-slate-800 flex items-start gap-1.5 pt-0.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                    <span>{ev.claim}</span>
                  </p>

                  {/* Direct candidate quote */}
                  {ev.evidence_quote && (
                    <blockquote className="text-xs text-slate-600 italic bg-slate-50/80 p-3 rounded-xl border border-slate-200/80 border-l-4 border-l-emerald-600 leading-relaxed">
                      "{ev.evidence_quote}"
                    </blockquote>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 rounded-2xl bg-amber-50/60 border border-amber-200/80 text-center space-y-2">
              <Info className="w-6 h-6 text-amber-600 mx-auto" />
              <p className="text-xs font-bold text-amber-900">
                Chưa có đủ dữ liệu minh chứng kỹ thuật trong phiên này
              </p>
              <p className="text-[11px] text-amber-700 max-w-md mx-auto leading-relaxed">
                Phiên phỏng vấn kết thúc sớm hoặc bạn chưa đưa ra câu trả lời chi tiết cho các câu hỏi chuyên môn. Trong các lần luyện tập tiếp theo, hãy trả lời đầy đủ từng câu hỏi để AI có thể trích xuất các minh chứng và nhận xét sâu sát nhất.
              </p>
            </div>
          )}
        </div>

        {/* Skill Gap Analysis (Met vs Missing Skills) */}
        {(metSkills.length > 0 || missingSkills.length > 0) && (
          <div className="bg-white/75 backdrop-blur-2xl rounded-3xl border border-white/80 p-6 shadow-[0_8px_32px_rgba(0,135,90,0.05)] ring-1 ring-black/[0.02] space-y-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
              <span>Phân Tích Lỗ Hổng Kỹ Năng (Skill Gap Analysis so với JD)</span>
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Met Skills */}
              <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200/70 space-y-2">
                <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Kỹ năng đã thể hiện đạt chuẩn ({metSkills.length})</span>
                </span>
                {metSkills.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {metSkills.map((s, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 bg-white text-emerald-800 border border-emerald-300 rounded-lg text-xs font-bold shadow-2xs"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-emerald-700 italic">
                    Chưa có kỹ năng nào được xác nhận đạt chuẩn trong phiên này.
                  </p>
                )}
              </div>

              {/* Missing Skills */}
              <div className="p-4 rounded-2xl bg-rose-50/50 border border-rose-200/70 space-y-2">
                <span className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                  <XCircle className="w-3.5 h-3.5 text-rose-600" />
                  <span>Kỹ năng cần ôn luyện thêm ({missingSkills.length})</span>
                </span>
                {missingSkills.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {missingSkills.map((s, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 bg-white text-rose-800 border border-rose-300 rounded-lg text-xs font-bold shadow-2xs"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-rose-700 italic">
                    Không có kỹ năng bị thiếu hụt so với yêu cầu.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Strengths & Priority Improvements */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Strengths */}
          <div className="bg-white/75 backdrop-blur-2xl rounded-3xl border border-white/80 p-6 shadow-[0_8px_32px_rgba(0,135,90,0.05)] ring-1 ring-black/[0.02] space-y-3">
            <h3 className="text-sm font-bold text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Điểm Mạnh Nổi Bật</span>
            </h3>
            {(parsedReport.strengths || []).length > 0 ? (
              <ul className="space-y-2.5">
                {(parsedReport.strengths || []).map((s, idx) => (
                  <li key={idx} className="text-xs text-slate-700 flex items-start gap-2.5 leading-relaxed bg-emerald-50/30 p-2.5 rounded-xl border border-emerald-100/70">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 mt-1.5 shrink-0" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-400 italic bg-slate-50/70 p-3.5 rounded-xl border border-slate-200/60">
                Chưa ghi nhận điểm mạnh nổi bật trong phiên phỏng vấn này.
              </p>
            )}
          </div>

          {/* Areas for Improvement */}
          <div className="bg-white/75 backdrop-blur-2xl rounded-3xl border border-white/80 p-6 shadow-[0_8px_32px_rgba(0,135,90,0.05)] ring-1 ring-black/[0.02] space-y-3">
            <h3 className="text-sm font-bold text-amber-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Điểm Cần Ưu Tiên Cải Thiện</span>
            </h3>
            {(parsedReport.areas_for_improvement || []).length > 0 ? (
              <ul className="space-y-2.5">
                {(parsedReport.areas_for_improvement || []).map((item, idx) => (
                  <li key={idx} className="text-xs text-slate-700 flex items-start gap-2.5 leading-relaxed bg-amber-50/30 p-2.5 rounded-xl border border-amber-100/70">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-400 italic bg-slate-50/70 p-3.5 rounded-xl border border-slate-200/60">
                Chưa có khuyến nghị cải thiện cụ thể cho phiên phỏng vấn này.
              </p>
            )}
          </div>
        </div>

        {/* Full Conversation Transcript & Q&A History (Modern Web Guidance: <details> disclosure) */}
        <div className="bg-white/75 backdrop-blur-2xl rounded-3xl border border-white/80 p-6 sm:p-7 shadow-[0_8px_32px_rgba(0,135,90,0.05)] ring-1 ring-black/[0.02] space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-emerald-600" />
                <span>Xem Lại Toàn Bộ Hội Thoại Phỏng Vấn (Full Transcript)</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Biên bản hội thoại âm thanh hai chiều giữa Chuyên viên AI và bạn (hỗ trợ tìm kiếm Ctrl+F).
              </p>
            </div>

            {/* Toggle view mode */}
            <div className="flex items-center bg-slate-100/90 p-1 rounded-xl border border-slate-200/80 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setTranscriptTab("stream")}
                className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                  transcriptTab === "stream" ? "bg-white text-slate-900 shadow-2xs font-bold" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Dòng thời gian ({transcripts.length})
              </button>
              <button
                type="button"
                onClick={() => setTranscriptTab("turns")}
                className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                  transcriptTab === "turns" ? "bg-white text-slate-900 shadow-2xs font-bold" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Theo lượt hỏi đáp ({qaHistory.length})
              </button>
            </div>
          </div>

          {/* Native HTML5 details element for accessible & searchable content disclosure */}
          <details className="group border border-slate-200/80 rounded-2xl bg-white/70 overflow-hidden" open>
            <summary className="p-4 cursor-pointer font-bold text-xs text-slate-700 bg-slate-50/70 hover:bg-slate-100/70 transition flex items-center justify-between select-none">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>Chi tiết biên bản âm thanh & phát biểu của ứng viên</span>
              </div>
              <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
            </summary>

            <div className="p-4 sm:p-5 max-h-[500px] overflow-y-auto space-y-4 divide-y divide-slate-100">
              {transcriptTab === "stream" ? (
                transcripts.length > 0 ? (
                  transcripts.map((t, idx) => {
                    const isAi = t.speaker === "AI";
                    return (
                      <div key={t.id || idx} className={`pt-3 first:pt-0 flex items-start gap-3 ${isAi ? "" : "flex-row-reverse"}`}>
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-2xs ${
                            isAi ? "bg-emerald-600 text-white" : "bg-slate-900 text-white"
                          }`}
                        >
                          {isAi ? <Bot className="w-4 h-4" /> : <User className="w-4 h-4" />}
                        </div>
                        <div className={`max-w-[80%] space-y-1 ${isAi ? "" : "text-right"}`}>
                          <div className={`flex items-center gap-2 text-[10px] text-slate-400 ${isAi ? "" : "justify-end"}`}>
                            <span className="font-bold text-slate-700">{isAi ? "AI Technical Interviewer" : "Ứng viên (Bạn)"}</span>
                            {t.created_at && (
                              <span>
                                {new Date(t.created_at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                              </span>
                            )}
                          </div>
                          <div
                            className={`p-3.5 rounded-2xl text-xs sm:text-sm leading-relaxed text-left ${
                              isAi
                                ? "bg-white border border-slate-200/80 text-slate-800 shadow-2xs"
                                : "bg-emerald-50 border border-emerald-200 text-emerald-950 font-medium"
                            }`}
                          >
                            {t.content || <span className="italic text-slate-400">(Không có âm thanh/phát biểu)</span>}
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-slate-400 text-center py-6 italic">
                    Chưa có đoạn hội thoại nào được ghi nhận trong phiên này.
                  </p>
                )
              ) : (
                qaHistory.length > 0 ? (
                  qaHistory.map((q, idx) => (
                    <div key={idx} className="pt-4 first:pt-0 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                        <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px]">
                          Lượt #{q.turn_index}
                        </span>
                        <span className="text-slate-500 font-semibold">
                          • Giai đoạn:{" "}
                          {q.stage === "INTRODUCTION"
                            ? "Giới thiệu"
                            : q.stage === "CV_VERIFICATION"
                            ? "Xác thực CV"
                            : q.stage === "TECHNICAL_SKILL_ASSESSMENT"
                            ? "Chuyên môn kỹ thuật"
                            : q.stage === "PROBLEM_SOLVING"
                            ? "Xử lý tình huống"
                            : q.stage === "CLOSING" || q.stage === "COMPLETED"
                            ? "Tổng kết"
                            : q.stage}
                        </span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-800 space-y-1">
                        <p className="font-bold text-emerald-900 flex items-center gap-1.5">
                          <Bot className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Câu hỏi AI:</span>
                        </p>
                        <p className="text-slate-700 pl-5">{q.question}</p>
                      </div>
                      <div className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200/70 text-xs text-slate-800 space-y-1">
                        <p className="font-bold text-slate-900 flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-slate-700" />
                          <span>Câu trả lời của bạn:</span>
                        </p>
                        <p className="text-slate-800 pl-5 font-medium">
                          {q.answer ? q.answer : <span className="italic text-slate-400">(Ứng viên không trả lời hoặc bỏ qua)</span>}
                        </p>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-400 text-center py-6 italic">
                    Chưa có lượt Q&A nào được lưu trữ.
                  </p>
                )
              )}
            </div>
          </details>
        </div>

        {/* Privacy & Guarantee Card */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white/70 backdrop-blur-md border border-slate-200/80 text-xs text-slate-600 flex items-start gap-3 shadow-xs">
          <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold text-slate-800">Bảo mật tuyệt đối & Không ảnh hưởng hồ sơ tuyển dụng</p>
            <p className="leading-relaxed text-[11px] text-slate-500">
              Đây là phiên phỏng vấn giả lập luyện tập cá nhân (Mock Practice). Toàn bộ dữ liệu âm thanh, transcript và điểm số Rubric này chỉ phục vụ mục đích nâng cao kỹ năng cho bạn, hoàn toàn không gửi đến bất kỳ nhà tuyển dụng nào.
            </p>
          </div>
        </div>

        {/* Action CTA Footer */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-200/80">
          <Link
            href="/interview"
            className="flex items-center gap-2 px-5 py-2.5 bg-white border border-slate-200/80 hover:bg-slate-50 text-slate-800 font-bold text-xs rounded-xl transition shadow-2xs"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại Danh sách Phỏng vấn</span>
          </Link>

          <div className="flex items-center gap-3">
            <Link
              href={`/interview/new${reportData?.jobId ? `?jobId=${reportData.jobId}` : ""}`}
              className="flex items-center gap-2 px-5 py-2.5 bg-slate-900 hover:bg-black text-white font-bold text-xs rounded-xl transition shadow-xs"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Luyện tập lại vị trí này</span>
            </Link>

            <Link
              href="/interview/new"
              className="flex items-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-md shadow-emerald-600/25 transition cursor-pointer"
            >
              <span>Thử sức vị trí khác</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
