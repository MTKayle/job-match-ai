"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { listPublicJobsApi } from "@/lib/api/job";
import { adaptBackendJob } from "@/lib/adapters/jobAdapter";
import { createInterviewSessionApi } from "@/lib/api/interview";
import { resolveCompanyLogo } from "@/components/shared/RealtimeSearch";
import { formatSalary } from "@/lib/utils";
import { Job, InterviewMode, InterviewLanguage } from "@/types";
import {
  Sparkles,
  Briefcase,
  FileText,
  Sliders,
  CheckCircle2,
  ArrowRight,
  Loader2,
  Search,
  Check,
  Mic,
  MessageSquare,
  ArrowLeft,
  X,
  ShieldCheck,
  UserX,
  FileCheck2,
} from "lucide-react";

function InterviewSetupContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preSelectedJobId = searchParams.get("jobId");
  const preSelectedLanguage = searchParams.get("language");

  const { cvs, candidate } = useAppStore();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string>("");
  const [practiceMode, setPracticeMode] = useState<"with_cv" | "without_cv">("with_cv");
  const [selectedCvId, setSelectedCvId] = useState<string>(candidate.primaryCvId || cvs[0]?.id || "");
  const [interviewMode, setInterviewMode] = useState<InterviewMode>("VOICE");
  const [maxQuestions, setMaxQuestions] = useState<number>(5);
  const [language, setLanguage] = useState<InterviewLanguage>(
    preSelectedLanguage === "en" ? "en" : "vi"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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

  // Filter jobs based on search & category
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

  const estimatedMatchScore = useMemo(() => {
    if (practiceMode === "without_cv") return 75;
    if (!selectedJob || !selectedCv) return 85;
    const jobSkills = selectedJob.skillsRequired || [];
    const cvSkills = selectedCv.extractedData?.skills || [];
    if (jobSkills.length === 0 || cvSkills.length === 0) return 80;

    const matchedCount = jobSkills.filter((js) =>
      cvSkills.some((cs) => cs.toLowerCase().includes(js.toLowerCase()) || js.toLowerCase().includes(cs.toLowerCase()))
    ).length;

    const ratio = matchedCount / Math.max(jobSkills.length, 1);
    const score = Math.round(65 + ratio * 30);
    return Math.min(Math.max(score, 70), 96);
  }, [selectedJob, selectedCv, practiceMode]);

  const handleStart = async () => {
    if (!selectedJobId) {
      setErrorMessage("Vui lòng chọn vị trí công việc cần phỏng vấn.");
      return;
    }
    if (practiceMode === "with_cv" && !selectedCvId) {
      setErrorMessage("Vui lòng chọn 1 bản CV đính kèm hoặc chọn chế độ 'Phỏng vấn thuần JD'.");
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    try {
      const response = await createInterviewSessionApi({
        jobId: selectedJobId,
        cvId: practiceMode === "with_cv" ? selectedCvId : null,
        withoutCv: practiceMode === "without_cv",
        mode: interviewMode,
        language: language,
        maxQuestions: maxQuestions,
        voiceProvider: "LIVE_S2S",
      });

      // Persist session token in sessionStorage for instant WebSocket handshake
      if (typeof window !== "undefined" && response.sessionToken) {
        sessionStorage.setItem(`session_token_${response.id}`, response.sessionToken);
      }

      router.push(`/interview/${response.id}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Không thể khởi tạo phòng phỏng vấn. Vui lòng thử lại.";
      setErrorMessage(msg);
      console.warn("Failed to create interview session:", err);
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
          <span className="text-slate-800 font-semibold">Thiết lập phòng phỏng vấn thực hành</span>
        </div>

        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 pb-5 border-b border-slate-200/80">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-zinc-100 text-zinc-800 rounded-full text-xs font-semibold border border-zinc-200 mb-2">
              <Sparkles className="w-3.5 h-3.5 text-zinc-900" />
              <span>AI Adaptive Mock Interview Engine</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Cấu hình Buổi Phỏng vấn Giả lập
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
              Chọn vị trí công việc, chọn chế độ đối chiếu CV hoặc thuần JD, và luyện tập trực tiếp với AI Interviewer qua giọng nói.
            </p>
          </div>
        </div>

        {errorMessage && (
          <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center justify-between">
            <span>{errorMessage}</span>
            <button onClick={() => setErrorMessage(null)} className="text-red-500 hover:text-red-800 font-bold ml-4">
              ✕
            </button>
          </div>
        )}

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
              <div className="max-h-[300px] overflow-y-auto space-y-2 pr-1.5 custom-scrollbar">
                {filteredJobs.length === 0 ? (
                  <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                    <p className="text-xs text-slate-500 font-medium">
                      Không tìm thấy vị trí nào phù hợp với từ khóa &ldquo;{searchQuery}&rdquo;.
                    </p>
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
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap mt-2">
                              <span className="px-2 py-0.5 bg-slate-100 text-[10px] font-semibold text-slate-700 rounded border border-slate-200">
                                {j.experienceLevel}
                              </span>
                              {salaryText && salaryText !== "Thoả thuận" && (
                                <span className="px-2 py-0.5 bg-amber-50 text-[10px] font-semibold text-amber-800 rounded border border-amber-200">
                                  {salaryText}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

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

            {/* STEP 2: CV Selection & Practice Mode Choice */}
            <section className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs transition hover:border-slate-300">
              <div className="flex items-center justify-between mb-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-zinc-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-zinc-900" />
                    <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                      Hình thức đối chiếu CV & Hồ sơ
                    </h2>
                  </div>
                </div>
              </div>

              {/* Mode Toggle Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                <div
                  onClick={() => setPracticeMode("with_cv")}
                  className={`p-3.5 rounded-xl border cursor-pointer transition ${
                    practiceMode === "with_cv"
                      ? "border-zinc-900 bg-zinc-50/90 ring-2 ring-zinc-900/10 shadow-xs"
                      : "border-slate-200 hover:border-slate-300 bg-white"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <FileCheck2 className="w-4 h-4 text-zinc-900" />
                    <span className="text-xs font-bold text-slate-900">Có đính kèm file CV</span>
                    {practiceMode === "with_cv" && (
                      <span className="text-[10px] bg-zinc-900 text-white px-1.5 py-0.2 rounded font-semibold ml-auto">
                        Đang chọn
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    AI phân tích kinh nghiệm và dự án thực tế trong CV của bạn để đặt câu hỏi xác thực sâu.
                  </p>
                </div>

                <div
                  onClick={() => setPracticeMode("without_cv")}
                  className={`p-3.5 rounded-xl border cursor-pointer transition ${
                    practiceMode === "without_cv"
                      ? "border-zinc-900 bg-zinc-50/90 ring-2 ring-zinc-900/10 shadow-xs"
                      : "border-slate-200 hover:border-slate-300 bg-white"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <UserX className="w-4 h-4 text-zinc-900" />
                    <span className="text-xs font-bold text-slate-900">Phỏng vấn thuần JD (Không CV)</span>
                    {practiceMode === "without_cv" && (
                      <span className="text-[10px] bg-zinc-900 text-white px-1.5 py-0.2 rounded font-semibold ml-auto">
                        Đang chọn
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    AI phỏng vấn bám sát hoàn toàn theo mô tả JD. Không rò rỉ hay hỏi về kỹ năng cá nhân trong hồ sơ.
                  </p>
                </div>
              </div>

              {/* CV List (only shown if practiceMode === "with_cv") */}
              {practiceMode === "with_cv" && (
                <div>
                  <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wide block mb-2">
                    Chọn bản CV để đối chiếu:
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {cvs.map((cv) => {
                      const isSelected = selectedCvId === cv.id;
                      const skillsCount = cv.extractedData?.skills?.length || 0;

                      return (
                        <div
                          key={cv.id}
                          onClick={() => setSelectedCvId(cv.id)}
                          className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start justify-between gap-3 ${
                            isSelected
                              ? "border-zinc-900 bg-zinc-50/90 ring-2 ring-zinc-900/10 shadow-xs"
                              : "border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50/60"
                          }`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                isSelected ? "bg-zinc-900 text-white" : "bg-zinc-100 text-zinc-900"
                              }`}
                            >
                              <FileText className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-xs text-slate-900 truncate">{cv.title}</p>
                              <p className="text-[10px] text-slate-500 mt-0.5 truncate">{cv.fileName || "Hồ sơ"}</p>
                              <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                                <span className="text-[10px] bg-zinc-100 text-zinc-800 border border-zinc-200 px-1.5 py-0.5 rounded font-medium">
                                  {skillsCount} kỹ năng
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="shrink-0 pt-0.5">
                            <div
                              className={`w-4 h-4 rounded-full flex items-center justify-center transition ${
                                isSelected ? "bg-zinc-900 text-white" : "border-2 border-slate-300 bg-white"
                              }`}
                            >
                              {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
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
                      Hình thức tương tác & Thời lượng
                    </h2>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-4">
                {/* Voice Mode */}
                <div
                  onClick={() => setInterviewMode("VOICE")}
                  className={`p-4 rounded-xl border cursor-pointer transition flex flex-col justify-between ${
                    interviewMode === "VOICE"
                      ? "border-zinc-900 bg-zinc-50/90 ring-2 ring-zinc-900/10 shadow-xs"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-zinc-900 text-white flex items-center justify-center">
                          <Mic className="w-4 h-4" />
                        </div>
                        <span className="font-bold text-xs text-slate-900">Giọng nói Thời gian thực</span>
                      </div>
                      <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                        Gemini 3.8 Live
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Đàm thoại hai chiều trực tiếp bằng micro, phát âm tự nhiên và tự động nhận diện ngắt lời (VAD).
                    </p>
                  </div>
                  <div className="mt-3 pt-2 border-t border-slate-200/60 flex items-center justify-between text-[11px]">
                    <span className="text-slate-600 font-medium">S2S Streaming</span>
                    <CheckCircle2
                      className={`w-4 h-4 ${interviewMode === "VOICE" ? "text-zinc-900" : "text-slate-300"}`}
                    />
                  </div>
                </div>

                {/* Text Mode */}
                <div
                  onClick={() => setInterviewMode("TEXT")}
                  className={`p-4 rounded-xl border cursor-pointer transition flex flex-col justify-between ${
                    interviewMode === "TEXT"
                      ? "border-zinc-900 bg-zinc-50/90 ring-2 ring-zinc-900/10 shadow-xs"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
                          <MessageSquare className="w-4 h-4" />
                        </div>
                        <span className="font-bold text-xs text-slate-900">Gõ phím (Text Chat)</span>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Phù hợp khi ở không gian công cộng, không có micro hoặc muốn suy nghĩ và soạn thảo câu trả lời cẩn thận.
                    </p>
                  </div>
                  <div className="mt-3 pt-2 border-t border-slate-200/60 flex items-center justify-between text-[11px]">
                    <span className="text-slate-600 font-medium">Bàn phím</span>
                    <CheckCircle2
                      className={`w-4 h-4 ${interviewMode === "TEXT" ? "text-zinc-900" : "text-slate-300"}`}
                    />
                  </div>
                </div>
              </div>

              {/* Number of questions & Language */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
                    Số câu hỏi tối đa:
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { count: 5, label: "5 câu (~15p)" },
                      { count: 7, label: "7 câu (~25p)" },
                      { count: 10, label: "10 câu (~35p)" },
                    ].map((item) => (
                      <button
                        key={item.count}
                        type="button"
                        onClick={() => setMaxQuestions(item.count)}
                        className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition ${
                          maxQuestions === item.count
                            ? "bg-zinc-900 text-white border-zinc-900 shadow-2xs"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
                    Ngôn ngữ phỏng vấn:
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: "vi", label: "Tiếng Việt" },
                      { id: "en", label: "English" },
                    ].map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setLanguage(item.id as InterviewLanguage)}
                        className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition ${
                          language === item.id
                            ? "bg-zinc-900 text-white border-zinc-900 shadow-2xs"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: Summary & Action */}
          <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-6 space-y-4">
            <div className="bg-slate-900 text-white rounded-3xl p-5 sm:p-6 shadow-xl border border-slate-800/80 relative overflow-hidden">
              <div className="flex items-center justify-between pb-4 border-b border-white/10 relative z-10">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-200">
                    Phòng luyện tập AI
                  </span>
                </div>
                <span className="px-2 py-0.5 bg-white/10 text-slate-300 rounded text-[10px] font-medium border border-white/10">
                  {interviewMode} Mode
                </span>
              </div>

              {/* Target Position Info */}
              <div className="mt-4 space-y-3 relative z-10">
                <div className="bg-white/5 rounded-2xl p-3.5 border border-white/10 space-y-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Vị trí phỏng vấn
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

                {/* Candidate Info */}
                <div className="bg-white/5 rounded-2xl p-3.5 border border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Ứng viên:</span>
                    <span className="font-bold text-white truncate">{candidate.name || "Ứng viên"}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Hình thức:</span>
                    <span className="font-medium text-zinc-200">
                      {practiceMode === "with_cv" ? "Có đính kèm CV" : "Thuần túy theo JD"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Độ dài:</span>
                    <span className="font-medium text-zinc-200">{maxQuestions} câu hỏi</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Độ phù hợp sơ bộ:</span>
                    <span className="font-semibold text-emerald-300">~{estimatedMatchScore}%</span>
                  </div>
                </div>
              </div>

              {/* Features Guarantee */}
              <div className="mt-4 pt-3 border-t border-white/10 space-y-2 text-[11px] text-slate-300 relative z-10">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Chấm điểm Rubric 5 chiều độc lập và phân tích chi tiết.</span>
                </div>
                <div className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Hoàn toàn riêng tư: Không ảnh hưởng đến trạng thái ứng tuyển công việc thực tế.</span>
                </div>
              </div>

              {/* Submit CTA */}
              <div className="mt-5 pt-2 relative z-10">
                <button
                  onClick={handleStart}
                  disabled={loading || !selectedJobId}
                  className="w-full flex items-center justify-center gap-2 py-3.5 px-4 bg-zinc-900 hover:bg-black text-white font-bold text-sm rounded-xl border border-zinc-700 shadow-lg transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang tạo phòng phỏng vấn...</span>
                    </>
                  ) : (
                    <>
                      <span>Vào phòng phỏng vấn ngay</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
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
