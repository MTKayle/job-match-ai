"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useAppStore } from "@/store/useAppStore";
import { listMyCompanyJobsApi, BackendJobResponse } from "@/lib/api/job";
import { listCompanyApplicationsApi, listJobApplicationsApi } from "@/lib/api/application";
import { adaptBackendJob } from "@/lib/adapters/jobAdapter";
import { adaptBackendApplication } from "@/lib/adapters/applicationAdapter";
import { Job, Application } from "@/types";
import { formatDate, formatSalary } from "@/lib/utils";
import { RecruiterAIChatbox } from "@/components/recruiter/RecruiterAIChatbox";
import {
  Briefcase,
  Users,
  Sparkles,
  Video,
  Building2,
  Plus,
  ArrowUpRight,
  CheckCircle2,
  FileEdit,
  Layers,
  TrendingUp,
  MessageSquareCode,
  Wand2,
  Target,
  ChevronRight,
  Crown,
} from "lucide-react";

interface ChartDatum {
  label: string;
  value: number;
  secondary: string;
}

function MinimalAnalyticsChart({
  data,
  metricType,
}: {
  data: ChartDatum[];
  metricType: "applications" | "matchScore";
}) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return (
      <div className="h-48 sm:h-56 flex items-center justify-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
        Chưa có dữ liệu ứng tuyển trong khoảng thời gian này.
      </div>
    );
  }

  const maxVal = Math.max(...data.map((d) => d.value), metricType === "matchScore" ? 100 : 2);
  const minVal = 0;

  const width = 1000;
  const height = 190;
  const paddingX = 48;
  const paddingY = 26;

  const points = data.map((d, i) => {
    const x =
      data.length === 1
        ? width / 2
        : paddingX + (i / (data.length - 1)) * (width - 2 * paddingX);
    const range = maxVal - minVal === 0 ? 1 : maxVal - minVal;
    const y = height - paddingY - ((d.value - minVal) / range) * (height - 2 * paddingY);
    return { x, y, ...d };
  });

  const pathD = points.reduce((acc, p, i) => {
    if (i === 0) return `M ${p.x} ${p.y}`;
    const prev = points[i - 1];
    const cx1 = prev.x + (p.x - prev.x) / 2;
    const cy1 = prev.y;
    const cx2 = prev.x + (p.x - prev.x) / 2;
    const cy2 = p.y;
    return `${acc} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${p.x} ${p.y}`;
  }, "");

  const areaD = `${pathD} L ${points[points.length - 1].x} ${height - paddingY} L ${points[0].x} ${height - paddingY} Z`;
  const strokeColor = metricType === "matchScore" ? "#4f46e5" : "#009951";

  return (
    <div className="relative w-full overflow-hidden select-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-48 sm:h-56 overflow-visible"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="recruiterChartGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Reference grid lines + labels */}
        <text x={8} y={paddingY + 4} className="fill-slate-400 text-[10px] font-mono">
          {maxVal}{metricType === "matchScore" ? "%" : ""}
        </text>
        <line
          x1={paddingX}
          y1={paddingY}
          x2={width - paddingX}
          y2={paddingY}
          stroke="#e2e8f0"
          strokeDasharray="4 4"
          strokeWidth="1"
        />
        <text x={8} y={height / 2 + 4} className="fill-slate-400 text-[10px] font-mono">
          {Math.round(maxVal / 2)}{metricType === "matchScore" ? "%" : ""}
        </text>
        <line
          x1={paddingX}
          y1={height / 2}
          x2={width - paddingX}
          y2={height / 2}
          stroke="#f1f5f9"
          strokeDasharray="4 4"
          strokeWidth="1"
        />
        <text x={8} y={height - paddingY + 4} className="fill-slate-400 text-[10px] font-mono">
          0{metricType === "matchScore" ? "%" : ""}
        </text>
        <line
          x1={paddingX}
          y1={height - paddingY}
          x2={width - paddingX}
          y2={height - paddingY}
          stroke="#cbd5e1"
          strokeWidth="1"
        />

        {points.length > 1 && <path d={areaD} fill="url(#recruiterChartGrad)" />}
        {points.length > 1 && (
          <path
            d={pathD}
            fill="none"
            stroke={strokeColor}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {points.map((p, i) => (
          <g key={i}>
            <circle
              cx={p.x}
              cy={p.y}
              r={hoverIndex === i ? 6 : 4}
              className={`fill-white stroke-2 transition-all duration-150 cursor-pointer ${
                metricType === "matchScore" ? "stroke-indigo-600" : "stroke-[#009951]"
              }`}
              onMouseEnter={() => setHoverIndex(i)}
              onMouseLeave={() => setHoverIndex(null)}
            />
            <text x={p.x} y={height - 6} textAnchor="middle" className="fill-slate-400 text-[11px] font-mono">
              {p.label}
            </text>
          </g>
        ))}

        {hoverIndex !== null && points[hoverIndex] && (
          <line
            x1={points[hoverIndex].x}
            y1={paddingY}
            x2={points[hoverIndex].x}
            y2={height - paddingY}
            stroke={strokeColor}
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />
        )}
      </svg>

      {hoverIndex !== null && points[hoverIndex] && (
        <div
          className="absolute pointer-events-none top-0 bg-emerald-950 border border-emerald-700/70 text-white px-3 py-1.5 rounded-xl shadow-lg text-xs transform -translate-x-1/2 transition-all duration-150 z-20"
          style={{ left: `${(points[hoverIndex].x / width) * 100}%` }}
        >
          <div className="font-mono font-bold text-emerald-200">
            {points[hoverIndex].value}
            {metricType === "matchScore" ? "%" : " hồ sơ"}
          </div>
          <div className="text-[10px] text-emerald-100/80 whitespace-nowrap">
            {points[hoverIndex].label} • {points[hoverIndex].secondary}
          </div>
        </div>
      )}
    </div>
  );
}

export default function RecruiterDashboardPage() {
  const { recruiter, subscription } = useAppStore();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [rawJobs, setRawJobs] = useState<BackendJobResponse[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState<"today" | "7d" | "30d">("7d");
  const [activeChartMetric, setActiveChartMetric] = useState<"applications" | "matchScore">("applications");
  const [referenceNow] = useState(() => Date.now());

  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatInitialPrompt, setChatInitialPrompt] = useState<string | undefined>(undefined);

  useEffect(() => {
    const fetchDashboardData = async () => {
      setLoading(true);
      try {
        const myJobs = await listMyCompanyJobsApi();
        if (Array.isArray(myJobs)) {
          setRawJobs(myJobs);
          const adaptedJobs = myJobs.map((b) => adaptBackendJob(b));
          setJobs(adaptedJobs);
          const companyNameMap = new Map(myJobs.map((j) => [j.id, j.companyName]));

          try {
            const companyApps = await listCompanyApplicationsApi({ size: 200, sort: "createdAt,desc" });
            if (companyApps && Array.isArray(companyApps.content)) {
              setApplications(
                companyApps.content.map((bApp) =>
                  adaptBackendApplication(bApp, { companyName: companyNameMap.get(bApp.jobId) || recruiter.companyName })
                )
              );
              setLoading(false);
              return;
            }
          } catch {
            // Fallback to per-job fetch
          }

          const appPromises = myJobs.map(async (j) => {
            try {
              const res = await listJobApplicationsApi(j.id, { size: 50 });
              return res.content.map((bApp) =>
                adaptBackendApplication(bApp, { companyName: j.companyName })
              );
            } catch {
              return [];
            }
          });
          const nested = await Promise.all(appPromises);
          setApplications(nested.flat());
          setLoading(false);
          return;
        }
      } catch {
        // Backend unavailable
      }
      setRawJobs([]);
      setJobs([]);
      setApplications([]);
      setLoading(false);
    };

    fetchDashboardData();
  }, [recruiter.companyName]);

  const openChatWithPrompt = (prompt: string) => {
    setChatInitialPrompt(prompt);
    setIsChatOpen(true);
  };

  // Real computed KPIs (zero fake defaults)
  const publishedJobsCount = useMemo(
    () => rawJobs.filter((j) => j.jobStatus === "PUBLISHED" && j.isActive).length,
    [rawJobs]
  );
  const draftJobsCount = useMemo(
    () => rawJobs.filter((j) => j.jobStatus === "DRAFT").length,
    [rawJobs]
  );
  const totalApplicantsCount = applications.length;
  const highMatchCount = useMemo(
    () => applications.filter((a) => a.matchScore >= 85).length,
    [applications]
  );
  const scoredApplications = useMemo(
    () => applications.filter((a) => a.matchScore > 0),
    [applications]
  );
  const avgMatchScore = useMemo(() => {
    if (scoredApplications.length === 0) return null;
    const sum = scoredApplications.reduce((acc, a) => acc + a.matchScore, 0);
    return Math.round((sum / scoredApplications.length) * 10) / 10;
  }, [scoredApplications]);

  const recent7dApplicants = useMemo(() => {
    const cutoff = referenceNow - 7 * 86400000;
    return applications.filter((a) => new Date(a.appliedAt).getTime() >= cutoff).length;
  }, [applications, referenceNow]);

  const screeningCount = useMemo(
    () => applications.filter((a) => a.status === "Screening").length,
    [applications]
  );
  const interviewCount = useMemo(
    () => applications.filter((a) => a.status === "Interview").length,
    [applications]
  );
  const offerCount = useMemo(
    () => applications.filter((a) => a.status === "Offered").length,
    [applications]
  );
  const rejectedCount = useMemo(
    () => applications.filter((a) => a.status === "Rejected").length,
    [applications]
  );

  const pctOfTotal = (count: number) =>
    totalApplicantsCount > 0 ? Math.round((count / totalApplicantsCount) * 100) : 0;

  const funnelStages = [
    { name: "Hồ sơ tiếp nhận", count: totalApplicantsCount, pct: totalApplicantsCount > 0 ? 100 : 0, barClass: "bg-slate-600", href: "/recruiter/applicants" },
    { name: "Đang sàng lọc", count: screeningCount, pct: pctOfTotal(screeningCount), barClass: "bg-blue-500", href: "/recruiter/applicants?status=Screening" },
    { name: "Phỏng vấn", count: interviewCount, pct: pctOfTotal(interviewCount), barClass: "bg-indigo-500", href: "/recruiter/applicants?status=Interview" },
    { name: "Trúng tuyển / Offer", count: offerCount, pct: pctOfTotal(offerCount), barClass: "bg-[#009951]", href: "/recruiter/applicants?status=Offered" },
    { name: "Chưa phù hợp", count: rejectedCount, pct: pctOfTotal(rejectedCount), barClass: "bg-rose-400", href: "/recruiter/applicants?status=Rejected" },
  ];

  // Dynamic chart series computed from real applications timestamps & scores
  const chartData: ChartDatum[] = useMemo(() => {
    const now = new Date();
    if (timeRange === "today") {
      const buckets = [0, 4, 8, 12, 16, 20];
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      return buckets.map((hour) => {
        const from = startOfDay + hour * 3600000;
        const to = from + 4 * 3600000;
        const inBucket = applications.filter((a) => {
          const t = new Date(a.appliedAt).getTime();
          return t >= from && t < to;
        });
        if (activeChartMetric === "applications") {
          return {
            label: `${String(hour).padStart(2, "0")}:00`,
            value: inBucket.length,
            secondary: "Hồ sơ nhận được",
          };
        }
        const scored = inBucket.filter((a) => a.matchScore > 0);
        const avg = scored.length > 0 ? Math.round(scored.reduce((s, a) => s + a.matchScore, 0) / scored.length) : 0;
        return {
          label: `${String(hour).padStart(2, "0")}:00`,
          value: avg,
          secondary: scored.length > 0 ? `${scored.length} hồ sơ có điểm` : "Chưa có điểm",
        };
      });
    }

    if (timeRange === "7d") {
      return Array.from({ length: 7 }).map((_, idx) => {
        const d = new Date(now);
        d.setDate(now.getDate() - (6 - idx));
        const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
        const dayEnd = dayStart + 86400000;
        const inDay = applications.filter((a) => {
          const t = new Date(a.appliedAt).getTime();
          return t >= dayStart && t < dayEnd;
        });
        const label = idx === 6 ? "Hôm nay" : `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
        if (activeChartMetric === "applications") {
          return { label, value: inDay.length, secondary: "Hồ sơ trong ngày" };
        }
        const scored = inDay.filter((a) => a.matchScore > 0);
        const avg = scored.length > 0 ? Math.round(scored.reduce((s, a) => s + a.matchScore, 0) / scored.length) : 0;
        return {
          label,
          value: avg,
          secondary: scored.length > 0 ? `${scored.length} hồ sơ có điểm` : "Chưa có điểm",
        };
      });
    }

    // 30d -> 4 weeks
    return Array.from({ length: 4 }).map((_, idx) => {
      const weeksAgo = 3 - idx;
      const end = referenceNow - weeksAgo * 7 * 86400000;
      const start = end - 7 * 86400000;
      const inWeek = applications.filter((a) => {
        const t = new Date(a.appliedAt).getTime();
        return t >= start && t <= end;
      });
      const label = `Tuần ${idx + 1}`;
      if (activeChartMetric === "applications") {
        return { label, value: inWeek.length, secondary: "Tổng hồ sơ trong tuần" };
      }
      const scored = inWeek.filter((a) => a.matchScore > 0);
      const avg = scored.length > 0 ? Math.round(scored.reduce((s, a) => s + a.matchScore, 0) / scored.length) : 0;
      return {
        label,
        value: avg,
        secondary: scored.length > 0 ? `${scored.length} hồ sơ có điểm` : "Chưa có điểm",
      };
    });
  }, [applications, timeRange, activeChartMetric, referenceNow]);

  const chartPeriodTotal = useMemo(
    () => chartData.reduce((acc, d) => acc + d.value, 0),
    [chartData]
  );
  const chartPeakValue = useMemo(
    () => Math.max(...chartData.map((d) => d.value), 0),
    [chartData]
  );

  const displayJobs = useMemo(
    () => jobs.filter((j) => j.status === "PUBLISHED").slice(0, 5),
    [jobs]
  );

  const topCandidates = useMemo(
    () =>
      [...applications]
        .sort((a, b) => b.matchScore - a.matchScore)
        .slice(0, 5),
    [applications]
  );

  const displayCompanyName =
    recruiter.companyName?.trim() || rawJobs[0]?.companyName || "Doanh nghiệp của bạn";
  const displayRecruiterName = recruiter.name?.trim() || "Nhà tuyển dụng";
  const hasRealAvatar =
    recruiter.avatar &&
    recruiter.avatar.trim() &&
    !recruiter.avatar.includes("ui-avatars.com");
  const recruiterInitials = displayRecruiterName
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const needsOnboarding = publishedJobsCount === 0 || totalApplicantsCount === 0;
  const hasCompanyConfigured = Boolean(recruiter.companyId || recruiter.companyName?.trim());

  return (
    <div className="bg-slate-50/70 min-h-screen flex-1">
      {/* Floating Real Gemini AI Assistant (3D Robot Avatar synced) */}
      <RecruiterAIChatbox
        isOpen={isChatOpen}
        onOpen={() => setIsChatOpen(true)}
        onClose={() => setIsChatOpen(false)}
        initialPrompt={chatInitialPrompt}
        recruiterName={displayRecruiterName}
        companyName={displayCompanyName}
        contextData={{
          publishedJobs: publishedJobsCount,
          totalApplicants: totalApplicantsCount,
          highMatchCount,
          interviewCount,
        }}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Executive Deep Emerald Aurora Command Hero */}
        <section className="relative rounded-3xl bg-gradient-to-br from-[#041f18] via-[#06382b] to-[#0f172a] p-6 sm:p-8 text-white shadow-xl border border-emerald-800/40 overflow-hidden">
          <div className="absolute -right-14 -top-14 w-80 h-80 rounded-full bg-emerald-400/15 blur-3xl pointer-events-none" />
          <div className="absolute left-1/3 -bottom-20 w-72 h-72 rounded-full bg-teal-400/10 blur-3xl pointer-events-none" />

          {/* Subtle Architectural Chevron Accent */}
          <svg
            aria-hidden="true"
            className="hidden md:block absolute right-6 bottom-0 h-full w-64 text-emerald-400/10 pointer-events-none"
            viewBox="0 0 260 220"
            fill="none"
          >
            <path d="M60 20L150 110L60 200" stroke="currentColor" strokeWidth="1.5" />
            <path d="M120 20L210 110L120 200" stroke="currentColor" strokeWidth="1.5" />
          </svg>

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            {/* Recruiter Identity & Status */}
            <div className="flex items-start sm:items-center gap-4 sm:gap-5">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden bg-emerald-900/80 border-2 border-emerald-400/40 flex items-center justify-center shrink-0 shadow-lg">
                {hasRealAvatar ? (
                  <img
                    src={recruiter.avatar}
                    alt={displayRecruiterName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <span className="text-xl font-black text-emerald-200 tracking-tight">
                    {recruiterInitials || "HR"}
                  </span>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <Link
                    href="/recruiter/company"
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-400/15 hover:bg-emerald-400/25 border border-emerald-400/30 text-emerald-200 text-[11px] font-bold transition"
                  >
                    <Building2 className="w-3 h-3 text-emerald-300" />
                    <span>{displayCompanyName}</span>
                  </Link>
                  <Link
                    href="/pricing"
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/30 text-amber-200 text-[11px] font-bold hover:bg-amber-400/25 transition"
                  >
                    <Crown className="w-3 h-3 text-amber-300" />
                    <span>
                      {subscription?.planTier === "PRO" || subscription?.planTier === "BUSINESS"
                        ? subscription.planName || "Business Pro"
                        : "Talent Starter"}
                    </span>
                  </Link>
                </div>

                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                  Chào {displayRecruiterName} — Trung tâm Tuyển dụng
                </h1>

                <p className="text-xs sm:text-sm text-emerald-100/80 max-w-2xl">
                  {loading
                    ? "Đang đồng bộ dữ liệu tin tuyển dụng và hồ sơ từ máy chủ..."
                    : totalApplicantsCount > 0
                    ? `Đang quản lý ${jobs.length} tin tuyển dụng với ${totalApplicantsCount} hồ sơ ứng tuyển và ${highMatchCount} ứng viên đạt chuẩn AI ≥ 85%.`
                    : `Không gian điều hành sẵn sàng cho ${displayCompanyName}. Đăng tin đầu tiên hoặc hoàn thiện hồ sơ doanh nghiệp để AI tự động sàng lọc nhân tài.`}
                </p>
              </div>
            </div>

            {/* Command Controls */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <div className="inline-flex items-center p-1 bg-white/10 backdrop-blur-md rounded-xl border border-white/15 text-xs font-medium">
                {(["today", "7d", "30d"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setTimeRange(r)}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                      timeRange === r
                        ? "bg-white text-emerald-950 font-bold shadow-sm"
                        : "text-emerald-100/80 hover:text-white"
                    }`}
                  >
                    {r === "today" ? "Hôm nay" : r === "7d" ? "7 ngày" : "30 ngày"}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  openChatWithPrompt(
                    `Công ty ${displayCompanyName} hiện có ${publishedJobsCount} tin đang tuyển và ${totalApplicantsCount} hồ sơ ứng tuyển. Hãy gợi ý cách tối ưu quy trình sàng lọc và thu hút ứng viên phù hợp hơn.`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white border border-white/15 font-semibold text-xs rounded-xl transition cursor-pointer backdrop-blur-md"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
                <span>Hỏi AI Advisor</span>
              </button>

              <Link
                href="/recruiter/jobs/new"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#009951] hover:bg-[#008043] text-white font-bold text-xs rounded-xl transition shadow-lg shadow-emerald-950/40"
              >
                <Plus className="w-4 h-4" />
                <span>Đăng tin mới</span>
              </Link>
            </div>
          </div>

          {/* Bottom Glass Telemetry Bar inside Hero */}
          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-3 mt-6 pt-5 border-t border-white/10">
            <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-3 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/75">
                  Điểm tương thích AI TB
                </div>
                <div className="text-lg font-black font-mono text-white mt-0.5">
                  {avgMatchScore !== null ? `${avgMatchScore}%` : "Chờ dữ liệu"}
                </div>
              </div>
              <div className="w-9 h-9 rounded-xl bg-emerald-400/15 text-emerald-300 flex items-center justify-center">
                <Target className="w-4 h-4" />
              </div>
            </div>

            <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-3 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/75">
                  Tỷ lệ vào vòng Phỏng vấn
                </div>
                <div className="text-lg font-black font-mono text-white mt-0.5">
                  {pctOfTotal(interviewCount + offerCount)}%
                </div>
              </div>
              <div className="w-9 h-9 rounded-xl bg-indigo-400/15 text-indigo-200 flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>

            <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/75">
                  Tin nháp & AI Copilot
                </div>
                <div className="text-lg font-black font-mono text-white mt-0.5">
                  {draftJobsCount} tin nháp
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  openChatWithPrompt(
                    "Hãy gợi ý bộ câu hỏi phỏng vấn kỹ thuật & hành vi theo khung STAR để đánh giá nhanh ứng viên tiềm năng hàng đầu."
                  )
                }
                className="text-[11px] font-bold text-emerald-200 hover:text-white bg-white/10 hover:bg-white/20 px-2.5 py-1.5 rounded-lg transition cursor-pointer shrink-0"
              >
                Sinh câu hỏi AI →
              </button>
            </div>
          </div>
        </section>

        {/* Quick-Start Launchpad when Workspace is New / Empty, or Compact Copilot Bar when Active */}
        {!loading && needsOnboarding ? (
          <section className="bg-white rounded-3xl border border-emerald-200/80 shadow-xs p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#00875a]">
                  <Wand2 className="w-3.5 h-3.5" />
                  Khởi chạy Quy trình Tuyển dụng AI (3 Bước)
                </span>
                <h2 className="text-base font-bold text-slate-900 mt-0.5">
                  Hoàn thiện các bước dưới đây để hệ thống AI bắt đầu tìm kiếm & chấm điểm ứng viên
                </h2>
              </div>
              <button
                type="button"
                onClick={() =>
                  openChatWithPrompt(
                    `Hãy giúp công ty ${displayCompanyName} lên kế hoạch đăng tin và sàng lọc ứng viên hiệu quả trong tuần đầu tiên.`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#00875a] border border-emerald-200 text-xs font-bold transition cursor-pointer shrink-0"
              >
                <MessageSquareCode className="w-3.5 h-3.5" />
                <span>Nhờ Trợ lý AI tư vấn</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Link
                href="/recruiter/company"
                className="group p-4 rounded-2xl border border-slate-200/90 hover:border-emerald-300 bg-slate-50/50 hover:bg-emerald-50/30 transition flex items-start gap-3"
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    hasCompanyConfigured
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {hasCompanyConfigured ? <CheckCircle2 className="w-4 h-4" /> : <Building2 className="w-4 h-4" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 group-hover:text-[#00875a]">
                      1. Hồ sơ Doanh nghiệp
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#00875a]" />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                    {hasCompanyConfigured
                      ? `Đã thiết lập "${displayCompanyName}". Cập nhật mô tả & website để thu hút ứng viên.`
                      : "Cập nhật tên doanh nghiệp, website và giới thiệu văn hóa công ty."}
                  </p>
                </div>
              </Link>

              <Link
                href="/recruiter/jobs/new"
                className="group p-4 rounded-2xl border border-slate-200/90 hover:border-emerald-300 bg-slate-50/50 hover:bg-emerald-50/30 transition flex items-start gap-3"
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    publishedJobsCount > 0
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-amber-100 text-amber-700"
                  }`}
                >
                  {publishedJobsCount > 0 ? <CheckCircle2 className="w-4 h-4" /> : <FileEdit className="w-4 h-4" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 group-hover:text-[#00875a]">
                      2. Đăng tin chuẩn AI JD
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#00875a]" />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                    {publishedJobsCount > 0
                      ? `Đang mở ${publishedJobsCount} tin tuyển dụng công khai.`
                      : "Dùng mẫu có sẵn hoặc AI JD Studio để xuất bản tin chỉ trong 1 phút."}
                  </p>
                </div>
              </Link>

              <Link
                href="/recruiter/applicants"
                className="group p-4 rounded-2xl border border-slate-200/90 hover:border-emerald-300 bg-slate-50/50 hover:bg-emerald-50/30 transition flex items-start gap-3"
              >
                <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                  <Layers className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 group-hover:text-[#00875a]">
                      3. Sàng lọc & Xếp hạng AI
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#00875a]" />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                    Tự động chấm điểm tương thích CV-JD, phân tích Red Flags và bộ câu hỏi Bar-Raiser.
                  </p>
                </div>
              </Link>
            </div>
          </section>
        ) : null}

        {/* 4 Core KPI Summary Cards (Interactive & Real Data) */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Link
            href="/recruiter/jobs"
            className="group relative overflow-hidden rounded-2xl border border-slate-200/90 hover:border-emerald-300 bg-white p-5 shadow-xs hover:shadow-md transition-all"
          >
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#009951] to-teal-400" />
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Tin đang tuyển
              </span>
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#00875a] border border-emerald-200/70 flex items-center justify-center group-hover:scale-105 transition">
                <Briefcase className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-3xl font-black font-mono text-slate-950">{publishedJobsCount}</div>
              <span className="inline-flex items-center text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                /{jobs.length} tổng
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-2 flex items-center justify-between">
              <span>Đang hiển thị công khai</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#00875a]" />
            </div>
          </Link>

          <Link
            href="/recruiter/applicants"
            className="group relative overflow-hidden rounded-2xl border border-slate-200/90 hover:border-blue-300 bg-white p-5 shadow-xs hover:shadow-md transition-all"
          >
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 to-cyan-400" />
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Hồ sơ tiếp nhận
              </span>
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 border border-blue-200/70 flex items-center justify-center group-hover:scale-105 transition">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-3xl font-black font-mono text-slate-950">{totalApplicantsCount}</div>
              <span className="inline-flex items-center text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full">
                +{recent7dApplicants} / 7 ngày
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-2 flex items-center justify-between">
              <span>Tất cả đơn ứng tuyển</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600" />
            </div>
          </Link>

          <Link
            href="/recruiter/applicants?minScore=80"
            className="group relative overflow-hidden rounded-2xl border border-slate-200/90 hover:border-amber-300 bg-white p-5 shadow-xs hover:shadow-md transition-all"
          >
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500 to-orange-400" />
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                AI Match ≥ 85%
              </span>
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 border border-amber-200/70 flex items-center justify-center group-hover:scale-105 transition">
                <Sparkles className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-3xl font-black font-mono text-amber-700">{highMatchCount}</div>
              <span className="inline-flex items-center text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                {pctOfTotal(highMatchCount)}% tổng HS
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-2 flex items-center justify-between">
              <span>Ứng viên tiềm năng cao</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-600" />
            </div>
          </Link>

          <Link
            href="/recruiter/applicants?status=Interview"
            className="group relative overflow-hidden rounded-2xl border border-slate-200/90 hover:border-indigo-300 bg-white p-5 shadow-xs hover:shadow-md transition-all"
          >
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-indigo-500 to-violet-400" />
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Đang phỏng vấn
              </span>
              <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200/70 flex items-center justify-center group-hover:scale-105 transition">
                <Video className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-3xl font-black font-mono text-indigo-700">{interviewCount}</div>
              <span className="inline-flex items-center text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                {offerCount} đã Offer
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-2 flex items-center justify-between">
              <span>Theo dõi lịch phỏng vấn</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600" />
            </div>
          </Link>
        </section>

        {/* Middle Section: Analytics Curve + Interactive Hiring Funnel */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 p-6 rounded-3xl border border-slate-200/90 bg-white shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Hiệu suất Tiếp nhận Hồ sơ</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tổng hợp trực tiếp từ dữ liệu đơn ứng tuyển thực tế
                </p>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-mono bg-slate-50 border border-slate-200/80 px-2.5 py-1 rounded-xl text-slate-600">
                  <span>
                    {activeChartMetric === "applications" ? "Tổng kỳ:" : "Đỉnh TB:"}{" "}
                    <strong className="text-slate-900">
                      {activeChartMetric === "applications"
                        ? `${chartPeriodTotal} HS`
                        : `${chartPeakValue}%`}
                    </strong>
                  </span>
                </div>

                <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200/80 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setActiveChartMetric("applications")}
                    className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                      activeChartMetric === "applications"
                        ? "bg-white text-slate-950 shadow-xs font-bold"
                        : "text-slate-600 hover:text-slate-950"
                    }`}
                  >
                    Số hồ sơ
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveChartMetric("matchScore")}
                    className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                      activeChartMetric === "matchScore"
                        ? "bg-white text-slate-950 shadow-xs font-bold"
                        : "text-slate-600 hover:text-slate-950"
                    }`}
                  >
                    Điểm Match TB
                  </button>
                </div>
              </div>
            </div>

            <MinimalAnalyticsChart data={chartData} metricType={activeChartMetric} />
          </div>

          {/* Interactive Hiring Funnel Panel */}
          <div className="lg:col-span-5 p-6 rounded-3xl border border-slate-200/90 bg-white shadow-xs space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">Phễu Tuyển dụng</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Bấm từng giai đoạn để lọc nhanh danh sách ứng viên
                </p>
              </div>
              <Link
                href="/recruiter/applicants"
                className="text-xs font-bold text-[#00875a] hover:underline shrink-0"
              >
                Chi tiết →
              </Link>
            </div>

            <div className="space-y-3.5">
              {funnelStages.map((stage) => (
                <Link
                  key={stage.name}
                  href={stage.href}
                  className="block group rounded-xl p-2 -mx-2 hover:bg-slate-50 transition"
                >
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-semibold text-slate-800 group-hover:text-[#00875a] transition">
                      {stage.name}
                    </span>
                    <div className="space-x-2 font-mono">
                      <span className="font-bold text-slate-950">{stage.count}</span>
                      <span className="text-slate-400">({stage.pct}%)</span>
                    </div>
                  </div>
                  <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${stage.barClass}`}
                      style={{ width: `${Math.max(stage.pct, stage.count > 0 ? 4 : 0)}%` }}
                    />
                  </div>
                </Link>
              ))}
            </div>

            <div className="pt-3 text-xs text-slate-500 border-t border-slate-100 flex items-center justify-between">
              <span>
                Tỷ lệ nhận Offer:{" "}
                <strong className="text-emerald-700">{pctOfTotal(offerCount)}%</strong>
              </span>
              <span className="font-mono font-semibold text-slate-700">
                Tổng: {totalApplicantsCount} hồ sơ
              </span>
            </div>
          </div>
        </section>

        {/* Bottom Section: Published Jobs & Top Matching Candidates */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Open Jobs */}
          <div className="lg:col-span-7 rounded-3xl border border-slate-200/90 bg-white shadow-xs p-6 space-y-4">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Tin tuyển dụng đang mở</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Theo dõi vị trí đang hiển thị và số lượng hồ sơ ứng tuyển thực tế
                </p>
              </div>
              <Link
                href="/recruiter/jobs"
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-[#00875a] text-xs font-bold transition shrink-0"
              >
                Xem tất cả →
              </Link>
            </div>

            {displayJobs.length === 0 ? (
              <div className="py-10 px-4 text-center rounded-2xl bg-slate-50/80 border border-dashed border-slate-200 space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-[#00875a] border border-emerald-200/80 flex items-center justify-center mx-auto">
                  <Briefcase className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    Chưa có tin tuyển dụng nào đang mở công khai
                  </p>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                    Sử dụng Studio Đăng tin AI để soạn JD chuyên nghiệp và tiếp cận ứng viên phù hợp.
                  </p>
                </div>
                <Link
                  href="/recruiter/jobs/new"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#009951] hover:bg-[#008043] text-white text-xs font-bold rounded-xl shadow-xs transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Đăng tin tuyển dụng ngay</span>
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {displayJobs.map((job) => (
                  <div
                    key={job.id}
                    className="p-3.5 rounded-2xl border border-slate-200/80 hover:border-emerald-300 bg-slate-50/40 hover:bg-emerald-50/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-xl border border-slate-200 bg-white p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                        <img
                          src={job.companyLogo}
                          alt={job.companyName || job.company}
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 truncate">{job.title}</div>
                        <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-500 mt-1">
                          <span>{job.location}</span>
                          <span>•</span>
                          <span>{job.workplaceType}</span>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-[#00875a] font-bold border border-emerald-200/70">
                            {formatSalary(job.minSalary, job.maxSalary)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-center">
                      <span className="text-xs font-mono font-bold text-slate-700 bg-white px-2.5 py-1 rounded-xl border border-slate-200">
                        {job.applicantCount ?? job.applicantsCount ?? 0} hồ sơ
                      </span>
                      <Link
                        href={`/recruiter/applicants?jobId=${job.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#009951] hover:bg-[#008043] text-white text-xs font-bold transition shadow-2xs"
                      >
                        <span>Ứng viên</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Top Matching Candidates */}
          <div className="lg:col-span-5 rounded-3xl border border-slate-200/90 bg-white shadow-xs p-6 space-y-4">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Ứng viên tương thích cao</h3>
                <p className="text-xs text-slate-500 mt-0.5">Xếp hạng theo điểm AI Match thực tế</p>
              </div>
              <Link
                href="/recruiter/applicants"
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-[#00875a] text-xs font-bold transition shrink-0"
              >
                Tất cả →
              </Link>
            </div>

            {topCandidates.length === 0 ? (
              <div className="py-10 px-4 text-center rounded-2xl bg-slate-50/80 border border-dashed border-slate-200 space-y-2.5">
                <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 border border-blue-200/80 flex items-center justify-center mx-auto">
                  <Users className="w-5 h-5" />
                </div>
                <p className="text-sm font-bold text-slate-900">Chưa có ứng viên nào nộp hồ sơ</p>
                <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                  Khi có ứng viên nộp CV vào tin đang mở, AI sẽ tự động chấm điểm và xếp hạng tại đây.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {topCandidates.map((cand) => (
                  <Link
                    key={cand.id}
                    href={`/recruiter/applicants?jobId=${cand.jobId}`}
                    className="p-3 rounded-2xl border border-slate-200/80 hover:border-emerald-300 bg-slate-50/40 hover:bg-emerald-50/20 flex items-center justify-between gap-3 transition group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={cand.candidateAvatar}
                        alt={cand.candidateName}
                        className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0 bg-slate-100"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 group-hover:text-[#00875a] truncate transition">
                          {cand.candidateName}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1 min-w-0">
                          <span className="truncate">{cand.jobTitle}</span>
                          <span className="shrink-0 whitespace-nowrap">
                            • {cand.appliedAt ? formatDate(cand.appliedAt) : "Gần đây"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <span
                      className={`text-xs font-mono font-bold px-2.5 py-1 rounded-full border shrink-0 ${
                        cand.matchScore >= 85
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : cand.matchScore >= 65
                          ? "bg-blue-50 text-blue-700 border-blue-200"
                          : "bg-slate-100 text-slate-700 border-slate-200"
                      }`}
                    >
                      {cand.matchScore > 0 ? `${cand.matchScore}%` : "Đang chấm"}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
