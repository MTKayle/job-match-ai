"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  listMyCompanyJobsApi,
  publishJobApi,
  closeJobApi,
  updateJobApi,
  listJobRequirementsApi,
  addJobRequirementApi,
  deleteJobRequirementApi,
  BackendJobRequirementResponse,
} from "@/lib/api/job";
import { listCompanyApplicationsApi, listJobApplicationsApi } from "@/lib/api/application";
import { adaptBackendJob } from "@/lib/adapters/jobAdapter";
import { Job } from "@/types";
import { formatSalary, formatDate } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";
import { SmartAutocompleteInput } from "@/components/shared/SmartAutocompleteInput";
import {
  JOB_TITLES,
  VIETNAM_LOCATIONS,
  ALL_SKILL_SUGGESTIONS,
  JOB_SEARCH_SUGGESTIONS,
} from "@/lib/data/cvSuggestions";
import {
  Briefcase,
  Plus,
  Users,
  MapPin,
  Clock,
  Layers,
  Sparkles,
  Search,
  CheckCircle2,
  AlertCircle,
  Eye,
  RefreshCw,
  LayoutGrid,
  List,
  Building2,
  TrendingUp,
  X,
  Share2,
  AlertTriangle,
  Edit3,
  Loader2,
  Copy,
} from "lucide-react";

type JobFilterStatus = "ALL" | "PUBLISHED" | "DRAFT" | "CLOSED";
type SortOption = "NEWEST" | "MOST_APPLICANTS" | "HIGHEST_SALARY" | "DEADLINE";

interface ExtendedJob extends Job {
  backendStatus?: string;
  totalApplicants: number;
  avgMatchScore?: number | null;
  highMatchCount?: number;
}

function getDeadlineBadge(deadlineStr: string | undefined, nowMs: number): { text: string; urgent: boolean; expired: boolean } | null {
  if (!deadlineStr) return null;
  const target = new Date(deadlineStr).getTime();
  if (Number.isNaN(target)) return null;
  const diffDays = Math.ceil((target - nowMs) / 86400000);
  if (diffDays < 0) return { text: "Hết hạn", urgent: false, expired: true };
  if (diffDays <= 7) return { text: diffDays === 0 ? "Hết hạn hôm nay" : `Còn ${diffDays} ngày`, urgent: true, expired: false };
  return null;
}

