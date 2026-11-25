"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getMyInterviewSessionsApi } from "@/lib/api/interview";
import { getPublicJobApi, BackendJobResponse } from "@/lib/api/job";
import { InterviewSessionResponse } from "@/types";
import {
  History,
  Briefcase,
  FileCheck,
  FileX,
  Award,
  Clock,
  ArrowRight,
  ArrowLeft,
  Search,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ChevronRight,
  Play,
  RefreshCw,
  BarChart3,
  Mic,
  MessageSquare,
  Loader2,
  Calendar,
  Layers,
  ChevronLeft,
} from "lucide-react";

export default function InterviewHistoryPage() {
  const router = useRouter();

  // State for session list & pagination
  const [sessions, setSessions] = useState<InterviewSessionResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [totalElements, setTotalElements] = useState(0);
  const pageSize = 12;

  // Search & Filter state
  const [searchKeyword, setSearchKeyword] = useState("");
  const [activeFilter, setActiveFilter] = useState<"ALL" | "COMPLETED" | "HAS_CV" | "NO_CV" | "VOICE">("ALL");
  const [sortBy, setSortBy] = useState<"NEWEST" | "HIGHEST_SCORE" | "LOWEST_SCORE">("NEWEST");

  // Cache for resolved job details: jobId -> BackendJobResponse
  const [jobCache, setJobCache] = useState<Record<string, BackendJobResponse>>({});

  // Fetch candidate's past interview sessions
  const loadSessions = async (page = 0) => {
    setLoading(true);
    setError(null);
    try {
      const data = await getMyInterviewSessionsApi(page, pageSize);
      setSessions(data.content || []);
      setTotalPages(data.totalPages || 1);
      setTotalElements(data.totalElements || 0);
      setCurrentPage(data.number || 0);

      // Extract unique jobIds that are not yet in jobCache
      const missingJobIds = Array.from(
        new Set(
          (data.content || [])
            .map((s) => s.jobId)
            .filter((id): id is string => Boolean(id) && !jobCache[id])
        )
      );

      if (missingJobIds.length > 0) {
        // Resolve job details in parallel with graceful error handling
        const resolved = await Promise.allSettled(
          missingJobIds.map(async (jobId) => {
            const job = await getPublicJobApi(jobId);
            return { jobId, job };
          })
        );

        setJobCache((prev) => {
          const next = { ...prev };
          resolved.forEach((res) => {
            if (res.status === "fulfilled" && res.value?.job) {
              next[res.value.jobId] = res.value.job;
            }
          });
          return next;
        });
      }
    } catch (err: unknown) {
      console.warn("Failed to load interview history:", err);
      setError("Không thể tải lịch sử phỏng vấn. Vui lòng đăng nhập hoặc kiểm tra kết nối mạng.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSessions(currentPage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage]);

  // Formatter for Overall Score: returns rounded percentage (0-100) or null
  const formatScore = (val: number | null | undefined): number | null => {
    if (val === null || val === undefined || isNaN(val)) return null;
    return Math.round(val <= 1.0 ? val * 100 : val);
  };

  // Helper for score badges & colors
  const getScoreBadge = (score: number | null) => {
    if (score === null) {
      return {
        label: "Chưa có điểm",
        bg: "bg-slate-100/90 text-slate-500 border-slate-200",
        pill: "text-slate-400",
      };
    }
    if (score >= 80) {
      return {
        label: "Xuất sắc",
        bg: "bg-emerald-500/10 text-emerald-700 border-emerald-300/60 shadow-[0_4px_16px_rgba(16,185,129,0.12)]",
        pill: "text-emerald-600",
      };
    }
    if (score >= 65) {
      return {
        label: "Khá tốt",
        bg: "bg-teal-500/10 text-teal-700 border-teal-300/60 shadow-[0_4px_16px_rgba(20,184,166,0.12)]",
        pill: "text-teal-600",
      };
    }
    if (score >= 50) {
      return {
        label: "Đạt chuẩn",
        bg: "bg-amber-500/10 text-amber-700 border-amber-300/60 shadow-[0_4px_16px_rgba(245,158,11,0.12)]",
        pill: "text-amber-600",
      };
    }
    return {
      label: "Cần rèn luyện",
      bg: "bg-rose-500/10 text-rose-700 border-rose-300/60 shadow-[0_4px_16px_rgba(244,63,94,0.12)]",
      pill: "text-rose-600",
    };
  };

  // Helper to format date
  const formatDate = (isoString?: string | null) => {
    if (!isoString) return "N/A";
    try {
      const d = new Date(isoString);
      return new Intl.DateTimeFormat("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(d);
    } catch {
      return isoString;
    }
  };

  // Filter and sort the displayed sessions
  const filteredSessions = useMemo(() => {
    let result = [...sessions];

    // Search by Job Title or Company Name
    if (searchKeyword.trim()) {
      const kw = searchKeyword.toLowerCase().trim();
      result = result.filter((s) => {
        const job = jobCache[s.jobId];
        const title = job?.title?.toLowerCase() || "";
        const company = job?.companyName?.toLowerCase() || "";
        const sid = s.id.toLowerCase();
        return title.includes(kw) || company.includes(kw) || sid.includes(kw);
      });
    }

    // Filter by type
    if (activeFilter === "COMPLETED") {
      result = result.filter((s) => s.status === "COMPLETED");
    } else if (activeFilter === "HAS_CV") {
      result = result.filter((s) => Boolean(s.cvId));
    } else if (activeFilter === "NO_CV") {
      result = result.filter((s) => !s.cvId);
    } else if (activeFilter === "VOICE") {
      result = result.filter((s) => s.mode === "VOICE");
    }

    // Sort
    result.sort((a, b) => {
      if (sortBy === "NEWEST") {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      const scoreA = formatScore(a.overallScore) ?? -1;
      const scoreB = formatScore(b.overallScore) ?? -1;
      if (sortBy === "HIGHEST_SCORE") {
        return scoreB - scoreA;
      }
      return scoreA - scoreB;
    });

    return result;
  }, [sessions, searchKeyword, activeFilter, sortBy, jobCache]);

  // Summary Metrics
  const metrics = useMemo(() => {
    const completed = sessions.filter((s) => s.status === "COMPLETED");
    const withCv = sessions.filter((s) => Boolean(s.cvId));
    const scoredSessions = sessions.filter((s) => s.overallScore !== null && s.overallScore !== undefined);
    const avgScore = scoredSessions.length
      ? Math.round(
          scoredSessions.reduce((acc, s) => acc + (formatScore(s.overallScore) || 0), 0) /
            scoredSessions.length
        )
      : null;

    return {
      total: totalElements || sessions.length,
      completedCount: completed.length,
      withCvCount: withCv.length,
      avgScore,
    };
  }, [sessions, totalElements]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-50 text-slate-900 pb-24 relative overflow-hidden font-sans">
      {/* Liquid Glass Background Ambient Glows */}
      <div className="absolute top-0 left-1/4 w-[600px] h-[350px] bg-gradient-to-br from-emerald-400/12 via-teal-400/10 to-transparent rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute top-48 right-10 w-[500px] h-[300px] bg-gradient-to-bl from-cyan-400/12 via-blue-400/8 to-transparent rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute top-1/2 left-10 w-[450px] h-[300px] bg-gradient-to-tr from-indigo-400/8 via-purple-400/6 to-transparent rounded-full blur-3xl pointer-events-none -z-10" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 w-full">
        {/* Breadcrumb */}
        <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-5">
          <Link href="/" className="hover:text-emerald-600 transition">
            Trang chủ
          </Link>
          <span>›</span>
          <Link href="/interview" className="hover:text-emerald-600 transition">
            Phỏng vấn AI
          </Link>
          <span>›</span>
          <span className="text-slate-800 font-semibold truncate">Lịch sử phỏng vấn</span>
        </div>

        {/* Header Section with Liquid Glass Pill & Title */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-slate-200/80">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/80 backdrop-blur-xl border border-emerald-200/80 text-emerald-800 text-xs font-bold mb-3 shadow-[0_2px_12px_rgba(16,185,129,0.08)]">
              <History className="w-3.5 h-3.5 text-emerald-600" />
              <span>HỒ SƠ PHỎNG VẤN & BÁO CÁO NĂNG LỰC</span>
              <span className="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold uppercase">
                AI REPORT
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-tight">
              Lịch sử phỏng vấn AI
            </h1>
            <p className="mt-2 text-xs sm:text-sm text-slate-500 max-w-2xl leading-relaxed">
              Theo dõi tiến trình rèn luyện, đối chiếu điểm năng lực Rubric chuẩn hóa, xem lại minh chứng giọng nói và toàn văn báo cáo đánh giá chuyên sâu.
            </p>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => loadSessions(currentPage)}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/80 backdrop-blur-xl border border-slate-200/80 text-slate-700 text-xs font-bold hover:bg-slate-50 hover:border-slate-300 transition shadow-2xs active:scale-95 disabled:opacity-50"
              title="Làm mới dữ liệu"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-emerald-600" : "text-slate-500"}`} />
              <span className="hidden sm:inline">Làm mới</span>
            </button>
            <Link
              href="/interview/new"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs sm:text-sm font-extrabold transition shadow-md shadow-emerald-600/25 hover:shadow-lg hover:shadow-emerald-600/30 active:scale-95"
            >
              <Play className="w-4 h-4 fill-white" />
              <span>Phỏng vấn mới</span>
            </Link>
          </div>
        </div>

        {/* 4 Liquid Glass Summary Metric Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4 my-6">
          {/* Total Sessions */}
          <div className="relative group overflow-hidden rounded-2xl bg-white/70 backdrop-blur-xl border border-white/80 p-4 sm:p-5 shadow-[0_8px_30px_rgb(0,0,0,0.03)] hover:shadow-[0_12px_36px_rgba(0,0,0,0.06)] hover:border-emerald-200/80 transition-all duration-300">
            <div className="flex items-center justify-between">
              <span className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">Tổng số phiên</span>
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100/80">
                <Layers className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                {metrics.total}
              </span>
              <span className="text-xs text-slate-400 font-medium">buổi</span>
            </div>
            <div className="mt-2 text-[11px] text-slate-500">Đã lưu trữ trong tài khoản</div>
          </div>

          {/* Average Score */}
          <div className="relative group overflow-hidden rounded-2xl bg-white/70 backdrop-blur-xl border border-white/80 p-4 sm:p-5 shadow-[0_8px_30px_rgb(0,0,0,0.03)] hover:shadow-[0_12px_36px_rgba(0,0,0,0.06)] hover:border-emerald-200/80 transition-all duration-300">
            <div className="flex items-center justify-between">
              <span className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">Điểm trung bình</span>
              <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center border border-teal-100/80">
                <Award className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                {metrics.avgScore !== null ? metrics.avgScore : "--"}
              </span>
              <span className="text-xs text-slate-400 font-medium">/ 100</span>
            </div>
            <div className="mt-2 text-[11px] text-slate-500">
              {metrics.avgScore !== null
                ? metrics.avgScore >= 70
                  ? "Năng lực ổn định & sẵn sàng"
                  : "Cần tích cực ôn luyện thêm"
                : "Chưa có đủ điểm số"}
            </div>
          </div>

          {/* Sessions with CV */}
          <div className="relative group overflow-hidden rounded-2xl bg-white/70 backdrop-blur-xl border border-white/80 p-4 sm:p-5 shadow-[0_8px_30px_rgb(0,0,0,0.03)] hover:shadow-[0_12px_36px_rgba(0,0,0,0.06)] hover:border-emerald-200/80 transition-all duration-300">
            <div className="flex items-center justify-between">
              <span className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">Có CV đính kèm</span>
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100/80">
                <FileCheck className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                {metrics.withCvCount}
              </span>
              <span className="text-xs text-slate-400 font-medium">
                ({sessions.length > 0 ? Math.round((metrics.withCvCount / sessions.length) * 100) : 0}%)
              </span>
            </div>
            <div className="mt-2 text-[11px] text-slate-500">Đối chiếu trực tiếp kinh nghiệm CV</div>
          </div>

          {/* Completion Rate */}
          <div className="relative group overflow-hidden rounded-2xl bg-white/70 backdrop-blur-xl border border-white/80 p-4 sm:p-5 shadow-[0_8px_30px_rgb(0,0,0,0.03)] hover:shadow-[0_12px_36px_rgba(0,0,0,0.06)] hover:border-emerald-200/80 transition-all duration-300">
            <div className="flex items-center justify-between">
              <span className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">Hoàn thành</span>
              <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center border border-purple-100/80">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                {metrics.completedCount}
              </span>
              <span className="text-xs text-slate-400 font-medium">buổi</span>
            </div>
            <div className="mt-2 text-[11px] text-slate-500">Có báo cáo Rubric chi tiết</div>
          </div>
        </div>

        {/* Toolbar: Search & Filter Tabs */}
        <div className="bg-white/80 backdrop-blur-xl rounded-2xl border border-slate-200/80 p-3 sm:p-4 mb-6 shadow-[0_4px_20px_rgba(0,0,0,0.02)] flex flex-col md:flex-row items-center justify-between gap-3">
          {/* Search by Job title or company */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm theo tên vị trí, công ty..."
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-slate-50/80 hover:bg-white focus:bg-white border border-slate-200/80 focus:border-emerald-500 rounded-xl text-xs text-slate-800 placeholder-slate-400 outline-none transition font-medium"
            />
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 scrollbar-none">
            <button
              onClick={() => setActiveFilter("ALL")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                activeFilter === "ALL"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-slate-100/80 hover:bg-slate-200 text-slate-600"
              }`}
            >
              Tất cả ({sessions.length})
            </button>
            <button
              onClick={() => setActiveFilter("COMPLETED")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                activeFilter === "COMPLETED"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-slate-100/80 hover:bg-slate-200 text-slate-600"
              }`}
            >
              Đã hoàn thành
            </button>
            <button
              onClick={() => setActiveFilter("HAS_CV")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                activeFilter === "HAS_CV"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-slate-100/80 hover:bg-slate-200 text-slate-600"
              }`}
            >
              Có CV đính kèm
            </button>
            <button
              onClick={() => setActiveFilter("NO_CV")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                activeFilter === "NO_CV"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-slate-100/80 hover:bg-slate-200 text-slate-600"
              }`}
            >
              JD thuần túy
            </button>
            <button
              onClick={() => setActiveFilter("VOICE")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                activeFilter === "VOICE"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-slate-100/80 hover:bg-slate-200 text-slate-600"
              }`}
            >
              Giọng nói Live
            </button>
          </div>

          {/* Sort selection */}
          <div className="flex items-center gap-2 w-full md:w-auto justify-end">
            <span className="text-[11px] text-slate-400 font-semibold whitespace-nowrap hidden sm:inline">Sắp xếp:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs font-bold text-slate-700 outline-none cursor-pointer hover:bg-white"
            >
              <option value="NEWEST">Mới nhất trước</option>
              <option value="HIGHEST_SCORE">Điểm cao nhất</option>
              <option value="LOWEST_SCORE">Điểm thấp nhất</option>
            </select>
          </div>
        </div>

        {/* Content Section: Loading / Error / Session Grid */}
        {loading && (
          <div className="py-20 flex flex-col items-center justify-center text-slate-500 gap-3">
            <div className="relative">
              <div className="w-14 h-14 rounded-full bg-emerald-500/10 animate-ping absolute inset-0" />
              <div className="w-14 h-14 rounded-2xl bg-white/80 backdrop-blur-xl border border-emerald-200 flex items-center justify-center shadow-md relative z-10">
                <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
              </div>
            </div>
            <p className="text-sm font-bold text-slate-800">Đang tải lịch sử phỏng vấn...</p>
            <p className="text-xs text-slate-400">Đồng bộ dữ liệu phiên phỏng vấn và điểm số đánh giá</p>
          </div>
        )}

        {!loading && error && (
          <div className="max-w-md mx-auto my-12 p-6 rounded-3xl bg-white/80 backdrop-blur-xl border border-rose-200/80 text-center space-y-3 shadow-lg">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-200">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900">Không thể tải dữ liệu</h3>
            <p className="text-xs text-slate-500">{error}</p>
            <button
              onClick={() => loadSessions(currentPage)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition shadow-xs"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Thử lại</span>
            </button>
          </div>
        )}

        {!loading && !error && filteredSessions.length === 0 && (
          <div className="py-16 px-4 text-center max-w-lg mx-auto bg-white/60 backdrop-blur-xl rounded-3xl border border-slate-200/80 shadow-[0_8px_30px_rgb(0,0,0,0.02)] space-y-4">
            <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-emerald-500/10 to-teal-500/10 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto shadow-2xs">
              <History className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-black text-slate-900">Chưa tìm thấy buổi phỏng vấn nào</h3>
            <p className="text-xs text-slate-500 leading-relaxed max-w-sm mx-auto">
              {searchKeyword || activeFilter !== "ALL"
                ? "Không có buổi phỏng vấn nào khớp với bộ lọc tìm kiếm hiện tại của bạn. Thử xóa từ khóa hoặc chọn bộ lọc khác."
                : "Bạn chưa thực hiện buổi phỏng vấn AI nào. Hãy bắt đầu ngay buổi đầu tiên để nhận báo cáo năng lực và bộ điểm Rubric chi tiết!"}
            </p>
            <div className="pt-2">
              <Link
                href="/interview/new"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-md shadow-emerald-600/20 transition hover:scale-105"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>Bắt đầu phỏng vấn ngay</span>
              </Link>
            </div>
          </div>
        )}

        {/* Sessions Grid */}
        {!loading && !error && filteredSessions.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {filteredSessions.map((session) => {
              const job = jobCache[session.jobId];
              const scorePercent = formatScore(session.overallScore);
              const scoreBadge = getScoreBadge(scorePercent);
              const hasCv = Boolean(session.cvId);
              const isCompleted = session.status === "COMPLETED";
              const isActive = session.status === "ACTIVE" || session.status === "PENDING";
              const isFailed = session.status === "FAILED";
              const isCancelled = session.status === "CANCELLED";
              const targetHref = isActive
                ? `/interview/${session.id}`
                : `/interview/${session.id}/report`;

              return (
                <div
                  key={session.id}
                  onClick={() => router.push(targetHref)}
                  className="group relative rounded-3xl bg-white/75 backdrop-blur-xl border border-white/90 hover:border-emerald-300/80 p-5 sm:p-6 shadow-[0_8px_32px_rgba(0,0,0,0.03)] hover:shadow-[0_16px_48px_rgba(16,185,129,0.08)] transition-all duration-300 flex flex-col justify-between cursor-pointer hover:-translate-y-1 overflow-hidden"
                >
                  {/* Subtle Top Gradient Bar */}
                  <div
                    className={`absolute top-0 left-0 right-0 h-1 transition-colors ${
                      isCompleted
                        ? "bg-gradient-to-r from-emerald-500 to-teal-400"
                        : isFailed || isCancelled
                        ? "bg-gradient-to-r from-rose-400 to-slate-400"
                        : "bg-gradient-to-r from-amber-400 to-orange-400"
                    }`}
                  />

                  {/* Card Header: Job Title & Company */}
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-2.5">
                      <div className="flex-1 min-w-0">
                        {/* Company Badge / Level */}
                        <div className="flex items-center gap-2 flex-wrap text-[11px] font-bold text-slate-500 mb-1">
                          <span className="inline-flex items-center gap-1 text-slate-700 bg-slate-100/90 px-2 py-0.5 rounded-md border border-slate-200/60 truncate max-w-[150px]">
                            <Briefcase className="w-3 h-3 text-slate-500 shrink-0" />
                            <span className="truncate">{job?.companyName || "Doanh nghiệp"}</span>
                          </span>
                          {job?.jobLevel && (
                            <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 bg-zinc-100 text-zinc-700 rounded border border-zinc-200">
                              {job.jobLevel}
                            </span>
                          )}
                        </div>

                        {/* Tên Job (Job Title) */}
                        <h3 className="text-base font-extrabold text-slate-900 group-hover:text-emerald-700 transition line-clamp-2 leading-snug">
                          {job?.title || `Phiên phỏng vấn #${session.id.slice(0, 8)}`}
                        </h3>
                      </div>

                      {/* Overall Score Circle / Pill */}
                      <div className="shrink-0 flex flex-col items-center">
                        <div
                          className={`w-14 h-14 rounded-2xl flex flex-col items-center justify-center border font-mono transition-transform group-hover:scale-105 ${scoreBadge.bg}`}
                        >
                          {scorePercent !== null ? (
                            <>
                              <span className="text-lg font-black leading-none">{scorePercent}</span>
                              <span className="text-[9px] font-semibold opacity-70">/ 100</span>
                            </>
                          ) : (
                            <span className="text-[10px] font-bold text-center leading-tight px-1">
                              {isActive ? "Đang thi" : isFailed ? "Lỗi" : isCancelled ? "Đã hủy" : "Chưa có"}
                            </span>
                          )}
                        </div>
                        <span className={`text-[10px] font-bold mt-1 ${scoreBadge.pill}`}>
                          {scoreBadge.label}
                        </span>
                      </div>
                    </div>

                    {/* Metadata Badges: Có CV không & Hình thức phỏng vấn */}
                    <div className="flex items-center gap-2 flex-wrap my-3.5">
                      {/* Có CV không (Has CV Badge) */}
                      {hasCv ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200/70 shadow-2xs">
                          <FileCheck className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Có CV đính kèm</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200/70">
                          <FileX className="w-3.5 h-3.5 text-slate-400" />
                          <span>Không có CV (JD thuần)</span>
                        </span>
                      )}

                      {/* Hình thức (Mode) */}
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-violet-50 text-violet-800 border border-violet-200/70">
                        {session.mode === "VOICE" ? (
                          <>
                            <Mic className="w-3.5 h-3.5 text-violet-600" />
                            <span>Giọng nói Live</span>
                          </>
                        ) : (
                          <>
                            <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                            <span>Văn bản</span>
                          </>
                        )}
                      </span>

                      {/* Trạng thái (Status) */}
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                          isCompleted
                            ? "bg-teal-50 text-teal-800 border border-teal-200/70"
                            : isFailed
                            ? "bg-rose-50 text-rose-800 border border-rose-200/70"
                            : isCancelled
                            ? "bg-slate-100 text-slate-700 border border-slate-200/70"
                            : "bg-amber-50 text-amber-800 border border-amber-200/70"
                        }`}
                      >
                        {isCompleted ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" />
                            <span>Hoàn thành</span>
                          </>
                        ) : isFailed ? (
                          <>
                            <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                            <span>Gặp lỗi</span>
                          </>
                        ) : isCancelled ? (
                          <>
                            <AlertCircle className="w-3.5 h-3.5 text-slate-500" />
                            <span>Đã hủy</span>
                          </>
                        ) : (
                          <>
                            <Clock className="w-3.5 h-3.5 text-amber-600" />
                            <span>Đang diễn ra</span>
                          </>
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Card Footer: Timestamp & Action Link */}
                  <div className="pt-3.5 border-t border-slate-100/90 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 text-slate-400 text-[11px]">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{formatDate(session.createdAt)}</span>
                    </div>

                    <div
                      className={`inline-flex items-center gap-1 text-xs font-extrabold transition ${
                        isActive
                          ? "text-amber-600 group-hover:text-amber-700"
                          : "text-emerald-600 group-hover:text-emerald-700"
                      }`}
                    >
                      <span>{isActive ? "Tiếp tục phỏng vấn" : "Xem báo cáo"}</span>
                      <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination Controls */}
        {!loading && totalPages > 1 && (
          <div className="mt-10 flex items-center justify-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
              disabled={currentPage === 0}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-white/80 backdrop-blur-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition shadow-2xs disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Trước</span>
            </button>

            <span className="px-4 py-2 text-xs font-bold text-slate-600 bg-white/60 backdrop-blur-md rounded-xl border border-slate-200/70 shadow-2xs">
              Trang {currentPage + 1} / {totalPages}
            </span>

            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={currentPage >= totalPages - 1}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-white/80 backdrop-blur-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition shadow-2xs disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span>Sau</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
