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
  ArrowLeft,
  X,
  ShieldCheck,
  UserX,
  FileCheck2,
  Globe2,
} from "lucide-react";

const TRACK_MATCH_CONFIG: Record<string, { category: string; keywords: string[] }> = {
  "track-1": { category: "frontend", keywords: ["frontend", "react", "next.js", "web"] },
  "track-2": { category: "ai", keywords: ["ai", "genai", "llm", "machine learning", "python"] },
  "track-3": { category: "all", keywords: ["sales", "kinh doanh", "b2b", "account"] },
  "track-4": { category: "all", keywords: ["marketing", "growth", "performance"] },
  "track-5": { category: "all", keywords: ["behavioral", "star"] },
  "track-6": { category: "design", keywords: ["product", "pm", "manager", "design"] },
  "track-7": { category: "all", keywords: ["finance", "tài chính", "ngân hàng", "banking", "kế toán", "audit"] },
};

function localizeApiErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : "";
  const lower = raw.toLowerCase();
  if (!raw || lower.includes("unexpected error") || lower.includes("internal server error")) {
    return "Hệ thống đang gặp sự cố khi khởi tạo phòng phỏng vấn. Vui lòng thử lại sau ít phút.";
  }
  if (lower.includes("failed to fetch") || lower.includes("network")) {
    return "Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.";
  }
  if (lower.includes("unauthorized") || lower.includes("401")) {
    return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.";
  }
  return raw;
}

function InterviewSetupContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preSelectedJobId = searchParams.get("jobId");
  const preSelectedTrack = searchParams.get("track");
  const preSelectedLanguage = searchParams.get("language");

  const { cvs, candidate } = useAppStore();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string>("");
  const [practiceMode, setPracticeMode] = useState<"with_cv" | "without_cv">(
    cvs.length > 0 ? "with_cv" : "without_cv"
  );
  const [hasUserToggledPracticeMode, setHasUserToggledPracticeMode] = useState(false);
  const [selectedCvId, setSelectedCvId] = useState<string>(candidate.primaryCvId || cvs[0]?.id || "");
  const [interviewMode, setInterviewMode] = useState<InterviewMode>("VOICE");
  const [voiceProvider, setVoiceProvider] = useState<"LIVE_S2S" | "CASCADED">("LIVE_S2S");
  const [maxQuestions, setMaxQuestions] = useState<number>(5);
  const [language, setLanguage] = useState<InterviewLanguage>(
    preSelectedLanguage === "en" ? "en" : "vi"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>(() => {
    if (preSelectedTrack && TRACK_MATCH_CONFIG[preSelectedTrack]) {
      return TRACK_MATCH_CONFIG[preSelectedTrack].category;
    }
    return "all";
  });
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Sync default practiceMode and selectedCvId when store hydrates CVs
  useEffect(() => {
    if (cvs.length > 0) {
      if (!selectedCvId) {
        setSelectedCvId(candidate.primaryCvId || cvs[0].id);
      }
      if (!hasUserToggledPracticeMode) {
        setPracticeMode("with_cv");
      }
    } else if (!hasUserToggledPracticeMode) {
      setPracticeMode("without_cv");
    }
  }, [cvs, candidate.primaryCvId, selectedCvId, hasUserToggledPracticeMode]);

  useEffect(() => {
    const fetchJobs = async () => {
      try {
        const pageRes = await listPublicJobsApi({ size: 50 });
        if (pageRes && pageRes.content && pageRes.content.length > 0) {
          const adapted = pageRes.content.map((b) => adaptBackendJob(b));
          setJobs(adapted);
          if (preSelectedJobId && adapted.some((j) => j.id === preSelectedJobId)) {
            setSelectedJobId(preSelectedJobId);
          } else if (preSelectedTrack && TRACK_MATCH_CONFIG[preSelectedTrack]) {
            const { keywords } = TRACK_MATCH_CONFIG[preSelectedTrack];
            const matchedJob = adapted.find((j) => {
              const haystack = `${j.title} ${j.skillsRequired.join(" ")}`.toLowerCase();
              return keywords.some((kw) => haystack.includes(kw));
            });
            setSelectedJobId(matchedJob ? matchedJob.id : adapted[0].id);
          } else if (adapted.length > 0) {
            setSelectedJobId(adapted[0].id);
          }
        }
      } catch (err) {
        console.warn("Could not load public jobs for interview setup:", err);
      }
    };

    fetchJobs();
  }, [preSelectedJobId, preSelectedTrack]);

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
        maxQuestions,
        voiceProvider: interviewMode === "VOICE" ? voiceProvider : undefined,
      });

      // Persist session token in sessionStorage for instant WebSocket handshake
      if (typeof window !== "undefined" && response.sessionToken) {
        sessionStorage.setItem(`session_token_${response.id}`, response.sessionToken);
      }

      router.push(`/interview/${response.id}`);
    } catch (err: unknown) {
      setErrorMessage(localizeApiErrorMessage(err));
      console.warn("Failed to create interview session:", err);
      setLoading(false);
    }
  };

  return (
    <div className="relative w-full min-h-[calc(100vh-4rem)] py-6 sm:py-8">
      {/* Liquid Glass Background Ambient Glows */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[750px] h-[450px] bg-gradient-to-tr from-emerald-500/10 via-teal-500/8 to-emerald-400/5 blur-[120px] rounded-full" />
        <div className="absolute bottom-1/4 right-10 w-[450px] h-[350px] bg-gradient-to-bl from-teal-400/8 via-emerald-400/5 to-transparent blur-[100px] rounded-full" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500 mb-4">
          <Link
            href="/interview"
            className="inline-flex items-center gap-1.5 text-slate-600 hover:text-emerald-700 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Hub Phỏng vấn</span>
          </Link>
          <span>/</span>
          <span className="text-slate-800 font-semibold">Khởi tạo không gian phỏng vấn trực tiếp</span>
        </div>

        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 pb-5 border-b border-slate-200/80">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-emerald-50/90 text-emerald-800 rounded-full text-xs font-bold border border-emerald-200/80 mb-2 shadow-2xs backdrop-blur-md">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              <span>AI Adaptive Mock Interview Engine</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Cấu hình Buổi Phỏng vấn Giả lập
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl leading-relaxed">
              Chọn vị trí công việc, chọn hình thức đối chiếu hồ sơ và bắt đầu đàm thoại trực tiếp 1-1 bằng giọng nói với Chuyên viên AI.
            </p>
          </div>
        </div>

        {errorMessage && (
          <div className="mb-6 p-4 rounded-2xl bg-rose-50/90 border border-rose-200/90 text-rose-700 text-xs font-semibold flex items-center justify-between shadow-xs backdrop-blur-md">
            <span>{errorMessage}</span>
            <button
              onClick={() => setErrorMessage(null)}
              className="text-rose-500 hover:text-rose-800 font-bold ml-4 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* LEFT COLUMN: Setup Configuration Steps (Liquid Glass Cards) */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-5">
            {/* STEP 1: Job Selection */}
            <section className="bg-white/75 backdrop-blur-2xl rounded-3xl border border-white/80 p-5 sm:p-6 shadow-[0_8px_32px_rgba(0,135,90,0.05)] ring-1 ring-black/[0.02] transition-all hover:border-emerald-200/60">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center shrink-0 shadow-xs">
                    1
                  </span>
                  <div className="flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-emerald-600" />
                    <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                      Chọn vị trí công việc mục tiêu
                    </h2>
                  </div>
                </div>
                <span className="text-[11px] text-slate-500 font-medium px-2.5 py-0.5 bg-slate-100/80 rounded-full self-start sm:self-auto border border-slate-200/60">
                  {filteredJobs.length} vị trí khả dụng
                </span>
              </div>

              {/* Search & Category Filter */}
              <div className="space-y-2.5 mb-4">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm theo chức danh, tên công ty hoặc kỹ năng (VD: React, Node, Java, Backend...)"
                    className="w-full pl-10 pr-9 py-2.5 text-xs bg-slate-50/80 border border-slate-200/80 rounded-2xl focus:outline-hidden focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 transition text-slate-800 placeholder:text-slate-400 shadow-2xs"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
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
                      className={`px-3 py-1 rounded-xl font-semibold whitespace-nowrap transition cursor-pointer ${selectedCategory === cat.id
                          ? "bg-emerald-600 text-white shadow-sm shadow-emerald-600/25"
                          : "bg-white/80 text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-slate-200/60"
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
                  <div className="p-8 text-center bg-slate-50/60 rounded-2xl border border-dashed border-slate-200">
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
                        className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex items-start justify-between gap-3 ${isSelected
                            ? "border-emerald-600 bg-emerald-50/60 ring-2 ring-emerald-500/20 shadow-xs"
                            : "border-slate-200/70 bg-white/70 hover:border-slate-300 hover:bg-slate-50/80"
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
                                <span className="text-[10px] bg-emerald-600 text-white font-bold px-2 py-0.2 rounded-full shadow-2xs">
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
                              <span className="px-2 py-0.5 bg-slate-100 text-[10px] font-semibold text-slate-700 rounded-md border border-slate-200/60">
                                {j.experienceLevel}
                              </span>
                              {salaryText && salaryText !== "Thoả thuận" && (
                                <span className="px-2 py-0.5 bg-amber-50 text-[10px] font-semibold text-amber-800 rounded-md border border-amber-200/80">
                                  {salaryText}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 pt-1">
                          <div
                            className={`w-5 h-5 rounded-full flex items-center justify-center transition ${isSelected
                                ? "bg-emerald-600 text-white shadow-xs"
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
            <section className="bg-white/75 backdrop-blur-2xl rounded-3xl border border-white/80 p-5 sm:p-6 shadow-[0_8px_32px_rgba(0,135,90,0.05)] ring-1 ring-black/[0.02] transition-all hover:border-emerald-200/60">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center shrink-0 shadow-xs">
                    2
                  </span>
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-emerald-600" />
                    <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                      Hình thức đối chiếu CV & Hồ sơ
                    </h2>
                  </div>
                </div>
              </div>

              {/* Mode Toggle Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                <div
                  onClick={() => {
                    setHasUserToggledPracticeMode(true);
                    setPracticeMode("with_cv");
                  }}
                  className={`p-4 rounded-2xl border cursor-pointer transition ${practiceMode === "with_cv"
                      ? "border-emerald-600 bg-emerald-50/60 ring-2 ring-emerald-500/20 shadow-xs"
                      : "border-slate-200/80 hover:border-slate-300 bg-white/70"
                    }`}
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <FileCheck2 className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs font-bold text-slate-900">Có đính kèm file CV</span>
                    {practiceMode === "with_cv" && (
                      <span className="text-[10px] bg-emerald-600 text-white px-2 py-0.2 rounded-full font-bold ml-auto shadow-2xs">
                        Đang chọn
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    AI phân tích kinh nghiệm và dự án thực tế trong CV của bạn để đặt câu hỏi xác thực sâu.
                  </p>
                </div>

                <div
                  onClick={() => {
                    setHasUserToggledPracticeMode(true);
                    setPracticeMode("without_cv");
                  }}
                  className={`p-4 rounded-2xl border cursor-pointer transition ${practiceMode === "without_cv"
                      ? "border-emerald-600 bg-emerald-50/60 ring-2 ring-emerald-500/20 shadow-xs"
                      : "border-slate-200/80 hover:border-slate-300 bg-white/70"
                    }`}
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <UserX className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs font-bold text-slate-900">Phỏng vấn thuần JD (Không CV)</span>
                    {practiceMode === "without_cv" && (
                      <span className="text-[10px] bg-emerald-600 text-white px-2 py-0.2 rounded-full font-bold ml-auto shadow-2xs">
                        Đang chọn
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    AI phỏng vấn bám sát hoàn toàn theo mô tả JD. Không hỏi sâu về các dự án cá nhân trong hồ sơ.
                  </p>
                </div>
              </div>

              {/* CV List (only shown if practiceMode === "with_cv") */}
              {practiceMode === "with_cv" && (
                <div>
                  <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wide block mb-2">
                    Chọn bản CV để đối chiếu:
                  </label>
                  {cvs.length === 0 ? (
                    <div className="p-5 rounded-2xl bg-slate-50/80 border border-dashed border-slate-300 text-center space-y-3">
                      <p className="text-xs font-semibold text-slate-700">
                        Bạn chưa có bản CV nào trên hệ thống.
                      </p>
                      <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                        Hãy tải CV lên để AI đặt câu hỏi xác thực dự án cá nhân, hoặc chuyển sang chế độ phỏng vấn thuần JD để bắt đầu ngay.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        <Link
                          href="/cv?action=upload"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-xs"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Tải CV lên ngay</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setHasUserToggledPracticeMode(true);
                            setPracticeMode("without_cv");
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold transition cursor-pointer"
                        >
                          <UserX className="w-3.5 h-3.5" />
                          <span>Chuyển sang phỏng vấn thuần JD</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {cvs.map((cv) => {
                      const isSelected = selectedCvId === cv.id;
                      const skillsCount = cv.extractedData?.skills?.length || 0;

                      return (
                        <div
                          key={cv.id}
                          onClick={() => setSelectedCvId(cv.id)}
                          className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex items-start justify-between gap-3 ${isSelected
                              ? "border-emerald-600 bg-emerald-50/60 ring-2 ring-emerald-500/20 shadow-xs"
                              : "border-slate-200/80 bg-white/70 hover:border-slate-300 hover:bg-slate-50/70"
                            }`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${isSelected ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700"
                                }`}
                            >
                              <FileText className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-xs text-slate-900 truncate">{cv.title}</p>
                              <p className="text-[10px] text-slate-500 mt-0.5 truncate">{cv.fileName || "Hồ sơ"}</p>
                              <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                                <span className="text-[10px] bg-slate-100 text-slate-700 border border-slate-200/70 px-1.5 py-0.5 rounded-md font-medium">
                                  {skillsCount} kỹ năng
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="shrink-0 pt-0.5">
                            <div
                              className={`w-4 h-4 rounded-full flex items-center justify-center transition ${isSelected ? "bg-emerald-600 text-white" : "border-2 border-slate-300 bg-white"
                                }`}
                            >
                              {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  )}
                </div>
              )}
            </section>

            {/* STEP 3: Voice Experience & Language (Simplified: Voice-only & Language, no text, no maxQuestions) */}
            <section className="bg-white/75 backdrop-blur-2xl rounded-3xl border border-white/80 p-5 sm:p-6 shadow-[0_8px_32px_rgba(0,135,90,0.05)] ring-1 ring-black/[0.02] transition-all hover:border-emerald-200/60">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center shrink-0 shadow-xs">
                    3
                  </span>
                  <div className="flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-emerald-600" />
                    <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                      Hình thức tương tác & Ngôn ngữ
                    </h2>
                  </div>
                </div>
              </div>

              {/* Interview Interaction Mode Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                <button
                  type="button"
                  onClick={() => setInterviewMode("VOICE")}
                  className={`p-4 rounded-2xl border text-left transition cursor-pointer ${
                    interviewMode === "VOICE"
                      ? "border-emerald-600 bg-gradient-to-br from-emerald-50/70 via-teal-50/40 to-white/80 ring-2 ring-emerald-500/20 shadow-xs"
                      : "border-slate-200/80 bg-white/70 hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2">
                      <div className={`w-7 h-7 rounded-xl flex items-center justify-center ${interviewMode === "VOICE" ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"}`}>
                        <Mic className="w-3.5 h-3.5" />
                      </div>
                      <span className="font-extrabold text-xs text-slate-900">Đàm thoại Giọng nói (Voice)</span>
                    </div>
                    {interviewMode === "VOICE" && (
                      <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                        Khuyên dùng
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Giao tiếp 1-1 qua micro thời gian thực, hỗ trợ chuyển văn bản trực tiếp và ngắt lời tự nhiên.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setInterviewMode("TEXT")}
                  className={`p-4 rounded-2xl border text-left transition cursor-pointer ${
                    interviewMode === "TEXT"
                      ? "border-emerald-600 bg-emerald-50/60 ring-2 ring-emerald-500/20 shadow-xs"
                      : "border-slate-200/80 bg-white/70 hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2">
                      <div className={`w-7 h-7 rounded-xl flex items-center justify-center ${interviewMode === "TEXT" ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"}`}>
                        <FileText className="w-3.5 h-3.5" />
                      </div>
                      <span className="font-extrabold text-xs text-slate-900">Phỏng vấn Văn bản (Text)</span>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Trả lời bằng bàn phím trong môi trường yên tĩnh hoặc không có micro, vẫn giữ trọn vẹn AI Adaptive Rubric.
                  </p>
                </button>
              </div>

              {/* Voice Engine Selector (when VOICE mode is selected) */}
              {interviewMode === "VOICE" && (
                <div className="mb-4 pt-3 border-t border-slate-100/80">
                  <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-2">
                    Động cơ âm thanh AI:
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {[
                      {
                        id: "LIVE_S2S" as const,
                        label: "Gemini Live S2S (Độ trễ cực thấp)",
                        sub: "Âm thanh song công tự nhiên trực tiếp từ Gemini Live",
                      },
                      {
                        id: "CASCADED" as const,
                        label: "Cascaded STT → LLM → TTS",
                        sub: "Ổn định cao, tách bước nhận diện giọng nói và đánh giá",
                      },
                    ].map((eng) => {
                      const active = voiceProvider === eng.id;
                      return (
                        <button
                          key={eng.id}
                          type="button"
                          onClick={() => setVoiceProvider(eng.id)}
                          className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                            active
                              ? "border-emerald-600 bg-emerald-50/70 text-slate-900 ring-1 ring-emerald-500/30"
                              : "border-slate-200 bg-white/80 text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          <span className="font-bold text-xs block">{eng.label}</span>
                          <span className="text-[10px] text-slate-500 block mt-0.5">{eng.sub}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Question Count Selector */}
              <div className="mb-4 pt-3 border-t border-slate-100/80">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                    Số lượng câu hỏi dự kiến:
                  </label>
                  <span className="text-xs font-extrabold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    {maxQuestions} câu hỏi
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {[3, 5, 7, 10].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setMaxQuestions(num)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        maxQuestions === num
                          ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                          : "bg-white/80 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {num} câu ({num === 3 ? "Nhanh" : num === 5 ? "Tiêu chuẩn" : num === 7 ? "Chuyên sâu" : "Toàn diện"})
                    </button>
                  ))}
                </div>
              </div>

              {/* Language Selection */}
              <div className="pt-3 border-t border-slate-100/80">
                <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-2 flex items-center gap-1.5">
                  <Globe2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Ngôn ngữ phỏng vấn:</span>
                </label>
                <div className="grid grid-cols-2 gap-3 max-w-md">
                  {[
                    { id: "vi", label: "Tiếng Việt", sub: "Khuyên dùng cho ứng viên Việt Nam" },
                    { id: "en", label: "English", sub: "Global & Foreign companies" },
                  ].map((item) => {
                    const isSelected = language === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setLanguage(item.id as InterviewLanguage)}
                        className={`p-3 rounded-2xl border text-left transition cursor-pointer ${isSelected
                            ? "bg-emerald-600 text-white border-emerald-600 shadow-md shadow-emerald-600/25 ring-2 ring-emerald-500/20"
                            : "bg-white/80 text-slate-700 border-slate-200/80 hover:bg-slate-100"
                          }`}
                      >
                        <span className="font-bold text-xs block">{item.label}</span>
                        <span className={`text-[10px] block mt-0.5 ${isSelected ? "text-emerald-100" : "text-slate-400"}`}>
                          {item.sub}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: Summary & Action (Liquid Glass Floating Panel) */}
          <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-6 space-y-4">
            <div className="bg-gradient-to-b from-slate-900 via-slate-950 to-black text-white rounded-3xl p-6 shadow-[0_16px_48px_rgba(0,0,0,0.35)] border border-white/10 ring-1 ring-white/5 relative overflow-hidden">
              {/* Liquid Ambient Glow inside summary */}
              <div className="absolute top-0 right-0 w-48 h-48 bg-emerald-500/15 blur-3xl pointer-events-none rounded-full" />

              <div className="flex items-center justify-between pb-4 border-b border-white/10 relative z-10">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                  <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                    Phòng Luyện tập AI
                  </span>
                </div>
                <span className="px-2.5 py-0.5 bg-white/10 text-slate-300 rounded-full text-[10px] font-bold border border-white/10">
                  {interviewMode === "VOICE" ? (voiceProvider === "LIVE_S2S" ? "Voice Live S2S" : "Voice Cascaded") : "Text Mode"}
                </span>
              </div>

              {/* Target Position Info */}
              <div className="mt-4 space-y-3 relative z-10">
                <div className="bg-white/5 backdrop-blur-md rounded-2xl p-4 border border-white/10 space-y-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Vị trí phỏng vấn
                  </span>
                  <div className="flex items-center gap-3">
                    <img
                      src={resolveCompanyLogo(selectedJob?.company || "", undefined, selectedJob?.companyLogo)}
                      alt={selectedJob?.company || ""}
                      className="w-10 h-10 rounded-xl object-contain bg-white p-1 shrink-0 shadow-xs"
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

                {/* Candidate Info Breakdown */}
                <div className="bg-white/5 backdrop-blur-md rounded-2xl p-4 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Ứng viên:</span>
                    <span className="font-bold text-white truncate">{candidate.name || "Ứng viên"}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Hình thức:</span>
                    <span className="font-semibold text-emerald-300">
                      {practiceMode === "with_cv" ? "Có đối chiếu CV" : "Thuần túy theo JD"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Tương tác:</span>
                    <span className="font-semibold text-white">
                      {interviewMode === "VOICE"
                        ? `Giọng nói (${voiceProvider === "LIVE_S2S" ? "Gemini Live" : "Cascaded"})`
                        : "Văn bản (Text Chat)"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Số câu hỏi:</span>
                    <span className="font-semibold text-white">{maxQuestions} câu</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Ngôn ngữ:</span>
                    <span className="font-semibold text-white">
                      {language === "vi" ? "Tiếng Việt" : "English"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Features Guarantee */}
              <div className="mt-4 pt-3 border-t border-white/10 space-y-2 text-[11px] text-slate-300 relative z-10">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Đánh giá 5 tiêu chí Rubric chuyên sâu và xuất lộ trình phát triển.</span>
                </div>
                <div className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Hoàn toàn riêng tư: Không ảnh hưởng đến hồ sơ ứng tuyển chính thức.</span>
                </div>
              </div>

              {/* Submit CTA in Liquid Emerald */}
              <div className="mt-5 pt-2 relative z-10">
                <button
                  onClick={handleStart}
                  disabled={loading || !selectedJobId}
                  className="w-full flex items-center justify-center gap-2 py-4 px-5 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold text-sm rounded-2xl shadow-[0_8px_24px_rgba(0,135,90,0.35)] hover:shadow-[0_12px_28px_rgba(0,135,90,0.5)] hover:scale-[1.01] active:scale-[0.99] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang chuẩn bị phòng phỏng vấn...</span>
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
        <div className="min-h-screen flex items-center justify-center bg-slate-50/70">
          <div className="p-8 text-center bg-white/80 backdrop-blur-xl rounded-3xl shadow-sm border border-slate-200">
            <Loader2 className="w-6 h-6 animate-spin text-emerald-600 mx-auto mb-2" />
            <p className="text-xs text-slate-500 font-medium">Đang chuẩn bị dữ liệu phỏng vấn...</p>
          </div>
        </div>
      }
    >
      <InterviewSetupContent />
    </Suspense>
  );
}