function RecruiterJobsContent({
  initialQuery,
  initialStatus,
}: {
  initialQuery: string;
  initialStatus: string | null;
}) {
  const { recruiter, syncNotifications } = useAppStore();
  const [referenceNow] = useState(() => Date.now());

  const [jobs, setJobs] = useState<ExtendedJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState(initialQuery);
  const [statusFilter, setStatusFilter] = useState<JobFilterStatus>(
    initialStatus === "PUBLISHED" || initialStatus === "DRAFT" || initialStatus === "CLOSED"
      ? initialStatus
      : "ALL"
  );
  const [sortBy, setSortBy] = useState<SortOption>("NEWEST");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Quick preview modal state
  const [previewJob, setPreviewJob] = useState<ExtendedJob | null>(null);

  // Close confirmation & inline feedback
  const [confirmCloseJob, setConfirmCloseJob] = useState<ExtendedJob | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Edit Job modal state
  const [editJob, setEditJob] = useState<ExtendedJob | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editMinSalary, setEditMinSalary] = useState<number>(0);
  const [editMaxSalary, setEditMaxSalary] = useState<number>(0);
  const [editClosesOn, setEditClosesOn] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editRequirements, setEditRequirements] = useState<BackendJobRequirementResponse[]>([]);
  const [editNewSkill, setEditNewSkill] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  const showToast = (type: "success" | "error", text: string) => {
    setFeedbackToast({ type, text });
    setTimeout(() => setFeedbackToast(null), 4000);
  };

  const handleCopyJobLink = async (job: ExtendedJob) => {
    try {
      const shareUrl = `${window.location.origin}/jobs?query=${encodeURIComponent(job.title)}`;
      await navigator.clipboard.writeText(shareUrl);
      showToast("success", `Đã sao chép liên kết tin "${job.title}"!`);
    } catch {
      showToast("error", "Không thể sao chép liên kết lúc này.");
    }
  };

  const openEditModal = async (job: ExtendedJob) => {
    setEditJob(job);
    setEditTitle(job.title || "");
    setEditLocation(job.location || "");
    setEditMinSalary(job.minSalary || 0);
    setEditMaxSalary(job.maxSalary || 0);
    setEditClosesOn(job.deadline ? job.deadline.slice(0, 10) : "");
    setEditDescription(job.description || "");
    setEditNewSkill("");
    try {
      const reqs = await listJobRequirementsApi(job.id);
      setEditRequirements(Array.isArray(reqs) ? reqs : []);
    } catch {
      setEditRequirements([]);
    }
  };

  const handleSaveEditJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editJob || !editTitle.trim()) return;
    setEditSaving(true);
    try {
      await updateJobApi(editJob.id, {
        title: editTitle.trim(),
        description: editDescription.trim() || editJob.description || editTitle.trim(),
        location: editLocation.trim() || undefined,
        salaryMin: editMinSalary > 0 ? editMinSalary : undefined,
        salaryMax: editMaxSalary > 0 ? editMaxSalary : undefined,
        salaryCurrency: "VND",
        closesOn: editClosesOn || undefined,
      });
      await fetchJobs();
      setEditJob(null);
      showToast("success", "Đã cập nhật tin tuyển dụng thành công!");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : undefined;
      showToast("error", msg || "Không thể cập nhật tin tuyển dụng.");
    } finally {
      setEditSaving(false);
    }
  };

  const handleAddEditSkill = async (explicitSkill?: string) => {
    const trimmed = (explicitSkill ?? editNewSkill).trim();
    if (!editJob || !trimmed) return;
    try {
      const created = await addJobRequirementApi(editJob.id, {
        category: "SKILL",
        name: trimmed,
        isRequired: true,
      });
      setEditRequirements((prev) => [...prev, created]);
      setEditNewSkill("");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : undefined;
      showToast("error", msg || "Không thể thêm kỹ năng yêu cầu.");
    }
  };

  const handleDeleteEditSkill = async (reqId: string) => {
    if (!editJob) return;
    try {
      await deleteJobRequirementApi(editJob.id, reqId);
      setEditRequirements((prev) => prev.filter((r) => r.id !== reqId));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : undefined;
      showToast("error", msg || "Không thể xóa kỹ năng yêu cầu.");
    }
  };

  const fetchJobs = async () => {
    setLoading(true);
    try {
      const myJobs = await listMyCompanyJobsApi();
      if (Array.isArray(myJobs)) {
        // Fetch company applications once to compute per-job AI Match insights
        const jobStatsMap = new Map<string, { count: number; scores: number[]; highCount: number }>();
        try {
          const appsPage = await listCompanyApplicationsApi({ size: 200 });
          if (appsPage && Array.isArray(appsPage.content)) {
            appsPage.content.forEach((app) => {
              const cur = jobStatsMap.get(app.jobId) || { count: 0, scores: [], highCount: 0 };
              cur.count += 1;
              if (typeof app.matchScore === "number" && app.matchScore > 0) {
                const pct = app.matchScore <= 1 ? Math.round(app.matchScore * 100) : Math.round(app.matchScore);
                cur.scores.push(pct);
                if (pct >= 85) cur.highCount += 1;
              }
              jobStatsMap.set(app.jobId, cur);
            });
          }
        } catch {
          // Non-fatal fallback
        }

        const jobsWithApps = await Promise.all(
          myJobs.map(async (b) => {
            const adapted = adaptBackendJob(b);
            const mapStat = jobStatsMap.get(b.id);
            let appCount = mapStat?.count ?? (b.applicantCount ?? 0);
            if (!mapStat) {
              try {
                const res = await listJobApplicationsApi(b.id, { size: 1 });
                if (res && typeof res.totalElements === "number") {
                  appCount = res.totalElements;
                }
              } catch {
                // fallback
              }
            }
            const avgMatchScore =
              mapStat && mapStat.scores.length > 0
                ? Math.round(mapStat.scores.reduce((s, x) => s + x, 0) / mapStat.scores.length)
                : null;

            return {
              ...adapted,
              backendStatus: b.jobStatus,
              totalApplicants: appCount,
              applicantsCount: appCount,
              avgMatchScore,
              highMatchCount: mapStat?.highCount ?? 0,
            } as ExtendedJob;
          })
        );

        setJobs(jobsWithApps);
        syncNotifications().catch(() => {});
        setLoading(false);
        return;
      }
    } catch {
      // Backend error fallback
    }

    setJobs([]);
    setLoading(false);
  };

  useEffect(() => {
    fetchJobs();
  }, []);

  const handlePublish = async (id: string) => {
    setActionLoadingId(id);
    try {
      await publishJobApi(id);
      await fetchJobs();
      showToast("success", "Đã xuất bản tin tuyển dụng thành công!");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : undefined;
      showToast("error", msg || "Lỗi xuất bản tin tuyển dụng");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleConfirmClose = async () => {
    if (!confirmCloseJob) return;
    const id = confirmCloseJob.id;
    setActionLoadingId(id);
    try {
      await closeJobApi(id);
      setConfirmCloseJob(null);
      await fetchJobs();
      showToast("success", "Đã đóng tin tuyển dụng.");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : undefined;
      showToast("error", msg || "Lỗi đóng tin tuyển dụng");
    } finally {
      setActionLoadingId(null);
    }
  };

  // KPI calculations
  const totalJobsCount = jobs.length;
  const publishedJobsCount = jobs.filter((j) => j.backendStatus === "PUBLISHED").length;
  const draftJobsCount = jobs.filter((j) => j.backendStatus === "DRAFT").length;
  const closedJobsCount = jobs.filter((j) => j.backendStatus === "CLOSED").length;
  const totalApplicantsCount = jobs.reduce((acc, j) => acc + (j.totalApplicants || 0), 0);
  const jobsWithApplicants = jobs.filter((j) => (j.totalApplicants || 0) > 0);

  // Filter & Sort
  const filteredJobs = useMemo(() => {
    const result = jobs.filter((j) => {
      const q = query.trim().toLowerCase();
      const matchQuery =
        !q ||
        j.title.toLowerCase().includes(q) ||
        j.location.toLowerCase().includes(q) ||
        j.skillsRequired.some((s) => s.toLowerCase().includes(q));

      if (!matchQuery) return false;

      if (statusFilter === "ALL") return true;
      if (statusFilter === "PUBLISHED") return j.backendStatus === "PUBLISHED";
      if (statusFilter === "DRAFT") return j.backendStatus === "DRAFT";
      if (statusFilter === "CLOSED") return j.backendStatus === "CLOSED";
      return true;
    });

    result.sort((a, b) => {
      if (sortBy === "NEWEST") {
        return new Date(b.postedDate).getTime() - new Date(a.postedDate).getTime();
      }
      if (sortBy === "MOST_APPLICANTS") {
        return (b.totalApplicants || 0) - (a.totalApplicants || 0);
      }
      if (sortBy === "HIGHEST_SALARY") {
        return (b.maxSalary || 0) - (a.maxSalary || 0);
      }
      if (sortBy === "DEADLINE") {
        return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
      }
      return 0;
    });

    return result;
  }, [jobs, query, statusFilter, sortBy]);

  return (
    <div className="bg-slate-50/70 min-h-screen flex-1">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-6">
        {/* Top Banner / Header (Unified Deep Emerald Aurora) */}
        <div className="bg-gradient-to-br from-[#041f18] via-[#06382b] to-[#0f172a] rounded-3xl p-6 sm:p-8 text-white relative overflow-hidden shadow-xl border border-emerald-800/40">
          <div className="absolute -right-12 -bottom-12 w-72 h-72 bg-emerald-400/15 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute right-1/3 -top-12 w-52 h-52 bg-teal-400/10 rounded-full blur-2xl pointer-events-none" />

          <svg
            aria-hidden="true"
            className="hidden md:block absolute right-6 bottom-0 h-full w-60 text-emerald-400/10 pointer-events-none"
            viewBox="0 0 260 220"
            fill="none"
          >
            <path d="M60 20L150 110L60 200" stroke="currentColor" strokeWidth="1.5" />
            <path d="M120 20L210 110L120 200" stroke="currentColor" strokeWidth="1.5" />
          </svg>

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-emerald-400/15 border border-emerald-400/30 rounded-full text-emerald-200 text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
                <span>JobMatch AI Recruiter Hub</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                Quản lý Tin Tuyển dụng
              </h1>
              <p className="text-xs sm:text-sm text-emerald-100/80 leading-relaxed">
                Theo dõi toàn bộ vị trí đang tuyển, kiểm soát hạn nộp hồ sơ, giám sát điểm AI Match theo từng job và tối ưu luồng ứng viên.
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={fetchJobs}
                disabled={loading}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white/10 hover:bg-white/15 text-white font-semibold text-xs rounded-xl border border-white/15 transition cursor-pointer disabled:opacity-50 backdrop-blur-md"
                title="Cập nhật dữ liệu từ máy chủ"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                <span>Làm mới</span>
              </button>

              <Link
                href="/recruiter/jobs/new"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#009951] hover:bg-[#008043] text-white font-bold text-xs rounded-xl shadow-lg shadow-emerald-950/40 transition hover:scale-[1.02] active:scale-[0.98]"
              >
                <Plus className="w-4 h-4" />
                <span>Đăng tin tuyển dụng mới</span>
              </Link>
            </div>
          </div>
        </div>

        {/* New Applications Notification Alert Banner */}
        {totalApplicantsCount > 0 && (
          <div className="bg-gradient-to-r from-emerald-50 via-teal-50/80 to-white border border-emerald-200/90 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#009951] text-white flex items-center justify-center shrink-0 shadow-sm">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-sm text-emerald-950">
                    Hệ thống đã tiếp nhận {totalApplicantsCount} hồ sơ ứng tuyển cho doanh nghiệp
                  </span>
                  <span className="px-2 py-0.5 bg-emerald-200/70 text-emerald-900 text-[10px] font-black rounded-md uppercase tracking-wider">
                    Live AI Sync
                  </span>
                </div>
                <p className="text-xs text-emerald-800/80 mt-0.5 line-clamp-1">
                  Các vị trí nổi bật: {jobsWithApplicants.slice(0, 3).map((j) => `"${j.title}" (${j.totalApplicants} HS)`).join(", ")}.
                </p>
              </div>
            </div>

            <Link
              href="/recruiter/applicants"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#009951] hover:bg-[#008043] text-white text-xs font-bold rounded-xl shadow-xs transition shrink-0"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Xem & Xếp hạng ứng viên AI →</span>
            </Link>
          </div>
        )}

        {/* 4 Stats Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs hover:border-slate-300 transition relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1 bg-slate-700" />
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Tổng số tin đăng
              </span>
              <div className="p-2 bg-slate-100 rounded-xl text-slate-700">
                <Briefcase className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-black text-slate-950">{totalJobsCount}</div>
            <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1 truncate">
              <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
              <span className="truncate">{recruiter.companyName || "Doanh nghiệp của bạn"}</span>
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs hover:border-emerald-300 transition relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1 bg-[#009951]" />
            <div className="flex items-center justify-between text-emerald-600 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                Đang mở tuyển
              </span>
              <div className="p-2 bg-emerald-50 rounded-xl text-emerald-700">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600" />
                </span>
              </div>
            </div>
            <div className="text-2xl font-black text-emerald-700">{publishedJobsCount}</div>
            <p className="text-[11px] text-emerald-700/80 mt-1">Hiển thị công khai tới ứng viên</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs hover:border-blue-300 transition relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1 bg-blue-500" />
            <div className="flex items-center justify-between text-blue-600 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-800">
                Hồ sơ tiếp nhận
              </span>
              <div className="p-2 bg-blue-50 rounded-xl text-blue-700">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-black text-blue-800">{totalApplicantsCount}</div>
            <p className="text-[11px] text-blue-700/80 mt-1">
              {totalApplicantsCount > 0
                ? `${totalApplicantsCount} ứng viên đã nộp đơn`
                : "Chưa có ứng viên mới"}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs hover:border-amber-300 transition relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1 bg-amber-500" />
            <div className="flex items-center justify-between text-amber-600 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                Bản nháp & Đã đóng
              </span>
              <div className="p-2 bg-amber-50 rounded-xl text-amber-700">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-black text-slate-800">
              {draftJobsCount} nháp <span className="text-xs font-normal text-slate-400">/ {closedJobsCount} đóng</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">Quản lý vòng đời tin tuyển dụng</p>
          </div>
        </div>

        {/* Toolbar: Search, Status Filter Tabs, Sort, View Toggle */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
            <button
              type="button"
              onClick={() => setStatusFilter("ALL")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                statusFilter === "ALL"
                  ? "bg-[#009951] text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-[#00875a]"
              }`}
            >
              <span>Tất cả</span>
              <span
                className={`px-1.5 py-0.2 rounded-md text-[10px] ${
                  statusFilter === "ALL" ? "bg-white/20 text-white" : "bg-white text-slate-700"
                }`}
              >
                {totalJobsCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter("PUBLISHED")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                statusFilter === "PUBLISHED"
                  ? "bg-emerald-700 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span>Đang tuyển</span>
              <span
                className={`px-1.5 py-0.2 rounded-md text-[10px] ${
                  statusFilter === "PUBLISHED" ? "bg-white/20 text-white" : "bg-white text-slate-700"
                }`}
              >
                {publishedJobsCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter("DRAFT")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                statusFilter === "DRAFT"
                  ? "bg-amber-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              <span>Bản nháp</span>
              <span
                className={`px-1.5 py-0.2 rounded-md text-[10px] ${
                  statusFilter === "DRAFT" ? "bg-white/20 text-white" : "bg-white text-slate-700"
                }`}
              >
                {draftJobsCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter("CLOSED")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                statusFilter === "CLOSED"
                  ? "bg-slate-700 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <span>Đã đóng</span>
              <span
                className={`px-1.5 py-0.2 rounded-md text-[10px] ${
                  statusFilter === "CLOSED" ? "bg-white/20 text-white" : "bg-white text-slate-700"
                }`}
              >
                {closedJobsCount}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <SmartAutocompleteInput
              value={query}
              onChange={setQuery}
              suggestions={JOB_SEARCH_SUGGESTIONS}
              openOnFocus={false}
              wrapperClassName="relative flex-1 sm:w-64"
              leftIcon={<Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none z-10" />}
              rightElement={
                query ? (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : undefined
              }
              placeholder="Tìm theo chức danh, kỹ năng..."
              className="w-full pl-9 pr-7 py-1.5 text-xs bg-slate-50 focus:bg-white rounded-xl border border-slate-200 focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 outline-none transition"
            />

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="text-xs px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-slate-700 font-medium cursor-pointer focus:border-[#009951]"
            >
              <option value="NEWEST">Mới nhất</option>
              <option value="MOST_APPLICANTS">Nhiều hồ sơ nhất</option>
              <option value="HIGHEST_SALARY">Lương cao nhất</option>
              <option value="DEADLINE">Hạn nộp gần nhất</option>
            </select>

            <div className="hidden sm:inline-flex items-center p-0.5 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-white text-slate-950 shadow-xs"
                    : "text-slate-500 hover:text-slate-900"
                }`}
                title="Dạng lưới thẻ"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  viewMode === "table"
                    ? "bg-white text-slate-950 shadow-xs"
                    : "text-slate-500 hover:text-slate-900"
                }`}
                title="Dạng bảng chi tiết"
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Jobs Content: Grid or Table */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-52 bg-white rounded-3xl border border-slate-200 animate-pulse"
              />
            ))}
          </div>
        ) : filteredJobs.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3 shadow-xs">
            <div className="w-14 h-14 bg-emerald-50 text-[#00875a] rounded-2xl flex items-center justify-center mx-auto border border-emerald-200/80">
              <Briefcase className="w-7 h-7" />
            </div>
            <h3 className="font-bold text-base text-slate-900">Không tìm thấy tin tuyển dụng nào</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              {query
                ? `Không có kết quả nào khớp với từ khóa "${query}". Vui lòng thử từ khóa khác.`
                : "Hiện tại doanh nghiệp của bạn chưa có tin tuyển dụng nào trong trạng thái này."}
            </p>
            <Link
              href="/recruiter/jobs/new"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#009951] hover:bg-[#008043] text-white font-bold text-xs rounded-xl shadow-xs transition"
            >
              <Plus className="w-4 h-4" />
              <span>Đăng tin tuyển dụng mới ngay</span>
            </Link>
          </div>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredJobs.map((job) => {
              const isPublished = job.backendStatus === "PUBLISHED";
              const isDraft = job.backendStatus === "DRAFT";
              const isClosed = job.backendStatus === "CLOSED";
              const hasApplicants = (job.totalApplicants || 0) > 0;
              const deadlineInfo = getDeadlineBadge(job.deadline, referenceNow);

              return (
                <div
                  key={job.id}
                  className="bg-white rounded-3xl border border-slate-200/90 hover:border-emerald-300 p-5 sm:p-6 shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between group relative overflow-hidden"
                >
                  <div
                    className={`absolute top-0 left-0 right-0 h-1 ${
                      isPublished
                        ? "bg-gradient-to-r from-[#009951] to-teal-400"
                        : isDraft
                        ? "bg-amber-400"
                        : "bg-slate-300"
                    }`}
                  />

                  <div className="space-y-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 p-2 flex items-center justify-center shrink-0 group-hover:scale-105 transition">
                          <img
                            src={job.companyLogo || "/images/companies/fpt.svg"}
                            alt={job.company}
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <div className="min-w-0">
                          <h3
                            onClick={() => setPreviewJob(job)}
                            className="font-bold text-base text-slate-900 hover:text-[#00875a] transition cursor-pointer line-clamp-1"
                            title={job.title}
                          >
                            {job.title}
                          </h3>
                          <p className="text-xs text-slate-500 font-medium truncate">
                            {job.company || recruiter.companyName || "Doanh nghiệp"}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {isPublished && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold rounded-lg shadow-2xs">
                            <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                            <span>Đang tuyển</span>
                          </span>
                        )}
                        {isDraft && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold rounded-lg">
                            <span className="w-2 h-2 rounded-full bg-amber-500" />
                            <span>Bản nháp</span>
                          </span>
                        )}
                        {isClosed && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-bold rounded-lg">
                            <span>Đã đóng</span>
                          </span>
                        )}

                        {deadlineInfo && isPublished && (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                              deadlineInfo.expired
                                ? "bg-rose-50 text-rose-700 border border-rose-200"
                                : "bg-amber-50 text-amber-700 border border-amber-200"
                            }`}
                          >
                            {deadlineInfo.text}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                      <div className="flex items-center gap-1.5 text-slate-600 bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-100">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{job.location} ({job.workplaceType})</span>
                      </div>

                      <div className="flex items-center gap-1.5 text-[#00875a] font-bold bg-emerald-50/70 px-2.5 py-1.5 rounded-xl border border-emerald-100">
                        <TrendingUp className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate">{formatSalary(job.minSalary, job.maxSalary)}</span>
                      </div>

                      <div className="flex items-center gap-1.5 text-slate-600 bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-100">
                        <Briefcase className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">KN: {job.experienceLevel}</span>
                      </div>

                      <div className="flex items-center gap-1.5 text-slate-500 bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-100">
                        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">Hạn: <strong>{formatDate(job.deadline)}</strong></span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {job.skillsRequired.slice(0, 4).map((skill) => (
                        <span
                          key={skill}
                          className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md text-[10px] font-semibold border border-slate-200"
                        >
                          {skill}
                        </span>
                      ))}
                      {job.skillsRequired.length > 4 && (
                        <span className="px-1.5 py-0.5 text-slate-400 text-[10px] font-mono">
                          +{job.skillsRequired.length - 4} kỹ năng
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <div
                        className={`px-3 py-1.5 rounded-xl border flex items-center gap-2 ${
                          hasApplicants
                            ? "bg-emerald-50 border-emerald-200 text-emerald-950 font-bold"
                            : "bg-slate-50 border-slate-200 text-slate-600"
                        }`}
                      >
                        <Users className={`w-4 h-4 ${hasApplicants ? "text-[#00875a]" : "text-slate-400"}`} />
                        <span className="text-sm font-black">{job.totalApplicants}</span>
                        <span className="text-xs font-normal">HS</span>
                      </div>

                      {job.avgMatchScore ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-800 text-[11px] font-bold">
                          <Sparkles className="w-3 h-3 text-amber-500" />
                          AI TB: {job.avgMatchScore}%
                        </span>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isDraft && (
                        <button
                          type="button"
                          onClick={() => handlePublish(job.id)}
                          disabled={actionLoadingId === job.id}
                          className="px-3 py-2 bg-[#009951] hover:bg-[#008043] text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50"
                        >
                          {actionLoadingId === job.id ? "Đang xử lý..." : "Xuất bản"}
                        </button>
                      )}

                      {isPublished && (
                        <button
                          type="button"
                          onClick={() => setConfirmCloseJob(job)}
                          disabled={actionLoadingId === job.id}
                          className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition cursor-pointer disabled:opacity-50"
                        >
                          {actionLoadingId === job.id ? "..." : "Đóng"}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleCopyJobLink(job)}
                        className="p-2 text-slate-500 hover:text-[#00875a] hover:bg-emerald-50 rounded-xl transition cursor-pointer"
                        title="Sao chép liên kết chia sẻ tin"
                      >
                        <Share2 className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditModal(job)}
                        className="p-2 text-slate-500 hover:text-[#00875a] hover:bg-emerald-50 rounded-xl transition cursor-pointer"
                        title="Chỉnh sửa tin tuyển dụng"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setPreviewJob(job)}
                        className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                        title="Xem chi tiết tin"
                      >
                        <Eye className="w-4 h-4" />
                      </button>

                      <Link
                        href={`/recruiter/applicants?jobId=${job.id}`}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 font-bold text-xs rounded-xl transition ${
                          hasApplicants
                            ? "bg-[#009951] hover:bg-[#008043] text-white shadow-xs"
                            : "bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-[#00875a] border border-slate-200"
                        }`}
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>Xếp hạng AI</span>
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3.5 px-6">Vị trí & Chức danh</th>
                    <th className="py-3.5 px-4">Địa điểm & Hình thức</th>
                    <th className="py-3.5 px-4">Mức lương</th>
                    <th className="py-3.5 px-4">Trạng thái</th>
                    <th className="py-3.5 px-4 text-center">Hồ sơ & AI TB</th>
                    <th className="py-3.5 px-4">Hạn nộp</th>
                    <th className="py-3.5 px-6 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredJobs.map((job) => {
                    const isPublished = job.backendStatus === "PUBLISHED";
                    const isDraft = job.backendStatus === "DRAFT";
                    const isClosed = job.backendStatus === "CLOSED";
                    const hasApplicants = (job.totalApplicants || 0) > 0;

                    return (
                      <tr key={job.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-4 px-6">
                          <div className="flex items-center gap-3">
                            <img
                              src={job.companyLogo || "/images/companies/fpt.svg"}
                              alt={job.company}
                              className="w-10 h-10 rounded-xl object-contain border border-slate-200 p-1 shrink-0"
                            />
                            <div>
                              <p
                                onClick={() => setPreviewJob(job)}
                                className="font-bold text-sm text-slate-950 hover:text-[#00875a] transition cursor-pointer"
                              >
                                {job.title}
                              </p>
                              <p className="text-[11px] text-slate-500">{job.company}</p>
                            </div>
                          </div>
                        </td>

                        <td className="py-4 px-4 text-slate-700 font-medium">
                          <div>{job.location} ({job.workplaceType})</div>
                          <div className="text-[11px] text-slate-500 font-normal">KN: {job.experienceLevel}</div>
                        </td>

                        <td className="py-4 px-4 text-[#00875a] font-bold">
                          {formatSalary(job.minSalary, job.maxSalary)}
                        </td>

                        <td className="py-4 px-4">
                          {isPublished && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold rounded-md">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                              Đang tuyển
                            </span>
                          )}
                          {isDraft && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold rounded-md">
                              Bản nháp
                            </span>
                          )}
                          {isClosed && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-bold rounded-md">
                              Đã đóng
                            </span>
                          )}
                        </td>

                        <td className="py-4 px-4 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl font-black text-xs ${
                                hasApplicants
                                  ? "bg-emerald-100 text-emerald-950 border border-emerald-200"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              <Users className="w-3.5 h-3.5 text-[#00875a]" />
                              <span>{job.totalApplicants}</span>
                            </span>
                            {job.avgMatchScore ? (
                              <span className="px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-bold text-[10px]">
                                {job.avgMatchScore}%
                              </span>
                            ) : null}
                          </div>
                        </td>

                        <td className="py-4 px-4 text-slate-500 text-[11px]">
                          {formatDate(job.deadline)}
                        </td>

                        <td className="py-4 px-6 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {isDraft && (
                              <button
                                type="button"
                                onClick={() => handlePublish(job.id)}
                                className="px-2.5 py-1.5 bg-[#009951] hover:bg-[#008043] text-white rounded-lg font-bold text-xs transition cursor-pointer"
                              >
                                Xuất bản
                              </button>
                            )}
                            {isPublished && (
                              <button
                                type="button"
                                onClick={() => setConfirmCloseJob(job)}
                                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold text-xs transition cursor-pointer"
                              >
                                Đóng
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(job)}
                              className="p-1.5 text-slate-500 hover:text-[#00875a] hover:bg-emerald-50 rounded-lg transition cursor-pointer"
                              title="Chỉnh sửa tin"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <Link
                              href={`/recruiter/applicants?jobId=${job.id}`}
                              className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-lg font-bold text-xs border border-emerald-200 transition"
                            >
                              <Layers className="w-3.5 h-3.5" />
                              <span>Xếp hạng ({job.totalApplicants})</span>
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Quick Job Details Preview Modal */}
        {previewJob && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 relative max-h-[90vh] overflow-y-auto space-y-6">
              <button
                type="button"
                onClick={() => setPreviewJob(null)}
                className="absolute top-5 right-5 p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-slate-50 border border-slate-200 p-2 flex items-center justify-center shrink-0">
                  <img
                    src={previewJob.companyLogo || "/images/companies/fpt.svg"}
                    alt={previewJob.company}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-xl font-bold text-slate-950">{previewJob.title}</h2>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold rounded-md ${
                        previewJob.backendStatus === "PUBLISHED"
                          ? "bg-emerald-100 text-emerald-800"
                          : previewJob.backendStatus === "CLOSED"
                          ? "bg-slate-200 text-slate-700"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {previewJob.backendStatus === "PUBLISHED"
                        ? "Đang tuyển"
                        : previewJob.backendStatus === "CLOSED"
                        ? "Đã đóng"
                        : "Bản nháp"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {previewJob.company} • {previewJob.location} • Kinh nghiệm: {previewJob.experienceLevel}
                  </p>
                  <p className="text-xs text-[#00875a] font-bold mt-1">
                    Mức lương: {formatSalary(previewJob.minSalary, previewJob.maxSalary)}
                  </p>
                </div>
              </div>

              <div className="space-y-4 text-xs text-slate-700 leading-relaxed border-t border-slate-100 pt-4">
                <div>
                  <h4 className="font-bold text-slate-900 text-sm mb-1.5">Mô tả công việc:</h4>
                  <p className="whitespace-pre-line bg-slate-50 p-4 rounded-2xl border border-slate-200">
                    {previewJob.description || "Chưa có mô tả chi tiết."}
                  </p>
                </div>

                {previewJob.responsibilities && previewJob.responsibilities.length > 0 && (
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm mb-1.5">Trách nhiệm chính:</h4>
                    <ul className="space-y-1 list-disc list-inside bg-slate-50 p-4 rounded-2xl border border-slate-200">
                      {previewJob.responsibilities.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {previewJob.skillsRequired && (
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm mb-1.5">Kỹ năng yêu cầu:</h4>
                    <div className="flex flex-wrap gap-1.5">
                      {previewJob.skillsRequired.map((s) => (
                        <span
                          key={s}
                          className="px-2.5 py-1 bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200 rounded-lg text-xs"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyJobLink(previewJob)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#00875a] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Sao chép liên kết chia sẻ</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewJob(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                  >
                    Đóng
                  </button>
                  <Link
                    href={`/recruiter/applicants?jobId=${previewJob.id}`}
                    className="px-5 py-2 bg-[#009951] hover:bg-[#008043] text-white font-bold text-xs rounded-xl shadow-sm transition"
                  >
                    Xem bảng xếp hạng AI ({previewJob.totalApplicants}) →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Feedback Toast */}
        {feedbackToast && (
          <div
            className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-2xl shadow-xl text-xs font-bold flex items-center gap-2 border ${
              feedbackToast.type === "success"
                ? "bg-emerald-950 text-white border-emerald-700"
                : "bg-rose-600 text-white border-rose-500"
            }`}
          >
            {feedbackToast.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4" />
            )}
            <span>{feedbackToast.text}</span>
          </div>
        )}

        {/* Close Job Confirmation Modal */}
        {confirmCloseJob && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs animate-in fade-in">
            <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-950">Đóng tin tuyển dụng?</h3>
                  <p className="text-xs text-slate-600 mt-1">
                    Tin <strong>{confirmCloseJob.title}</strong> sẽ không còn hiển thị công khai và ứng viên sẽ không thể nộp đơn mới.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setConfirmCloseJob(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleConfirmClose}
                  disabled={actionLoadingId === confirmCloseJob.id}
                  className="px-4 py-2 bg-[#009951] hover:bg-[#008043] text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {actionLoadingId === confirmCloseJob.id ? "Đang đóng..." : "Xác nhận đóng tin"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Edit Job Modal */}
        {editJob && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs animate-in fade-in">
            <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 relative max-h-[90vh] overflow-y-auto space-y-5">
              <button
                type="button"
                onClick={() => setEditJob(null)}
                className="absolute top-5 right-5 p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-3 pr-10 pb-3 border-b border-slate-100">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#00875a] border border-emerald-200 flex items-center justify-center shrink-0">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                    Cập nhật tin tuyển dụng
                  </span>
                  <h3 className="text-lg font-bold text-slate-950 leading-tight">{editJob.title}</h3>
                </div>
              </div>

              <form onSubmit={handleSaveEditJob} className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Chức danh *</label>
                  <SmartAutocompleteInput
                    required
                    value={editTitle}
                    onChange={setEditTitle}
                    suggestions={JOB_TITLES}
                    wrapperClassName="relative w-full"
                    dropdownClassName="z-50"
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Địa điểm</label>
                    <SmartAutocompleteInput
                      value={editLocation}
                      onChange={setEditLocation}
                      suggestions={VIETNAM_LOCATIONS}
                      maxResults={10}
                      wrapperClassName="relative w-full"
                      dropdownClassName="z-50"
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Hạn nộp hồ sơ</label>
                    <input
                      type="date"
                      value={editClosesOn}
                      onChange={(e) => setEditClosesOn(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Lương tối thiểu (VND)</label>
                    <input
                      type="number"
                      step={1000000}
                      value={editMinSalary}
                      onChange={(e) => setEditMinSalary(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 outline-none font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Lương tối đa (VND)</label>
                    <input
                      type="number"
                      step={1000000}
                      value={editMaxSalary}
                      onChange={(e) => setEditMaxSalary(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 outline-none font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Mô tả chi tiết</label>
                  <textarea
                    rows={5}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 outline-none leading-relaxed"
                  />
                </div>
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <label className="block font-bold text-slate-700">
                    Kỹ năng yêu cầu ({editRequirements.length})
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {editRequirements.map((req) => (
                      <span
                        key={req.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-800 rounded-lg border border-emerald-200 font-semibold"
                      >
                        {req.name}
                        <button
                          type="button"
                          onClick={() => handleDeleteEditSkill(req.id)}
                          className="text-emerald-600 hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <SmartAutocompleteInput
                      value={editNewSkill}
                      onChange={setEditNewSkill}
                      suggestions={ALL_SKILL_SUGGESTIONS}
                      clearOnSelect
                      onSelectItem={(val) => handleAddEditSkill(val)}
                      onEnterPress={() => handleAddEditSkill()}
                      dropdownClassName="z-50"
                      placeholder="Thêm kỹ năng (VD: Spring Boot, React...)"
                      className="w-full px-3.5 py-2 border border-slate-200 rounded-xl focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddEditSkill()}
                      className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-[#00875a] font-bold rounded-xl border border-emerald-200 cursor-pointer shrink-0"
                    >
                      + Thêm
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setEditJob(null)}
                    className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-semibold cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={editSaving}
                    className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#009951] hover:bg-[#008043] text-white rounded-xl font-bold cursor-pointer disabled:opacity-50 shadow-xs"
                  >
                    {editSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{editSaving ? "Đang lưu..." : "Lưu thay đổi"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function RecruiterJobsSearchParamWrapper() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || "";
  const initialStatus = searchParams.get("status");
  return (
    <RecruiterJobsContent
      key={`${initialQuery}-${initialStatus || "ALL"}`}
      initialQuery={initialQuery}
      initialStatus={initialStatus}
    />
  );
}

export default function RecruiterJobsPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-xs text-slate-500">Đang tải danh sách tin tuyển dụng...</div>}>
      <RecruiterJobsSearchParamWrapper />
    </Suspense>
  );
}
