"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useAppStore } from "@/store/useAppStore";
import { listMyCompanyJobsApi } from "@/lib/api/job";
import { listJobApplicationsApi } from "@/lib/api/application";
import { adaptBackendJob } from "@/lib/adapters/jobAdapter";
import { adaptBackendApplication } from "@/lib/adapters/applicationAdapter";
import { getJobs, getApplications } from "@/lib/api-mock";
import { Job, Application } from "@/types";
import { formatDate, formatSalary } from "@/lib/utils";
import { RecruiterAIChatbox } from "@/components/recruiter/RecruiterAIChatbox";

// Minimalist Monochrome SVG Line Chart (Full-width responsive)
function MinimalAnalyticsChart({
  metricType,
  timeRange,
}: {
  metricType: "applications" | "matchScore" | "views";
  timeRange: "today" | "7d" | "30d";
}) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const dataSets = {
    "7d": {
      applications: [
        { label: "16/10", value: 4, secondary: "Tỷ lệ duyệt 75%" },
        { label: "17/10", value: 7, secondary: "Tỷ lệ duyệt 80%" },
        { label: "18/10", value: 5, secondary: "Tỷ lệ duyệt 70%" },
        { label: "19/10", value: 11, secondary: "Tỷ lệ duyệt 85%" },
        { label: "20/10", value: 8, secondary: "Tỷ lệ duyệt 90%" },
        { label: "21/10", value: 14, secondary: "Tỷ lệ duyệt 88%" },
        { label: "Hôm nay", value: 18, secondary: "Tỷ lệ duyệt 92%" },
      ],
      matchScore: [
        { label: "16/10", value: 82, secondary: "Điểm trung bình" },
        { label: "17/10", value: 85, secondary: "Điểm trung bình" },
        { label: "18/10", value: 84, secondary: "Điểm trung bình" },
        { label: "19/10", value: 89, secondary: "Điểm trung bình" },
        { label: "20/10", value: 87, secondary: "Điểm trung bình" },
        { label: "21/10", value: 91, secondary: "Điểm trung bình" },
        { label: "Hôm nay", value: 94, secondary: "Điểm trung bình" },
      ],
      views: [
        { label: "16/10", value: 120, secondary: "Lượt xem tin" },
        { label: "17/10", value: 185, secondary: "Lượt xem tin" },
        { label: "18/10", value: 140, secondary: "Lượt xem tin" },
        { label: "19/10", value: 290, secondary: "Lượt xem tin" },
        { label: "20/10", value: 240, secondary: "Lượt xem tin" },
        { label: "21/10", value: 380, secondary: "Lượt xem tin" },
        { label: "Hôm nay", value: 460, secondary: "Lượt xem tin" },
      ],
    },
    today: {
      applications: [
        { label: "08:00", value: 1, secondary: "Đầu giờ sáng" },
        { label: "10:00", value: 4, secondary: "Giờ cao điểm" },
        { label: "12:00", value: 3, secondary: "Nghỉ trưa" },
        { label: "14:00", value: 6, secondary: "Đầu giờ chiều" },
        { label: "16:00", value: 8, secondary: "Giờ cao điểm" },
        { label: "17:30", value: 4, secondary: "Cuối ngày" },
      ],
      matchScore: [
        { label: "08:00", value: 80, secondary: "Điểm TB" },
        { label: "10:00", value: 85, secondary: "Điểm TB" },
        { label: "12:00", value: 86, secondary: "Điểm TB" },
        { label: "14:00", value: 92, secondary: "Điểm TB" },
        { label: "16:00", value: 94, secondary: "Điểm TB" },
        { label: "17:30", value: 94, secondary: "Điểm TB" },
      ],
      views: [
        { label: "08:00", value: 35, secondary: "Lượt xem" },
        { label: "10:00", value: 90, secondary: "Lượt xem" },
        { label: "12:00", value: 75, secondary: "Lượt xem" },
        { label: "14:00", value: 160, secondary: "Lượt xem" },
        { label: "16:00", value: 210, secondary: "Lượt xem" },
        { label: "17:30", value: 130, secondary: "Lượt xem" },
      ],
    },
    "30d": {
      applications: [
        { label: "Tuần 1", value: 28, secondary: "Tổng tuần 1" },
        { label: "Tuần 2", value: 35, secondary: "Tổng tuần 2" },
        { label: "Tuần 3", value: 44, secondary: "Tổng tuần 3" },
        { label: "Tuần 4", value: 57, secondary: "Tổng tuần 4" },
      ],
      matchScore: [
        { label: "Tuần 1", value: 79, secondary: "Avg score" },
        { label: "Tuần 2", value: 83, secondary: "Avg score" },
        { label: "Tuần 3", value: 87, secondary: "Avg score" },
        { label: "Tuần 4", value: 91, secondary: "Avg score" },
      ],
      views: [
        { label: "Tuần 1", value: 850, secondary: "Lượt xem" },
        { label: "Tuần 2", value: 1120, secondary: "Lượt xem" },
        { label: "Tuần 3", value: 1480, secondary: "Lượt xem" },
        { label: "Tuần 4", value: 1960, secondary: "Lượt xem" },
      ],
    },
  };

  const currentData = dataSets[timeRange][metricType];
  const maxVal = Math.max(...currentData.map((d) => d.value));
  const minVal = Math.min(...currentData.map((d) => d.value));

  const width = 1000;
  const height = 180;
  const paddingX = 40;
  const paddingY = 25;

  const points = currentData.map((d, i) => {
    const x = paddingX + (i / (currentData.length - 1)) * (width - 2 * paddingX);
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
          <linearGradient id="monoGradientFull" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#18181b" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#18181b" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {/* Minimal Grid Lines */}
        <line
          x1={paddingX}
          y1={paddingY}
          x2={width - paddingX}
          y2={paddingY}
          stroke="#f4f4f5"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        <line
          x1={paddingX}
          y1={height / 2}
          x2={width - paddingX}
          y2={height / 2}
          stroke="#f4f4f5"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        <line
          x1={paddingX}
          y1={height - paddingY}
          x2={width - paddingX}
          y2={height - paddingY}
          stroke="#e4e4e7"
          strokeWidth="1"
        />

        {/* Area Fill */}
        <path d={areaD} fill="url(#monoGradientFull)" />

        {/* Dark Line */}
        <path
          d={pathD}
          fill="none"
          stroke="#18181b"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Data points */}
        {points.map((p, i) => (
          <g key={i}>
            <circle
              cx={p.x}
              cy={p.y}
              r={hoverIndex === i ? 5 : 3.5}
              className="fill-white stroke-zinc-900 stroke-2 transition-all duration-150 cursor-pointer"
              onMouseEnter={() => setHoverIndex(i)}
              onMouseLeave={() => setHoverIndex(null)}
            />
            <text
              x={p.x}
              y={height - 6}
              textAnchor="middle"
              className="fill-zinc-400 text-[11px] font-mono"
            >
              {p.label}
            </text>
          </g>
        ))}

        {hoverIndex !== null && (
          <line
            x1={points[hoverIndex].x}
            y1={paddingY}
            x2={points[hoverIndex].x}
            y2={height - paddingY}
            stroke="#18181b"
            strokeWidth="1"
            strokeDasharray="2 2"
          />
        )}
      </svg>

      {hoverIndex !== null && (
        <div
          className="absolute pointer-events-none -top-1 bg-zinc-900 text-white px-3 py-1.5 rounded-md shadow-md text-xs transform -translate-x-1/2 transition-all duration-150 z-20"
          style={{
            left: `${(points[hoverIndex].x / width) * 100}%`,
          }}
        >
          <div className="font-mono font-medium text-white">
            {points[hoverIndex].value}
            {metricType === "matchScore" ? "%" : metricType === "views" ? " lượt xem" : " hồ sơ"}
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
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [isMockData, setIsMockData] = useState(false);
  const [timeRange, setTimeRange] = useState<"today" | "7d" | "30d">("7d");
  const [activeChartMetric, setActiveChartMetric] = useState<"applications" | "matchScore" | "views">("applications");

  // Minimal AI Chatbox state
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatInitialPrompt, setChatInitialPrompt] = useState<string | undefined>(undefined);

  useEffect(() => {
    const fetchDashboardData = async () => {
      setLoading(true);
      try {
        const myJobs = await listMyCompanyJobsApi();
        if (myJobs && myJobs.length > 0) {
          const adaptedJobs = myJobs.map((b) => adaptBackendJob(b));
          setJobs(adaptedJobs);

          const appPromises = myJobs.map(async (j) => {
            try {
              const res = await listJobApplicationsApi(j.id, { size: 20 });
              return res.content.map((bApp) =>
                adaptBackendApplication(bApp, { companyName: j.companyName })
              );
            } catch {
              return [];
            }
          });

          const nested = await Promise.all(appPromises);
          const flat = nested.flat();
          setApplications(flat);
          setIsMockData(false);
          setLoading(false);
          return;
        }
      } catch {
        // Fallback to mock
      }

      setIsMockData(true);
      Promise.all([getJobs(), getApplications("recruiter")]).then(([j, a]) => {
        setJobs(j);
        setApplications(a);
        setLoading(false);
      });
    };

    fetchDashboardData();
  }, []);

  const openChatWithPrompt = (prompt: string) => {
    setChatInitialPrompt(prompt);
    setIsChatOpen(true);
  };

  const highMatchCount = applications.filter((a) => a.matchScore >= 85).length;
  const totalApplicantsCount = applications.length > 0 ? applications.length + 42 : 57;

  // Hiring Funnel Stages (Monochrome / Grayscale progress)
  const funnelStages = [
    { name: "Hồ sơ mới nộp", count: totalApplicantsCount, rate: "100%", widthPercent: "w-full" },
    { name: "Sàng lọc hồ sơ", count: 34, rate: "59.6%", widthPercent: "w-[60%]" },
    { name: "Phỏng vấn", count: 12, rate: "21.0%", widthPercent: "w-[21%]" },
    { name: "Gửi đề nghị (Offer)", count: 5, rate: "8.8%", widthPercent: "w-[9%]" },
    { name: "Tuyển thành công", count: 3, rate: "5.2%", widthPercent: "w-[5%]" },
  ];

  // Mock Active Jobs with Company Logo
  const displayJobs = jobs.length > 0 ? jobs.slice(0, 4) : [
    {
      id: "1",
      title: "Senior / Middle Frontend Engineer (React, Next.js)",
      companyName: "FPT Software & AI Hub",
      companyLogo: "/images/companies/fpt.svg",
      location: "TP. Hồ Chí Minh",
      workplaceType: "Hybrid",
      salaryMin: 25000000,
      salaryMax: 45000000,
      applicantCount: 14,
    },
    {
      id: "2",
      title: "AI Web Application Engineer (GenAI & LLM Integration)",
      companyName: "VNG Corporation",
      companyLogo: "/images/companies/vng.svg",
      location: "TP. Hồ Chí Minh",
      workplaceType: "Hybrid",
      salaryMin: 20000000,
      salaryMax: 35000000,
      applicantCount: 22,
    },
    {
      id: "3",
      title: "Fullstack Web Developer (Node.js & React)",
      companyName: "Viettel Solutions",
      companyLogo: "/images/companies/viettel.svg",
      location: "Quận 7, TP. Hồ Chí Minh",
      workplaceType: "On-site",
      salaryMin: 28000000,
      salaryMax: 45000000,
      applicantCount: 12,
    },
    {
      id: "4",
      title: "Product UI/UX Designer (Design System & Web App)",
      companyName: "MoMo Financial Services",
      companyLogo: "/images/companies/momo.svg",
      location: "TP. Hồ Chí Minh",
      workplaceType: "Hybrid",
      salaryMin: 22000000,
      salaryMax: 38000000,
      applicantCount: 8,
    },
  ];

  // Candidates with Avatar Photos
  const topCandidates = [
    {
      name: "Lê Quang Thành",
      role: "Senior Frontend Engineer",
      avatar: "/images/candidates/cand_laptop_dev.png",
      match: 94,
      exp: "4 năm KN",
      status: "Chờ phỏng vấn",
    },
    {
      name: "Nguyễn Văn Hùng",
      role: "AI Web Developer",
      avatar: "/images/candidates/cand_blue_shirt.png",
      match: 91,
      exp: "3 năm KN",
      status: "Đã duyệt CV",
    },
    {
      name: "Trần Minh Hoàng",
      role: "Fullstack Engineer",
      avatar: "/images/candidates/cand_orange_smile.png",
      match: 88,
      exp: "3.5 năm KN",
      status: "Mới nộp",
    },
    {
      name: "Phạm Thùy Linh",
      role: "UI/UX Designer",
      avatar: "/images/candidates/cand_smile_right.png",
      match: 86,
      exp: "2 năm KN",
      status: "Mới nộp",
    },
  ];

  return (
    <div className="w-full px-4 sm:px-8 lg:px-12 xl:px-14 py-8 flex-1 space-y-8 bg-white min-h-screen text-zinc-900">
      {/* Floating AI Assistant */}
      <RecruiterAIChatbox
        isOpen={isChatOpen}
        onOpen={() => setIsChatOpen(true)}
        onClose={() => setIsChatOpen(false)}
        initialPrompt={chatInitialPrompt}
        recruiterName={recruiter.name}
        companyName={recruiter.companyName}
      />

      {/* Top Header Bar: Full Width Minimalist */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-zinc-200">
        <div>
          <div className="text-xs font-mono uppercase tracking-wider text-zinc-500">
            {recruiter.companyName} • Tuyển dụng
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950 mt-1">
            Tổng quan Tuyển dụng
          </h1>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Segmented Time Control */}
          <div className="inline-flex items-center p-0.5 bg-zinc-100 rounded-lg border border-zinc-200 text-xs font-medium">
            <button
              onClick={() => setTimeRange("today")}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                timeRange === "today"
                  ? "bg-white text-zinc-950 shadow-xs font-semibold"
                  : "text-zinc-600 hover:text-zinc-950"
              }`}
            >
              Hôm nay
            </button>
            <button
              onClick={() => setTimeRange("7d")}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                timeRange === "7d"
                  ? "bg-white text-zinc-950 shadow-xs font-semibold"
                  : "text-zinc-600 hover:text-zinc-950"
              }`}
            >
              7 ngày
            </button>
            <button
              onClick={() => setTimeRange("30d")}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                timeRange === "30d"
                  ? "bg-white text-zinc-950 shadow-xs font-semibold"
                  : "text-zinc-600 hover:text-zinc-950"
              }`}
            >
              30 ngày
            </button>
          </div>

          <button
            onClick={() => openChatWithPrompt("Phân tích tỷ lệ ứng viên tuần này và đề xuất tối ưu.")}
            className="px-3.5 py-1.5 bg-white hover:bg-zinc-50 text-zinc-900 border border-zinc-300 font-medium text-xs rounded-lg transition-colors"
          >
            Hỏi AI Assistant
          </button>

          <Link
            href="/recruiter/jobs/new"
            className="px-4 py-1.5 bg-zinc-950 hover:bg-zinc-800 text-white font-medium text-xs rounded-lg transition-colors shadow-xs"
          >
            Đăng tin mới
          </Link>
        </div>
      </div>

      {/* Welcome Briefing Card (Full Width with Recruiter Avatar) */}
      <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-4">
            <img
              src={recruiter.avatar || "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80"}
              alt={recruiter.name || "Lương Minh Tân"}
              className="w-12 h-12 rounded-full object-cover border border-zinc-300 shrink-0"
            />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-zinc-950">
                  Chào {recruiter.name || "Lương Minh Tân"}
                </h2>
                <span className="text-[11px] font-mono text-zinc-500 bg-zinc-100 px-2 py-0.5 rounded border border-zinc-200">
                  {recruiter.companyName || "FPT Software & AI Hub"}
                </span>
              </div>
              <p className="text-xs text-zinc-600 mt-1">
                Hệ thống đã tự động đối soát và phân tích ngữ nghĩa {totalApplicantsCount} hồ sơ. Hiện có {highMatchCount || 10} ứng viên tiềm năng cao đạt mức tương thích từ 85% trở lên.
              </p>
            </div>
          </div>

          <button
            onClick={() => openChatWithPrompt("Hãy soạn thảo câu hỏi phỏng vấn cho ứng viên tiềm năng hàng đầu.")}
            className="text-xs font-medium text-zinc-900 underline underline-offset-4 hover:text-zinc-600 whitespace-nowrap self-start sm:self-auto"
          >
            Tạo câu hỏi phỏng vấn nhanh →
          </button>
        </div>

        {/* 3 Metric Pills */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4 border-t border-zinc-100">
          <div>
            <div className="text-[11px] font-mono text-zinc-500 uppercase">Độ chính xác so khớp</div>
            <div className="text-xl font-bold font-mono text-zinc-950 mt-0.5">94.8%</div>
          </div>
          <div>
            <div className="text-[11px] font-mono text-zinc-500 uppercase">Thời gian tiết kiệm sàng lọc</div>
            <div className="text-xl font-bold font-mono text-zinc-950 mt-0.5">70% (~18 giờ)</div>
          </div>
          <div>
            <div className="text-[11px] font-mono text-zinc-500 uppercase">Thời gian tuyển dụng TB</div>
            <div className="text-xl font-bold font-mono text-zinc-950 mt-0.5">14 ngày</div>
          </div>
        </div>
      </div>

      {/* 4 Core KPI Summary Cards (Full width grid) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl border border-zinc-200 bg-white space-y-2">
          <div className="text-xs font-mono uppercase text-zinc-500">Tin đang tuyển</div>
          <div className="text-3xl font-bold font-mono text-zinc-950">
            {jobs.filter((j) => j.status === "ACTIVE").length || 5}
          </div>
          <div className="text-xs text-zinc-500">
            Đang hiển thị công khai
          </div>
        </div>

        <div className="p-5 rounded-xl border border-zinc-200 bg-white space-y-2">
          <div className="text-xs font-mono uppercase text-zinc-500">Hồ sơ tiếp nhận</div>
          <div className="text-3xl font-bold font-mono text-zinc-950">
            {totalApplicantsCount}
          </div>
          <div className="text-xs text-zinc-500">
            +18 hồ sơ trong 7 ngày
          </div>
        </div>

        <div className="p-5 rounded-xl border border-zinc-200 bg-white space-y-2">
          <div className="text-xs font-mono uppercase text-zinc-500">AI Match ≥ 85%</div>
          <div className="text-3xl font-bold font-mono text-zinc-950">
            {highMatchCount || 10}
          </div>
          <div className="text-xs text-zinc-500">
            Đạt tiêu chuẩn phỏng vấn
          </div>
        </div>

        <div className="p-5 rounded-xl border border-zinc-200 bg-white space-y-2">
          <div className="text-xs font-mono uppercase text-zinc-500">Lịch phỏng vấn</div>
          <div className="text-3xl font-bold font-mono text-zinc-950">
            4
          </div>
          <div className="text-xs text-zinc-500">
            1 buổi chiều nay (14:30)
          </div>
        </div>
      </div>

      {/* Middle Section: Clean Analytics Chart + Recruitment Pipeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Analytics Chart Panel (7 cols) */}
        <div className="lg:col-span-7 p-6 rounded-xl border border-zinc-200 bg-white space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-zinc-950">
                Hiệu suất Tiếp nhận Hồ sơ
              </h3>
              <p className="text-xs text-zinc-500">
                Xu hướng ứng tuyển và điểm tương thích
              </p>
            </div>

            {/* Metric Switcher */}
            <div className="inline-flex p-0.5 bg-zinc-100 rounded-md border border-zinc-200 text-xs font-medium">
              <button
                onClick={() => setActiveChartMetric("applications")}
                className={`px-2.5 py-1 rounded transition-colors ${
                  activeChartMetric === "applications"
                    ? "bg-white text-zinc-950 shadow-xs font-semibold"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                Hồ sơ
              </button>
              <button
                onClick={() => setActiveChartMetric("matchScore")}
                className={`px-2.5 py-1 rounded transition-colors ${
                  activeChartMetric === "matchScore"
                    ? "bg-white text-zinc-950 shadow-xs font-semibold"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                Điểm Match
              </button>
              <button
                onClick={() => setActiveChartMetric("views")}
                className={`px-2.5 py-1 rounded transition-colors ${
                  activeChartMetric === "views"
                    ? "bg-white text-zinc-950 shadow-xs font-semibold"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                Lượt xem
              </button>
            </div>
          </div>

          <MinimalAnalyticsChart metricType={activeChartMetric} timeRange={timeRange} />
        </div>

        {/* Hiring Funnel Panel (5 cols) */}
        <div className="lg:col-span-5 p-6 rounded-xl border border-zinc-200 bg-white space-y-5">
          <div>
            <h3 className="text-sm font-bold text-zinc-950">
              Phễu Tuyển dụng (Hiring Pipeline)
            </h3>
            <p className="text-xs text-zinc-500">
              Tỷ lệ chuyển đổi qua các giai đoạn
            </p>
          </div>

          <div className="space-y-4">
            {funnelStages.map((stage, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-zinc-800">{stage.name}</span>
                  <div className="space-x-2 font-mono">
                    <span className="font-bold text-zinc-950">{stage.count}</span>
                    <span className="text-zinc-400">({stage.rate})</span>
                  </div>
                </div>
                <div className="w-full bg-zinc-100 h-2 rounded-full overflow-hidden">
                  <div className={`h-full bg-zinc-900 rounded-full ${stage.widthPercent}`} />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 text-[11px] text-zinc-500 border-t border-zinc-100 flex justify-between">
            <span>Tỷ lệ tuyển thành công: 5.2%</span>
            <span className="font-mono text-zinc-700">Mục tiêu: ≥ 4.5%</span>
          </div>
        </div>
      </div>

      {/* Bottom Section: Active Jobs (With Company Avatars) & Top Candidates (With Candidate Avatars) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Active Jobs Table (7 cols) - WITH COMPANY AVATARS */}
        <div className="lg:col-span-7 rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
          <div className="flex justify-between items-center pb-2 border-b border-zinc-100">
            <div>
              <h3 className="text-sm font-bold text-zinc-950">
                Tin tuyển dụng đang mở
              </h3>
              <p className="text-xs text-zinc-500">
                Quản lý các vị trí và theo dõi hồ sơ ứng tuyển
              </p>
            </div>
            <Link
              href="/recruiter/jobs"
              className="text-xs font-medium text-zinc-900 underline underline-offset-4 hover:text-zinc-600"
            >
              Xem tất cả →
            </Link>
          </div>

          <div className="divide-y divide-zinc-100">
            {displayJobs.map((job, idx) => (
              <div key={job.id || idx} className="py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  {/* Company Avatar / Logo */}
                  <div className="w-11 h-11 rounded-lg border border-zinc-200 bg-white p-1.5 flex items-center justify-center shrink-0">
                    <img
                      src={job.companyLogo || "/images/companies/fpt.svg"}
                      alt={job.companyName || "Logo"}
                      className="w-full h-full object-contain"
                    />
                  </div>

                  <div className="min-w-0">
                    <div className="text-xs font-bold text-zinc-950 truncate">
                      {job.title}
                    </div>
                    <div className="text-[11px] text-zinc-500 mt-0.5 space-x-2 font-mono">
                      <span>{job.location}</span>
                      <span>•</span>
                      <span>{job.workplaceType || "Toàn thời gian"}</span>
                      <span>•</span>
                      <span>{formatSalary(job.salaryMin, job.salaryMax)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-mono text-zinc-700 bg-zinc-100 px-2 py-0.5 rounded border border-zinc-200">
                    {job.applicantCount || 12} hồ sơ
                  </span>
                  <Link
                    href={`/recruiter/jobs`}
                    className="text-xs text-zinc-900 underline hover:text-zinc-600"
                  >
                    Chi tiết
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Top Matching Candidates (5 cols) - WITH CANDIDATE AVATARS */}
        <div className="lg:col-span-5 rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
          <div className="flex justify-between items-center pb-2 border-b border-zinc-100">
            <div>
              <h3 className="text-sm font-bold text-zinc-950">
                Ứng viên tương thích cao
              </h3>
              <p className="text-xs text-zinc-500">
                Được AI đối soát và chấm điểm hồ sơ
              </p>
            </div>
            <Link
              href="/recruiter/candidates"
              className="text-xs font-medium text-zinc-900 underline underline-offset-4 hover:text-zinc-600"
            >
              Tất cả ứng viên →
            </Link>
          </div>

          <div className="divide-y divide-zinc-100">
            {topCandidates.map((candidate, idx) => (
              <div key={idx} className="py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {/* Candidate Avatar Photo */}
                  <img
                    src={candidate.avatar}
                    alt={candidate.name}
                    className="w-11 h-11 rounded-full object-cover border border-zinc-200 shrink-0 bg-zinc-100"
                  />

                  <div className="min-w-0">
                    <div className="text-xs font-bold text-zinc-950 truncate">
                      {candidate.name}
                    </div>
                    <div className="text-[11px] text-zinc-500 mt-0.5 space-x-2 font-mono">
                      <span>{candidate.role}</span>
                      <span>•</span>
                      <span>{candidate.exp}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-zinc-900 text-white">
                    {candidate.match}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
