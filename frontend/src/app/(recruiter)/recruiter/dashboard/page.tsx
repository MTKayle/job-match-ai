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
import { Briefcase, Users, Sparkles, Video } from "lucide-react";

interface ChartDatum {
  label: string;
  value: number;
  secondary: string;
}

// Minimalist Monochrome SVG Line Chart built dynamically from real applications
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
      <div className="h-44 sm:h-52 flex items-center justify-center rounded-xl bg-zinc-50 border border-dashed border-zinc-200 text-xs text-zinc-500">
        Chưa có dữ liệu ứng tuyển trong khoảng thời gian này.
      </div>
    );
  }

  const maxVal = Math.max(...data.map((d) => d.value), 1);
  const minVal = 0;

  const width = 1000;
  const height = 180;
  const paddingX = 40;
  const paddingY = 25;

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

  const areaD = `${pathD} L ${points[points.length - 1].x} ${height} L ${points[0].x} ${height} Z`;

  return (
    <div className="relative w-full overflow-hidden select-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-44 sm:h-52 overflow-visible"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="recruiterChartGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={metricType === "matchScore" ? "#4f46e5" : "#059669"} stopOpacity="0.2" />
            <stop offset="100%" stopColor={metricType === "matchScore" ? "#4f46e5" : "#059669"} stopOpacity="0.0" />
          </linearGradient>
        </defs>

        <line x1={paddingX} y1={paddingY} x2={width - paddingX} y2={paddingY} stroke="#f4f4f5" strokeDasharray="3 3" strokeWidth="1" />
        <line x1={paddingX} y1={height / 2} x2={width - paddingX} y2={height / 2} stroke="#f4f4f5" strokeDasharray="3 3" strokeWidth="1" />
        <line x1={paddingX} y1={height - paddingY} x2={width - paddingX} y2={height - paddingY} stroke="#e4e4e7" strokeWidth="1" />

        {points.length > 1 && <path d={areaD} fill="url(#recruiterChartGrad)" />}
        {points.length > 1 && (
          <path
            d={pathD}
            fill="none"
            stroke={metricType === "matchScore" ? "#4f46e5" : "#059669"}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {points.map((p, i) => (
          <g key={i}>
            <circle
              cx={p.x}
              cy={p.y}
              r={hoverIndex === i ? 5.5 : 3.5}
              className={`fill-white stroke-2 transition-all duration-150 cursor-pointer ${
                metricType === "matchScore" ? "stroke-indigo-600" : "stroke-emerald-600"
              }`}
              onMouseEnter={() => setHoverIndex(i)}
              onMouseLeave={() => setHoverIndex(null)}
            />
            <text x={p.x} y={height - 6} textAnchor="middle" className="fill-zinc-400 text-[11px] font-mono">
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
            stroke={metricType === "matchScore" ? "#4f46e5" : "#059669"}
            strokeWidth="1"
            strokeDasharray="2 2"
          />
        )}
      </svg>

      {hoverIndex !== null && points[hoverIndex] && (
        <div
          className="absolute pointer-events-none -top-1 bg-zinc-900 text-white px-3 py-1.5 rounded-md shadow-md text-xs transform -translate-x-1/2 transition-all duration-150 z-20"
          style={{ left: `${(points[hoverIndex].x / width) * 100}%` }}
        >
          <div className="font-mono font-medium text-white">
            {points[hoverIndex].value}
            {metricType === "matchScore" ? "%" : " hồ sơ"}
          </div>
          <div className="text-[10px] text-zinc-400">
            {points[hoverIndex].label} • {points[hoverIndex].secondary}
          </div>
        </div>
      )}
    </div>
  );
}

export default function RecruiterDashboardPage() {
  const { recruiter } = useAppStore();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [rawJobs, setRawJobs] = useState<BackendJobResponse[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState<"today" | "7d" | "30d">("7d");
  const [activeChartMetric, setActiveChartMetric] = useState<"applications" | "matchScore">("applications");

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
    const cutoff = Date.now() - 7 * 86400000;
    return applications.filter((a) => new Date(a.appliedAt).getTime() >= cutoff).length;
  }, [applications]);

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
    { name: "Hồ sơ tiếp nhận", count: totalApplicantsCount, pct: totalApplicantsCount > 0 ? 100 : 0, barClass: "bg-slate-600" },
    { name: "Đang sàng lọc", count: screeningCount, pct: pctOfTotal(screeningCount), barClass: "bg-blue-500" },
    { name: "Phỏng vấn", count: interviewCount, pct: pctOfTotal(interviewCount), barClass: "bg-violet-500" },
    { name: "Trúng tuyển / Offer", count: offerCount, pct: pctOfTotal(offerCount), barClass: "bg-emerald-500" },
    { name: "Chưa phù hợp", count: rejectedCount, pct: pctOfTotal(rejectedCount), barClass: "bg-rose-400" },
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
      const end = Date.now() - weeksAgo * 7 * 86400000;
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
  }, [applications, timeRange, activeChartMetric]);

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
  const recruiterAvatar =
    recruiter.avatar?.trim() ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(displayRecruiterName)}&background=18181b&color=ffffff`;

  return (
    <div className="w-full px-4 sm:px-8 lg:px-12 xl:px-14 py-8 flex-1 space-y-8 bg-white min-h-screen text-zinc-900">
      {/* Floating Real Gemini AI Assistant */}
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

      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-zinc-200">
        <div>
          <div className="text-xs font-mono uppercase tracking-wider text-zinc-500">
            {displayCompanyName} • Tuyển dụng
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950 mt-1">
            Tổng quan Tuyển dụng
          </h1>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="inline-flex items-center p-0.5 bg-zinc-100 rounded-lg border border-zinc-200 text-xs font-medium">
            {(["today", "7d", "30d"] as const).map((r) => (
              <button
                key={r}
                onClick={() => setTimeRange(r)}
                className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                  timeRange === r
                    ? "bg-white text-zinc-950 shadow-xs font-semibold"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                {r === "today" ? "Hôm nay" : r === "7d" ? "7 ngày" : "30 ngày"}
              </button>
            ))}
          </div>

          <button
            onClick={() =>
              openChatWithPrompt(
                `Công ty ${displayCompanyName} hiện có ${publishedJobsCount} tin đang tuyển và ${totalApplicantsCount} hồ sơ ứng tuyển. Hãy gợi ý cách tối ưu quy trình sàng lọc và thu hút ứng viên phù hợp hơn.`
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-50/70 hover:bg-emerald-100/70 text-emerald-800 border border-emerald-200/80 font-semibold text-xs rounded-lg transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
            <span>Hỏi AI Assistant</span>
          </button>

          <Link
            href="/recruiter/jobs/new"
            className="px-4 py-1.5 bg-[#009951] hover:bg-[#008043] text-white font-semibold text-xs rounded-lg transition-colors shadow-xs"
          >
            Đăng tin mới
          </Link>
        </div>
      </div>

      {/* Welcome Briefing Card */}
      <div className="rounded-2xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50/45 via-white to-white p-6 space-y-4 shadow-2xs">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-4">
            <img
              src={recruiterAvatar}
              alt={displayRecruiterName}
              className="w-12 h-12 rounded-full object-cover border-2 border-emerald-200 shrink-0 shadow-xs"
            />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-zinc-950">Chào {displayRecruiterName}</h2>
                <span className="text-[11px] font-mono text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 font-semibold">
                  {displayCompanyName}
                </span>
              </div>
              <p className="text-xs text-zinc-600 mt-1">
                {loading
                  ? "Đang đồng bộ dữ liệu tuyển dụng từ máy chủ..."
                  : `Hệ thống đã ghi nhận ${totalApplicantsCount} hồ sơ ứng tuyển trên ${jobs.length} tin tuyển dụng. Hiện có ${highMatchCount} ứng viên đạt điểm tương thích AI từ 85% trở lên.`}
              </p>
            </div>
          </div>

          <button
            onClick={() =>
              openChatWithPrompt(
                "Hãy gợi ý bộ câu hỏi phỏng vấn kỹ thuật & hành vi để đánh giá nhanh ứng viên tiềm năng hàng đầu."
              )
            }
            className="text-xs font-semibold text-[#00875a] underline underline-offset-4 hover:text-[#006b47] whitespace-nowrap self-start sm:self-auto cursor-pointer"
          >
            Tạo câu hỏi phỏng vấn nhanh →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4 border-t border-emerald-100/80">
          <div>
            <div className="text-[11px] font-mono text-zinc-500 uppercase">Điểm tương thích AI TB</div>
            <div className="text-xl font-bold font-mono text-emerald-700 mt-0.5">
              {avgMatchScore !== null ? `${avgMatchScore}%` : "Chưa có dữ liệu"}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-mono text-zinc-500 uppercase">Tỷ lệ vào vòng Phỏng vấn</div>
            <div className="text-xl font-bold font-mono text-indigo-700 mt-0.5">
              {pctOfTotal(interviewCount + offerCount)}%
            </div>
          </div>
          <div>
            <div className="text-[11px] font-mono text-zinc-500 uppercase">Tin nháp chờ đăng</div>
            <div className="text-xl font-bold font-mono text-slate-900 mt-0.5">{draftJobsCount} tin</div>
          </div>
        </div>
      </div>

      {/* 4 Core KPI Summary Cards (100% Real Data with Semantic Icons) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl border border-emerald-200/80 bg-white hover:shadow-md transition-shadow space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase text-zinc-500 font-semibold">Tin đang tuyển</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/70 flex items-center justify-center">
              <Briefcase className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-bold font-mono text-slate-950">{publishedJobsCount}</div>
          <div className="text-xs text-zinc-500">Đang hiển thị công khai ({jobs.length} tổng số tin)</div>
        </div>

        <div className="p-5 rounded-2xl border border-blue-200/80 bg-white hover:shadow-md transition-shadow space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase text-zinc-500 font-semibold">Hồ sơ tiếp nhận</span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 border border-blue-200/70 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-bold font-mono text-slate-950">{totalApplicantsCount}</div>
          <div className="text-xs text-blue-700 font-medium">+{recent7dApplicants} hồ sơ trong 7 ngày qua</div>
        </div>

        <div className="p-5 rounded-2xl border border-amber-200/80 bg-white hover:shadow-md transition-shadow space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase text-zinc-500 font-semibold">AI Match ≥ 85%</span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 border border-amber-200/70 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-bold font-mono text-amber-700">{highMatchCount}</div>
          <div className="text-xs text-zinc-500">Ứng viên tiềm năng cao</div>
        </div>

        <div className="p-5 rounded-2xl border border-violet-200/80 bg-white hover:shadow-md transition-shadow space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase text-zinc-500 font-semibold">Đang phỏng vấn</span>
            <div className="w-8 h-8 rounded-xl bg-violet-50 text-violet-600 border border-violet-200/70 flex items-center justify-center">
              <Video className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-bold font-mono text-violet-700">{interviewCount}</div>
          <div className="text-xs text-emerald-700 font-medium">{offerCount} ứng viên đã nhận Offer</div>
        </div>
      </div>

      {/* Middle Section: Dynamic Analytics Chart + Real Hiring Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 p-6 rounded-xl border border-zinc-200 bg-white space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-zinc-950">Hiệu suất Tiếp nhận Hồ sơ</h3>
              <p className="text-xs text-zinc-500">Tổng hợp trực tiếp từ dữ liệu đơn ứng tuyển thực tế</p>
            </div>

            <div className="inline-flex p-0.5 bg-zinc-100 rounded-md border border-zinc-200 text-xs font-medium">
              <button
                onClick={() => setActiveChartMetric("applications")}
                className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                  activeChartMetric === "applications"
                    ? "bg-white text-zinc-950 shadow-xs font-semibold"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                Số hồ sơ
              </button>
              <button
                onClick={() => setActiveChartMetric("matchScore")}
                className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                  activeChartMetric === "matchScore"
                    ? "bg-white text-zinc-950 shadow-xs font-semibold"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                Điểm Match TB
              </button>
            </div>
          </div>

          <MinimalAnalyticsChart data={chartData} metricType={activeChartMetric} />
        </div>

        {/* Hiring Funnel Panel */}
        <div className="lg:col-span-5 p-6 rounded-xl border border-zinc-200 bg-white space-y-5">
          <div>
            <h3 className="text-sm font-bold text-zinc-950">Phễu Tuyển dụng (Hiring Pipeline)</h3>
            <p className="text-xs text-zinc-500">Tỷ lệ chuyển đổi thực tế qua từng giai đoạn</p>
          </div>

          <div className="space-y-4">
            {funnelStages.map((stage, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-zinc-800">{stage.name}</span>
                  <div className="space-x-2 font-mono">
                    <span className="font-bold text-zinc-950">{stage.count}</span>
                    <span className="text-zinc-400">({stage.pct}%)</span>
                  </div>
                </div>
                <div className="w-full bg-zinc-100 h-2 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${stage.barClass}`}
                    style={{ width: `${stage.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 text-[11px] text-zinc-500 border-t border-zinc-100 flex justify-between">
            <span>Tỷ lệ nhận Offer: {pctOfTotal(offerCount)}%</span>
            <span className="font-mono text-zinc-700">Tổng: {totalApplicantsCount} hồ sơ</span>
          </div>
        </div>
      </div>

      {/* Bottom Section: Published Jobs & Top Matching Candidates */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
          <div className="flex justify-between items-center pb-2 border-b border-zinc-100">
            <div>
              <h3 className="text-sm font-bold text-zinc-950">Tin tuyển dụng đang mở</h3>
              <p className="text-xs text-zinc-500">Quản lý các vị trí đang PUBLISHED và số hồ sơ thực tế</p>
            </div>
            <Link
              href="/recruiter/jobs"
              className="text-xs font-medium text-zinc-900 underline underline-offset-4 hover:text-zinc-600"
            >
              Xem tất cả →
            </Link>
          </div>

          {displayJobs.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500 space-y-2">
              <p>Chưa có tin tuyển dụng nào đang mở công khai.</p>
              <Link
                href="/recruiter/jobs/new"
                className="inline-block px-3.5 py-1.5 bg-[#009951] text-white rounded-lg font-semibold hover:bg-[#008043] transition"
              >
                Đăng tin tuyển dụng ngay
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-zinc-100">
              {displayJobs.map((job) => (
                <div key={job.id} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-lg border border-zinc-200 bg-white p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                      <img
                        src={job.companyLogo}
                        alt={job.companyName || job.company}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-zinc-950 truncate">{job.title}</div>
                      <div className="text-[11px] text-zinc-500 mt-0.5 space-x-2 font-mono">
                        <span>{job.location}</span>
                        <span>•</span>
                        <span>{job.workplaceType}</span>
                        <span>•</span>
                        <span>{formatSalary(job.minSalary, job.maxSalary)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-mono text-zinc-700 bg-zinc-100 px-2 py-0.5 rounded border border-zinc-200">
                      {job.applicantCount ?? job.applicantsCount ?? 0} hồ sơ
                    </span>
                    <Link
                      href={`/recruiter/applicants?jobId=${job.id}`}
                      className="text-xs text-zinc-900 underline hover:text-zinc-600"
                    >
                      Ứng viên
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top Matching Candidates */}
        <div className="lg:col-span-5 rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
          <div className="flex justify-between items-center pb-2 border-b border-zinc-100">
            <div>
              <h3 className="text-sm font-bold text-zinc-950">Ứng viên tương thích cao</h3>
              <p className="text-xs text-zinc-500">Xếp hạng theo điểm AI Match thực tế</p>
            </div>
            <Link
              href="/recruiter/applicants"
              className="text-xs font-medium text-zinc-900 underline underline-offset-4 hover:text-zinc-600"
            >
              Tất cả ứng viên →
            </Link>
          </div>

          {topCandidates.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500">
              Chưa có ứng viên nào nộp hồ sơ vào các tin tuyển dụng của công ty.
            </div>
          ) : (
            <div className="divide-y divide-zinc-100">
              {topCandidates.map((cand) => (
                <div key={cand.id} className="py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={cand.candidateAvatar}
                      alt={cand.candidateName}
                      className="w-11 h-11 rounded-full object-cover border border-zinc-200 shrink-0 bg-zinc-100"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-zinc-950 truncate">{cand.candidateName}</div>
                      <div className="text-[11px] text-zinc-500 mt-0.5 space-x-1.5 font-mono truncate">
                        <span>{cand.jobTitle}</span>
                        <span>•</span>
                        <span>{cand.appliedAt ? formatDate(cand.appliedAt) : "Gần đây"}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-xs font-mono font-bold px-2.5 py-0.5 rounded-full border ${
                        cand.matchScore >= 85
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : cand.matchScore >= 65
                          ? "bg-blue-50 text-blue-700 border-blue-200"
                          : "bg-slate-100 text-slate-700 border-slate-200"
                      }`}
                    >
                      {cand.matchScore > 0 ? `${cand.matchScore}%` : "Đang chấm"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
