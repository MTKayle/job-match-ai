"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { listPublicJobsApi } from "@/lib/api/job";
import { getJobMatchApi } from "@/lib/api/match";
import { adaptBackendJob } from "@/lib/adapters/jobAdapter";
import { startInterviewSession } from "@/lib/api/interview";
import { resolveCompanyLogo } from "@/components/shared/RealtimeSearch";
import { formatSalary } from "@/lib/utils";
import { Job } from "@/types";
import {
  Sparkles,
  Briefcase,
  FileText,
  Sliders,
  CheckCircle2,
  ArrowRight,
  Loader2,
  BrainCircuit,
  Target,
  Search,
  Check,
  Zap,
  Flame,
  Clock,
  Mic,
  Building2,
  MapPin,
  ArrowLeft,
  X,
  ShieldCheck,
  Award
} from "lucide-react";

function InterviewSetupContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preSelectedJobId = searchParams.get("jobId");

  const { cvs, candidate, setActiveInterviewSession } = useAppStore();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string>("");
  const [selectedCvId, setSelectedCvId] = useState<string>(candidate.primaryCvId || cvs[0]?.id || "");
  const [difficulty, setDifficulty] = useState<"standard" | "hard">("standard");
  const [language, setLanguage] = useState<"vi" | "en">("vi");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchJobs = async () => {
      try {
        const pageRes = await listPublicJobsApi({ size: 50 });
        if (pageRes && pageRes.content && pageRes.content.length > 0) {
          const adapted = pageRes.content.map((b) => adaptBackendJob(b));
          setJobs(adapted);
          if (preSelectedJobId && adapted.some((j) => j.id === preSelectedJobId)) {
            setSelectedJobId(preSelectedJobId);
          } else if (adapted.length > 0) {
            setSelectedJobId(adapted[0].id);
          }
        }
      } catch (err) {
        console.warn("Could not load public jobs for interview setup:", err);
      }
    };

    fetchJobs();
  }, [preSelectedJobId]);

  // Filter jobs based on search & category pill
  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        job.title.toLowerCase().includes(q) ||
        job.company.toLowerCase().includes(q) ||
        job.skillsRequired.some((s) => s.toLowerCase().includes(q));

      if (!matchesSearch) return false;

      if (selectedCategory === "all") return true;
      if (selectedCategory === "frontend") {
        return (
          job.title.toLowerCase().includes("frontend") ||
          job.title.toLowerCase().includes("react") ||
          job.skillsRequired.some((s) => s.toLowerCase().includes("react") || s.toLowerCase().includes("frontend"))
        );
      }
      if (selectedCategory === "backend") {
        return (
          job.title.toLowerCase().includes("backend") ||
          job.title.toLowerCase().includes("node") ||
          job.title.toLowerCase().includes("java") ||
          job.skillsRequired.some((s) => s.toLowerCase().includes("node") || s.toLowerCase().includes("java"))
        );
      }
      if (selectedCategory === "ai") {
        return (
          job.title.toLowerCase().includes("ai") ||
          job.title.toLowerCase().includes("machine learning") ||
          job.title.toLowerCase().includes("data")
        );
      }
      if (selectedCategory === "design") {
        return (
          job.title.toLowerCase().includes("designer") ||
          job.title.toLowerCase().includes("ui") ||
          job.title.toLowerCase().includes("product")
        );
      }

      return true;
    });
  }, [jobs, searchQuery, selectedCategory]);

  const selectedJob = jobs.find((j) => j.id === selectedJobId) || jobs[0];
  const selectedCv = cvs.find((c) => c.id === selectedCvId) || cvs[0];

  // Real AI Match Score from PostgreSQL + Python Matcher
  const [realScore, setRealScore] = useState<number | null>(null);

  useEffect(() => {
    if (!selectedJobId) return;
    getJobMatchApi(selectedJobId, selectedCvId || undefined)
      .then((res) => {
        if (res && res.overallScore !== undefined && res.overallScore !== null) {
          const s = Number(res.overallScore);
          setRealScore(s <= 1 ? Math.round(s * 100) : Math.round(s));
        }
      })
      .catch(() => setRealScore(null));
  }, [selectedJobId, selectedCvId]);

  // Calculate intuitive match score fallback
  const estimatedMatchScore = useMemo(() => {
    if (realScore !== null) return realScore;
    if (!selectedJob || !selectedCv) return 85;
    const jobSkills = selectedJob.skillsRequired || [];
    const cvSkills = selectedCv.extractedData?.skills || [];
    if (jobSkills.length === 0 || cvSkills.length === 0) return 82;

    const matchedCount = jobSkills.filter((js) =>
      cvSkills.some((cs) => cs.toLowerCase().includes(js.toLowerCase()) || js.toLowerCase().includes(cs.toLowerCase()))
    ).length;

    const ratio = matchedCount / Math.max(jobSkills.length, 1);
    const score = Math.round(65 + ratio * 30);
    return Math.min(Math.max(score, 72), 96);
  }, [realScore, selectedJob, selectedCv]);

  const handleStart = async () => {
    if (!selectedJobId || !selectedCvId) return;
    setLoading(true);

    try {
      const session = await startInterviewSession(selectedJobId, selectedCvId);
      setActiveInterviewSession(session);
      router.push(`/interview/${session.id}`);
    } catch (err) {
      console.error(err);
      setLoading(false);
    }
  };

  return (
    <div className="w-full min-h-[calc(100vh-4rem)] bg-slate-50/70 py-6 sm:py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500 mb-4">
          <Link
            href="/interview"
            className="inline-flex items-center gap-1.5 text-slate-600 hover:text-zinc-900 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Hub Phỏng vấn</span>
          </Link>
          <span>/</span>
          <span className="text-slate-800 font-semibold">Thiết lập phòng phỏng vấn</span>
        </div>

        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 pb-5 border-b border-slate-200/80">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-zinc-100 text-zinc-800 rounded-full text-xs font-semibold border border-zinc-200 mb-2">
              <Sparkles className="w-3.5 h-3.5 text-zinc-900" />
              <span>AI Adaptive Mock Interview Engine</span>
              <span className="w-1.5 h-1.5 rounded-full bg-zinc-900 animate-pulse" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Cấu hình Buổi Phỏng vấn Giả lập
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
              Hệ thống AI đối soát Mô tả công việc (JD) và Hồ sơ (CV) để tự động thiết kế kịch bản phỏng vấn thích ứng theo năng lực cá nhân.
            </p>
          </div>

          {/* Quick Metrics Pills */}
          <div className="hidden lg:flex items-center gap-2 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-white rounded-lg border border-slate-200 font-medium shadow-2xs">
              <Target className="w-3.5 h-3.5 text-zinc-900" /> Chuẩn JD thực tế
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-white rounded-lg border border-slate-200 font-medium shadow-2xs">
              <Award className="w-3.5 h-3.5 text-zinc-900" /> Khung đánh giá STAR
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-white rounded-lg border border-slate-200 font-medium shadow-2xs">
              <Mic className="w-3.5 h-3.5 text-zinc-900" /> Tương tác Giọng nói & Text
            </span>
          </div>
        </div>

        {/* Master-Detail 2-Column Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* LEFT COLUMN: Setup Configuration Steps */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-5">
            {/* STEP 1: Job Selection */}
            <section className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs transition hover:border-slate-300">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-zinc-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <div className="flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-zinc-900" />
                    <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                      Chọn vị trí công việc mục tiêu
                    </h2>
                  </div>
                </div>
                <span className="text-[11px] text-slate-500 font-medium px-2 py-0.5 bg-slate-100 rounded-md self-start sm:self-auto">
                  {filteredJobs.length} vị trí khả dụng
                </span>
              </div>

              {/* Search & Category Filter */}
              <div className="space-y-2.5 mb-3.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm theo chức danh, tên công ty hoặc kỹ năng (VD: React, Node, Frontend...)"
                    className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900 transition text-slate-800 placeholder:text-slate-400"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Filter Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px] no-scrollbar">
                  {[
                    { id: "all", label: "Tất cả" },
                    { id: "frontend", label: "Frontend & UI" },
                    { id: "backend", label: "Backend & Cloud" },
                    { id: "ai", label: "AI & Data Engineer" },
                    { id: "design", label: "Product & Design" },
                  ].map((cat) => (
                    <button
                      key={cat.id}
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`px-2.5 py-1 rounded-lg font-medium whitespace-nowrap transition cursor-pointer ${
                        selectedCategory === cat.id
                          ? "bg-zinc-900 text-white shadow-2xs"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Compact Scrollable Job Cards List */}
              <div className="max-h-[340px] overflow-y-auto space-y-2 pr-1.5 custom-scrollbar">
                {filteredJobs.length === 0 ? (
                  <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                    <p className="text-xs text-slate-500 font-medium">
                      Không tìm thấy vị trí nào phù hợp với từ khóa &ldquo;{searchQuery}&rdquo;.
                    </p>
                    <button
                      onClick={() => {
                        setSearchQuery("");
                        setSelectedCategory("all");
                      }}
                      className="mt-2 text-xs text-zinc-900 font-semibold hover:underline"
                    >
                      Xóa bộ lọc để xem tất cả
                    </button>
                  </div>
                ) : (
                  filteredJobs.map((j) => {
                    const isSelected = selectedJobId === j.id;
                    const logoSrc = resolveCompanyLogo(j.company, undefined, j.companyLogo);
                    const salaryText = formatSalary(j.minSalary, j.maxSalary, j.currency || "VND");

                    return (
                      <div
                        key={j.id}
                        onClick={() => setSelectedJobId(j.id)}
                        className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start justify-between gap-3 ${
                          isSelected
                            ? "border-zinc-900 bg-zinc-50/90 ring-2 ring-zinc-900/10 shadow-xs"
                            : "border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50/60"
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <img
                            src={logoSrc}
                            alt={j.company}
                            className="w-10 h-10 rounded-xl object-contain bg-white p-1 border border-slate-100 shrink-0 shadow-2xs"
                            onError={(e) => {
                              // Fallback on broken image
                              (e.target as HTMLElement).style.display = "none";
                            }}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h3 className="font-bold text-xs sm:text-sm text-slate-900 truncate">
                                {j.title}
                              </h3>
                              {isSelected && (
                                <span className="text-[10px] bg-zinc-900 text-white font-bold px-1.5 py-0.5 rounded">
                                  Đang chọn
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                              <span className="font-medium text-slate-700 truncate">{j.company}</span>
                              <span>•</span>
                              <span className="truncate">{j.location}</span>
                              {j.workplaceType && (
                                <>
                                  <span>•</span>
                                  <span>{j.workplaceType}</span>
                                </>
                              )}
                            </div>

                            {/* Tags */}
                            <div className="flex items-center gap-1.5 flex-wrap mt-2">
                              <span className="px-2 py-0.5 bg-slate-100 text-[10px] font-semibold text-slate-700 rounded border border-slate-200">
                                {j.experienceLevel}
                              </span>
                              {salaryText && salaryText !== "Thoả thuận" && (
                                <span className="px-2 py-0.5 bg-amber-50 text-[10px] font-semibold text-amber-800 rounded border border-amber-200">
                                  {salaryText}
                                </span>
                              )}
                              {j.skillsRequired?.slice(0, 2).map((sk) => (
                                <span
                                  key={sk}
                                  className="px-2 py-0.5 bg-slate-50 text-[10px] text-slate-600 rounded border border-slate-200"
                                >
                                  {sk}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Radio Check Circle */}
                        <div className="shrink-0 pt-1">
                          <div
                            className={`w-5 h-5 rounded-full flex items-center justify-center transition ${
                              isSelected
                                ? "bg-zinc-900 text-white shadow-xs"
                                : "border-2 border-slate-300 bg-white"
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* STEP 2: CV Selection */}
            <section className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs transition hover:border-slate-300">
              <div className="flex items-center justify-between mb-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-zinc-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-zinc-900" />
                    <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                      Chọn phiên bản CV đối chiếu
                    </h2>
                  </div>
                </div>
                <span className="text-[11px] text-slate-500 font-medium px-2 py-0.5 bg-slate-100 rounded-md">
                  {cvs.length} bản CV đã tải lên
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {cvs.map((cv) => {
                  const isSelected = selectedCvId === cv.id;
                  const skillsCount = cv.extractedData?.skills?.length || 0;

                  return (
                    <div
                      key={cv.id}
                      onClick={() => setSelectedCvId(cv.id)}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start justify-between gap-3 ${
                        isSelected
                          ? "border-zinc-900 bg-zinc-50/90 ring-2 ring-zinc-900/10 shadow-xs"
                          : "border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50/60"
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                            isSelected ? "bg-zinc-900 text-white" : "bg-zinc-100 text-zinc-900"
                          }`}
                        >
                          <FileText className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-bold text-xs text-slate-900 truncate">{cv.title}</p>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                            {cv.fileName || "Hồ sơ cá nhân"} {cv.fileSize ? `• ${cv.fileSize}` : ""}
                          </p>
                          <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                            <span className="text-[10px] bg-zinc-100 text-zinc-800 border border-zinc-200 px-2 py-0.5 rounded font-semibold">
                              {skillsCount} kỹ năng đã phân tích
                            </span>
                            {cv.isPrimary && (
                              <span className="text-[10px] bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded font-bold">
                                Bản chính
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Radio Circle */}
                      <div className="shrink-0 pt-0.5">
                        <div
                          className={`w-4 h-4 rounded-full flex items-center justify-center transition ${
                            isSelected
                              ? "bg-zinc-900 text-white"
                              : "border-2 border-slate-300 bg-white"
                          }`}
                        >
                          {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* STEP 3: Mode & Interview Style */}
            <section className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs transition hover:border-slate-300">
              <div className="flex items-center justify-between mb-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-zinc-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    3
                  </span>
                  <div className="flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-zinc-900" />
                    <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                      Chế độ phỏng vấn & Thử thách AI
                    </h2>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Standard Mode */}
                <div
                  onClick={() => setDifficulty("standard")}
                  className={`p-4 rounded-xl border cursor-pointer transition-all flex flex-col justify-between ${
                    difficulty === "standard"
                      ? "border-zinc-900 bg-zinc-50/90 ring-2 ring-zinc-900/10 shadow-xs"
                      : "border-slate-200/90 bg-white hover:border-slate-300"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-zinc-100 text-zinc-900 flex items-center justify-center font-bold text-xs">
                          <Target className="w-4 h-4 text-zinc-900" />
                        </div>
                        <span className="font-bold text-xs text-slate-900">
                          Mô phỏng Tiêu chuẩn
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-zinc-800 bg-zinc-100 px-2 py-0.5 rounded-full">
                        Khuyên dùng
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Cân bằng giữa Kỹ thuật chuyên môn (60%) và Tình huống hành vi STAR (40%). Phản hồi gợi mở, xây dựng và hướng dẫn mẫu trả lời.
                    </p>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-200/60 flex items-center justify-between text-[11px]">
                    <span className="text-slate-600 font-medium">Độ khó: Vừa phải</span>
                    <CheckCircle2
                      className={`w-4 h-4 ${
                        difficulty === "standard" ? "text-zinc-900" : "text-slate-300"
                      }`}
                    />
                  </div>
                </div>

                {/* Hard Mode */}
                <div
                  onClick={() => setDifficulty("hard")}
                  className={`p-4 rounded-xl border cursor-pointer transition-all flex flex-col justify-between ${
                    difficulty === "hard"
                      ? "border-amber-600 bg-amber-50/50 ring-2 ring-amber-500/20 shadow-xs"
                      : "border-slate-200/90 bg-white hover:border-slate-300"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center font-bold text-xs">
                          <Flame className="w-4 h-4 text-amber-700" />
                        </div>
                        <span className="font-bold text-xs text-amber-950">
                          Thử thách Chuyên sâu
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                        Hard Mode
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      AI đóng vai Tech Lead khó tính: Đặt câu hỏi bẫy edge-cases, thử thách áp lực, kiến trúc chịu tải và xoáy sâu vào lỗ hổng trong CV.
                    </p>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-200/60 flex items-center justify-between text-[11px]">
                    <span className="text-amber-800 font-medium">Độ khó: Khắt khe</span>
                    <CheckCircle2
                      className={`w-4 h-4 ${
                        difficulty === "hard" ? "text-amber-600" : "text-slate-300"
                      }`}
                    />
                  </div>
                </div>
              </div>

              {/* Extra Parameters: Language & Environment */}
              <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    Ngôn ngữ:
                  </span>
                  <div className="inline-flex p-0.5 bg-slate-100 rounded-lg">
                    <button
                      onClick={() => setLanguage("vi")}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                        language === "vi"
                          ? "bg-white text-zinc-950 shadow-2xs font-bold"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Tiếng Việt
                    </button>
                    <button
                      onClick={() => setLanguage("en")}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                        language === "en"
                          ? "bg-white text-zinc-950 shadow-2xs font-bold"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      English
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-[11px] text-slate-500 font-medium">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-slate-400" /> ~15 phút (4 câu)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Mic className="w-3.5 h-3.5 text-slate-400" /> Giọng nói & Bàn phím
                  </span>
                </div>
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: Sticky Simulation & Readiness Blueprint Cockpit */}
          <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-6 space-y-4">
            <div className="bg-slate-900 text-white rounded-3xl p-5 sm:p-6 shadow-xl border border-slate-800/80 relative overflow-hidden">
              {/* Background ambient glow */}
              <div className="absolute top-0 right-0 -mr-16 -mt-16 w-48 h-48 bg-zinc-700/10 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute bottom-0 left-0 -ml-16 -mb-16 w-48 h-48 bg-zinc-700/10 rounded-full blur-3xl pointer-events-none" />

              {/* Status Header */}
              <div className="flex items-center justify-between pb-4 border-b border-white/10 relative z-10">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-200">
                    AI Studio Sẵn sàng
                  </span>
                </div>
                <span className="px-2 py-0.5 bg-white/10 text-slate-300 rounded text-[10px] font-medium border border-white/10">
                  Phiên bản 2.5
                </span>
              </div>

              {/* Target Alignment Card */}
              <div className="mt-4 space-y-3 relative z-10">
                <div className="bg-white/5 rounded-2xl p-3.5 border border-white/10 space-y-2.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Vị trí phỏng vấn mục tiêu
                  </span>
                  <div className="flex items-center gap-3">
                    <img
                      src={resolveCompanyLogo(selectedJob?.company || "", undefined, selectedJob?.companyLogo)}
                      alt={selectedJob?.company || ""}
                      className="w-10 h-10 rounded-xl object-contain bg-white p-1 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-xs text-white truncate">
                        {selectedJob?.title || "Chưa chọn vị trí"}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {selectedJob?.company} • {selectedJob?.location}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Candidate & CV Match Gauge */}
                <div className="bg-white/5 rounded-2xl p-3.5 border border-white/10">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-300 font-medium">Hồ sơ:</span>
                    <span className="font-bold text-white truncate max-w-[180px]">
                      {selectedCv?.extractedData?.fullName || candidate.name}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2">
                    <span className="truncate">{selectedCv?.title}</span>
                    <span className="text-zinc-200 font-bold">{estimatedMatchScore}% Khớp</span>
                  </div>
                  {/* Progress bar */}
                  <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-white rounded-full transition-all duration-500"
                      style={{ width: `${estimatedMatchScore}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Dynamic Question Blueprint */}
              <div className="mt-4 pt-4 border-t border-white/10 space-y-2.5 relative z-10">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                  <BrainCircuit className="w-4 h-4 text-zinc-300" />
                  <span>Kịch bản câu hỏi do AI điều phối:</span>
                </div>

                <div className="space-y-2 text-[11px]">
                  <div className="bg-white/5 rounded-xl p-2.5 border border-white/5 flex items-start gap-2">
                    <span className="w-5 h-5 rounded-md bg-white/20 text-white font-bold flex items-center justify-center shrink-0 text-[10px]">
                      2Q
                    </span>
                    <div>
                      <span className="font-bold text-zinc-200 block">Kỹ thuật & Kiến trúc Chuyên sâu</span>
                      <span className="text-slate-400 text-[10px] leading-tight block">
                        Đánh giá kỹ năng chính ({selectedJob?.skillsRequired?.[0] || "Frontend"}, State, Performance).
                      </span>
                    </div>
                  </div>

                  <div className="bg-white/5 rounded-xl p-2.5 border border-white/5 flex items-start gap-2">
                    <span className="w-5 h-5 rounded-md bg-amber-500/20 text-amber-300 font-bold flex items-center justify-center shrink-0 text-[10px]">
                      1Q
                    </span>
                    <div>
                      <span className="font-bold text-amber-300 block">Thử thách Lỗ hổng Kỹ năng (Skill Gap)</span>
                      <span className="text-slate-400 text-[10px] leading-tight block">
                        Khảo sát khả năng thích ứng với các kỹ năng còn thiếu so với JD.
                      </span>
                    </div>
                  </div>

                  <div className="bg-white/5 rounded-xl p-2.5 border border-white/5 flex items-start gap-2">
                    <span className="w-5 h-5 rounded-md bg-white/20 text-white font-bold flex items-center justify-center shrink-0 text-[10px]">
                      1Q
                    </span>
                    <div>
                      <span className="font-bold text-zinc-200 block">Tình huống Thực chiến (STAR)</span>
                      <span className="text-slate-400 text-[10px] leading-tight block">
                        Đánh giá kỹ năng mềm, giải quyết bất đồng và áp lực tiến độ dự án.
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Ready Features guarantee */}
              <div className="mt-4 pt-3 border-t border-white/10 space-y-1.5 text-[10px] text-slate-400 relative z-10">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span>Phản hồi chi tiết và gợi ý đáp án tối ưu sau mỗi câu trả lời.</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span>Báo cáo Radar đánh giá năng lực hoàn chỉnh khi kết thúc buổi.</span>
                </div>
              </div>

              {/* Hero Action CTA Button */}
              <div className="mt-5 pt-2 relative z-10">
                <button
                  onClick={handleStart}
                  disabled={loading || !selectedJobId || !selectedCvId}
                  className="w-full flex items-center justify-center gap-2 py-3.5 px-4 bg-zinc-900 hover:bg-black text-white font-bold text-sm rounded-xl border border-zinc-700 shadow-lg transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>AI đang khởi tạo phòng phỏng vấn...</span>
                    </>
                  ) : (
                    <>
                      <span>Vào phòng phỏng vấn ngay</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
                <p className="text-[10px] text-center text-slate-500 mt-2">
                  Micro & Camera sẽ được kiểm tra trước khi bắt đầu
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function NewInterviewPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50">
          <div className="p-8 text-center bg-white rounded-2xl shadow-sm border border-slate-200">
            <Loader2 className="w-6 h-6 animate-spin text-zinc-900 mx-auto mb-2" />
            <p className="text-xs text-slate-500 font-medium">Đang chuẩn bị dữ liệu phỏng vấn...</p>
          </div>
        </div>
      }
    >
      <InterviewSetupContent />
    </Suspense>
  );
}
