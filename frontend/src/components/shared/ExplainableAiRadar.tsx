"use client";

import React, { useMemo } from "react";
import {
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Award,
  Briefcase,
  GraduationCap,
  Cpu,
  Target,
  Info,
  TrendingUp,
  ShieldCheck
} from "lucide-react";

export interface RadarMetric {
  key: string;
  label: string;
  labelVi: string;
  score: number; // 0 - 100
  icon: React.ComponentType<{ className?: string }>;
  description: string;
}

export interface ExplainableAiData {
  overallScore: number;
  skillScore?: number;
  experienceScore?: number;
  educationScore?: number;
  semanticScore?: number;
  jobFitScore?: number;
  matchedSkills?: string[];
  missingSkills?: string[];
  explanation?: string;
  candidateName?: string;
  jobTitle?: string;
}

export function ExplainableAiRadar({
  data,
  isVi = true,
  className = "",
}: {
  data: ExplainableAiData;
  isVi?: boolean;
  className?: string;
}) {
  const hasScore = typeof data.overallScore === "number" && data.overallScore > 0;
  const normOverall = hasScore
    ? Math.min(Math.max(Math.round(data.overallScore <= 1 ? data.overallScore * 100 : data.overallScore), 0), 100)
    : 0;

  const normalizeOptional = (val?: number): number | null => {
    if (val === undefined || val === null || isNaN(val)) return null;
    const pct = val <= 1 ? val * 100 : val;
    return Math.min(Math.max(Math.round(pct), 0), 100);
  };

  // Use real backend axis scores ONLY — never fabricate fake offsets (+2, -3, Math.max(75, ...))
  const metrics: (RadarMetric & { available: boolean })[] = useMemo(() => {
    const skillVal = normalizeOptional(data.skillScore);
    const expVal = normalizeOptional(data.experienceScore);
    const eduVal = normalizeOptional(data.educationScore);
    const semVal = normalizeOptional(data.semanticScore);
    const fitVal = normalizeOptional(data.jobFitScore) ?? (hasScore ? normOverall : null);

    return [
      {
        key: "skills",
        label: "Hard Skills",
        labelVi: "Kỹ năng Chuyên môn",
        score: skillVal ?? 0,
        available: skillVal !== null,
        icon: Cpu,
        description: isVi ? "Độ tương thích từ khóa kỹ thuật và framework giữa CV và JD" : "Technical keywords and framework overlap",
      },
      {
        key: "experience",
        label: "Work Experience",
        labelVi: "Kinh nghiệm Thực tế",
        score: expVal ?? 0,
        available: expVal !== null,
        icon: Briefcase,
        description: isVi ? "Số năm kinh nghiệm và vai trò trong các dự án thực tế" : "Seniority and project leadership roles",
      },
      {
        key: "education",
        label: "Education & Certs",
        labelVi: "Học vấn & Bằng cấp",
        score: eduVal ?? 0,
        available: eduVal !== null,
        icon: GraduationCap,
        description: isVi ? "Trình độ học vấn đại học và chứng chỉ chuyên ngành" : "Academic degree and verified industry certificates",
      },
      {
        key: "semantic",
        label: "Vector Semantic",
        labelVi: "Ngữ nghĩa pgvector",
        score: semVal ?? 0,
        available: semVal !== null,
        icon: Target,
        description: isVi ? "Độ tương đồng Cosine Similarity qua Vector Embeddings" : "Cosine similarity on semantic embeddings",
      },
      {
        key: "jobFit",
        label: "JD Requirements Fit",
        labelVi: "Mức đáp ứng Tổng thể",
        score: fitVal ?? 0,
        available: fitVal !== null,
        icon: Award,
        description: isVi ? "Tỷ lệ đáp ứng các tiêu chuẩn cốt lõi của nhà tuyển dụng" : "Coverage of primary hiring requirements",
      },
    ];
  }, [data, hasScore, normOverall, isVi]);

  // Radar geometry calculations (Pentagon inside generous 460x360 viewBox so labels never overflow)
  const viewWidth = 460;
  const viewHeight = 360;
  const centerX = viewWidth / 2;
  const centerY = 185;
  const radius = 92;
  const totalAxes = metrics.length;
  const levels = [0.25, 0.5, 0.75, 1.0];

  // Helper to compute (x, y) for an axis index and relative distance (0 to 1)
  const getCoordinates = (index: number, distanceRatio: number) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / totalAxes;
    const r = radius * distanceRatio;
    return {
      x: centerX + r * Math.cos(angle),
      y: centerY + r * Math.sin(angle),
    };
  };

  // Build polygon points for candidate score
  const candidatePolygonPoints = useMemo(() => {
    return metrics
      .map((m, idx) => {
        const ratio = m.score / 100;
        const pt = getCoordinates(idx, ratio);
        return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(" ");
  }, [metrics]);

  const matched = Array.isArray(data.matchedSkills) ? data.matchedSkills : [];
  const missing = Array.isArray(data.missingSkills) ? data.missingSkills : [];

  return (
    <div className={`space-y-6 ${className}`}>
      {/* 1. Header Score Summary */}
      <div className="bg-gradient-to-r from-zinc-950 via-zinc-900 to-zinc-800 text-white p-5 rounded-3xl border border-zinc-700 shadow-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-mono border border-emerald-500/30 mb-2">
            <Sparkles className="w-3 h-3 text-emerald-400" />
            <span>EXPLAINABLE AI • MINH BẠCH 100%</span>
          </div>
          <h3 className="text-lg font-bold text-white tracking-tight">
            {isVi ? "Giải trình Độ tương thích & Phân rã Điểm AI" : "Explainable AI Match Breakdown"}
          </h3>
          <p className="text-xs text-zinc-300 mt-1 max-w-md">
            {isVi
              ? "Hệ thống kết hợp thuật toán Cosine Similarity trên pgvector với kiểm định quy tắc nghiệp vụ đa tầng (Multi-criteria Scoring)."
              : "Calculated via pgvector 768-dim semantic embeddings combined with deterministic multi-criteria scoring."}
          </p>
        </div>

        <div className="flex items-center gap-3 bg-white/10 backdrop-blur-md px-4 py-3 rounded-2xl border border-white/20 shrink-0">
          <div className="text-right">
            <span className="text-[10px] uppercase font-bold text-zinc-400 block tracking-wider">
              {isVi ? "Điểm Tổng Hợp" : "Overall Score"}
            </span>
            <span className="text-3xl font-black text-emerald-400 font-mono tracking-tight">
              {hasScore ? `${normOverall}%` : "--"}
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
            <ShieldCheck className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* 2. Grid: Radar Chart Visual (Left) & 5 Progress Metrics (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Radar SVG Pentagon */}
        <div className="lg:col-span-6 flex flex-col items-center justify-center bg-white p-5 rounded-3xl border border-zinc-200/90 shadow-2xs">
          <div className="text-center mb-1">
            <span className="text-xs font-bold text-zinc-900 uppercase tracking-wider flex items-center justify-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
              {isVi ? "Biểu đồ Radar 5 Trục Năng lực" : "5-Axis Competency Radar"}
            </span>
            <p className="text-[11px] text-zinc-500">
              {isVi ? "Phổ năng lực chuẩn ATS 2026 của ứng viên" : "Visualizing ATS 2026 competency envelope"}
            </p>
          </div>

          <div className="relative w-full max-w-[440px] flex items-center justify-center overflow-hidden">
            <svg
              viewBox={`0 0 ${viewWidth} ${viewHeight}`}
              className="w-full h-auto select-none"
              role="img"
              aria-label={isVi ? "Biểu đồ Radar 5 trục năng lực" : "5-Axis Competency Radar"}
            >
              <defs>
                <linearGradient id="radarGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.35" />
                </linearGradient>
                <filter id="radarGlow" x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="2" stdDeviation="4" floodColor="#10b981" floodOpacity="0.4" />
                </filter>
              </defs>

              {/* Concentric Guide Pentagons */}
              {levels.map((lvl) => {
                const pts = Array.from({ length: totalAxes })
                  .map((_, i) => {
                    const c = getCoordinates(i, lvl);
                    return `${c.x.toFixed(1)},${c.y.toFixed(1)}`;
                  })
                  .join(" ");

                return (
                  <polygon
                    key={lvl}
                    points={pts}
                    fill="none"
                    stroke="#e4e4e7"
                    strokeWidth={lvl === 1.0 ? "1.5" : "1"}
                    strokeDasharray={lvl < 1.0 ? "3 3" : undefined}
                  />
                );
              })}

              {/* Axis Rays from Center */}
              {Array.from({ length: totalAxes }).map((_, i) => {
                const pt = getCoordinates(i, 1.0);
                return (
                  <line
                    key={i}
                    x1={centerX}
                    y1={centerY}
                    x2={pt.x}
                    y2={pt.y}
                    stroke="#d4d4d8"
                    strokeWidth="1"
                  />
                );
              })}

              {/* Candidate Score Polygon */}
              <polygon
                points={candidatePolygonPoints}
                fill="url(#radarGradient)"
                stroke="#059669"
                strokeWidth="2.5"
                filter="url(#radarGlow)"
              />

              {/* Vertex Dots & Score Labels */}
              {metrics.map((m, idx) => {
                const pt = getCoordinates(idx, m.available ? m.score / 100 : 0);
                const outerPt = getCoordinates(idx, idx === 0 ? 1.24 : 1.2);
                const textAnchor: "start" | "middle" | "end" =
                  idx === 0 ? "middle" : idx === 1 || idx === 2 ? "start" : "end";
                const dx = idx === 0 ? 0 : idx === 1 || idx === 2 ? 8 : -8;
                const dy = idx === 0 ? -10 : idx === 2 || idx === 3 ? 4 : -2;
                const labelX = outerPt.x + dx;
                const labelY = outerPt.y + dy;

                return (
                  <g key={m.key}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="4.5"
                      fill="#ffffff"
                      stroke={m.available ? "#047857" : "#a1a1aa"}
                      strokeWidth="2"
                    />
                    {/* Axis Label */}
                    <text
                      x={labelX}
                      y={labelY}
                      textAnchor={textAnchor}
                      dominantBaseline="middle"
                      className="text-[10.5px] font-bold fill-zinc-700"
                    >
                      {isVi ? m.labelVi : m.label}
                    </text>
                    <text
                      x={labelX}
                      y={labelY + 13}
                      textAnchor={textAnchor}
                      dominantBaseline="middle"
                      className={`text-[10px] font-mono font-bold ${
                        m.available ? "fill-emerald-600" : "fill-zinc-400"
                      }`}
                    >
                      {m.available ? `${m.score}%` : "N/A"}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* 5 Progress Bars Breakdown */}
        <div className="lg:col-span-6 bg-white p-5 rounded-3xl border border-zinc-200/90 shadow-2xs space-y-3.5">
          <div className="border-b border-zinc-100 pb-2">
            <span className="text-xs font-bold text-zinc-900 uppercase tracking-wider block">
              {isVi ? "Chi tiết Điểm thành phần" : "Component Scores Breakdown"}
            </span>
            <p className="text-[11px] text-zinc-500">
              {isVi ? "Các chỉ số được chuẩn hóa theo thang điểm 100" : "Normalized against 100-point rubric"}
            </p>
          </div>

          <div className="space-y-3">
            {metrics.map((m) => {
              const Icon = m.icon;
              return (
                <div key={m.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-zinc-800">
                      <Icon className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{isVi ? m.labelVi : m.label}</span>
                    </div>
                    <span className="font-mono font-bold text-zinc-900">
                      {m.available ? `${m.score}%` : isVi ? "Chưa có" : "N/A"}
                    </span>
                  </div>

                  {/* Progress bar */}
                  <div className="w-full h-2 rounded-full bg-zinc-100 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-700 ease-out bg-gradient-to-r from-emerald-500 to-teal-500"
                      style={{ width: `${m.score}%` }}
                    />
                  </div>
                  <p className="text-[10px] text-zinc-500 line-clamp-1">{m.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. Skill Gap Analysis: Matched vs Missing Skills */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Matched Skills Box */}
        <div className="bg-emerald-50/60 border border-emerald-200 rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <h4 className="text-xs font-bold text-emerald-950 uppercase tracking-wider">
                {isVi ? `Kỹ năng Đáp ứng (${matched.length})` : `Matched Skills (${matched.length})`}
              </h4>
            </div>
            <span className="text-[10px] font-mono font-semibold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300">
              {isVi ? "Khớp với JD" : "Verified"}
            </span>
          </div>

          <p className="text-[11px] text-emerald-900 leading-relaxed">
            {isVi
              ? "Các kỹ năng chuyên môn từ CV đã được AI xác thực phù hợp trực tiếp với yêu cầu cốt lõi của công việc:"
              : "Skills extracted from CV matching core requirements:"}
          </p>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {matched.length === 0 ? (
              <span className="text-[11px] text-emerald-800/80 italic">
                {isVi ? "Chưa có dữ liệu kỹ năng khớp (đang chờ AI phân tích hoặc JD chưa khai báo kỹ năng)." : "No matched skills data yet."}
              </span>
            ) : (
              matched.map((s, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-medium bg-white text-emerald-900 border border-emerald-200 shadow-2xs"
                >
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  <span>{s}</span>
                </span>
              ))
            )}
          </div>
        </div>

        {/* Missing Skills / Skill Gap Box */}
        <div className="bg-amber-50/60 border border-amber-200 rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <h4 className="text-xs font-bold text-amber-950 uppercase tracking-wider">
                {isVi ? `Khoảng trống Kỹ năng (${missing.length})` : `Skill Gaps (${missing.length})`}
              </h4>
            </div>
            <span className="text-[10px] font-mono font-semibold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-300">
              {isVi ? "Cần hoàn thiện" : "To Improve"}
            </span>
          </div>

          <p className="text-[11px] text-amber-900 leading-relaxed">
            {isVi
              ? "Kỹ năng được yêu cầu trong JD nhưng chưa tìm thấy minh chứng rõ ràng trong CV:"
              : "Required by job description but not clearly evidenced in CV:"}
          </p>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {missing.length === 0 ? (
              <span className="text-[11px] text-amber-800/80 italic">
                {isVi ? "Không phát hiện khoảng trống kỹ năng bắt buộc." : "No missing required skills detected."}
              </span>
            ) : (
              missing.map((s, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-medium bg-white text-amber-950 border border-amber-200 shadow-2xs"
                >
                  <AlertTriangle className="w-3 h-3 text-amber-500" />
                  <span>{s}</span>
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 4. AI Explanation Narrative */}
      {data.explanation && (
        <div className="bg-white p-5 rounded-3xl border border-zinc-200/90 shadow-2xs space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-zinc-900 uppercase tracking-wider">
            <Info className="w-4 h-4 text-zinc-900" />
            <span>{isVi ? "Nhận định & Khuyến nghị Tuyển dụng của AI" : "AI Assessment Narrative"}</span>
          </div>
          <p className="whitespace-pre-line text-xs text-zinc-700 leading-relaxed font-normal bg-zinc-50 p-3.5 rounded-2xl border border-zinc-100">
            {data.explanation}
          </p>
        </div>
      )}
    </div>
  );
}
