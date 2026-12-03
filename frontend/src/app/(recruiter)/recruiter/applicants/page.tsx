"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { listMyCompanyJobsApi } from "@/lib/api/job";
import {
  listJobApplicationsApi,
  listCompanyApplicationsApi,
  updateApplicationStatusApi,
  getApplicationScreeningApi,
  getApplicationApi,
  getApplicationHistoryApi,
  downloadApplicationCvFileApi,
  BackendApplicationStatusHistoryResponse,
} from "@/lib/api/application";
import { getJobCandidatesRankingApi } from "@/lib/api/match";
import { adaptBackendJob } from "@/lib/adapters/jobAdapter";
import { adaptBackendApplication, mapFrontendApplicationStatusToBackend } from "@/lib/adapters/applicationAdapter";
import { Application, Job, ApplicationStatus, RecruiterDeepMatchResult } from "@/types";
import { formatDate } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";
import { ExplainableAiRadar } from "@/components/shared/ExplainableAiRadar";

interface CandidateMatchInfo {
  overallScore: number;
  explanation: string;
  relevantExperienceSummary?: string;
  matchedSkills: string[];
  missingSkills: string[];
}
import {
  Layers,
  Sparkles,
  Search,
  Filter,
  CheckCircle2,
  Calendar,
  X,
  Eye,
  FileText,
  AlertCircle,
  Clock,
  Briefcase,
  Bot,
  ShieldAlert,
  RefreshCw,
  HelpCircle,
  Loader2,
  AlertTriangle,
  Download,
  ExternalLink,
  Printer,
  Mail,
  Phone,
  MapPin,
  Award,
  LayoutGrid,
  List,
  Users,
  Lock,
  Crown,
} from "lucide-react";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function ApplicantsRankingContent({
  filterJobId,
  filterStatusParam,
  filterMinScoreParam,
  filterQueryParam,
}: {
  filterJobId: string | null;
  filterStatusParam: ApplicationStatus | null;
  filterMinScoreParam: number;
  filterQueryParam: string;
}) {
  const { language, subscription, syncSubscription, openUpgradeModal } = useAppStore();
  const isEn = language === "en";

  const hasAiAccess = Boolean(
    subscription &&
      (subscription.planTier === "PRO" ||
        subscription.planTier === "ENTERPRISE" ||
        subscription.quotas?.some(
          (q) =>
            (q.featureKey === "AI_SCREENING" || q.featureKey === "AI_RANKING") &&
            (q.periodRemaining === -1 || q.periodRemaining > 0 || q.addonRemaining > 0)
        ))
  );

  const [applications, setApplications] = useState<Application[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedJobFilter, setSelectedJobFilter] = useState<string>(filterJobId || "all");
  const [minScoreFilter, setMinScoreFilter] = useState<number>(
    Number.isFinite(filterMinScoreParam) && filterMinScoreParam > 0 ? filterMinScoreParam : 0
  );
  const [statusFilter, setStatusFilter] = useState<"ALL" | ApplicationStatus>(
    filterStatusParam || "ALL"
  );
  const [searchQuery, setSearchQuery] = useState<string>(filterQueryParam);
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");
  const [toastMsg, setToastMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Inspector Modal
  const [inspectApp, setInspectApp] = useState<Application | null>(null);
  const [inspectTab, setInspectTab] = useState<"cv" | "ai">("cv");
  const [inspectMatch, setInspectMatch] = useState<CandidateMatchInfo | null>(null);
  const [inspectScreening, setInspectScreening] = useState<RecruiterDeepMatchResult | null>(null);
  const [screeningLocked, setScreeningLocked] = useState(false);
  const [inspectHistory, setInspectHistory] = useState<BackendApplicationStatusHistoryResponse[]>([]);
  const [downloadingCv, setDownloadingCv] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [candidateRankings, setCandidateRankings] = useState<Map<string, any>>(new Map());
  const [inspectLoading, setInspectLoading] = useState(false);
  const [refreshingScreening, setRefreshingScreening] = useState(false);

  const fetchData = React.useCallback(async () => {
    setLoading(true);
    try {
      const myJobs = await listMyCompanyJobsApi();
      if (Array.isArray(myJobs)) {
        const adaptedJobs = myJobs.map((b) => adaptBackendJob(b));
        setJobs(adaptedJobs);

        const companyNameMap = new Map(adaptedJobs.map((j) => [j.id, j.companyName]));

        // Priority 1: Fetch all company applications in a single efficient call
        try {
          const companyAppsPage = await listCompanyApplicationsApi({ size: 100, sort: "createdAt,desc" });
          if (companyAppsPage && Array.isArray(companyAppsPage.content)) {
            const adaptedApps = companyAppsPage.content.map((bApp) =>
              adaptBackendApplication(bApp, {
                companyName: companyNameMap.get(bApp.jobId) || "Công ty",
              })
            );
            setApplications(adaptedApps);
            setLoading(false);
            return;
          }
        } catch {
          // Priority 2: Fallback to querying per-job applications if single-endpoint fails
          const allAppsPromises = myJobs.map(async (j) => {
            try {
              const appsPage = await listJobApplicationsApi(j.id, { size: 50 });
              return appsPage.content.map((bApp) =>
                adaptBackendApplication(bApp, {
                  companyName: j.companyName,
                })
              );
            } catch {
              return [];
            }
          });

          const appsNested = await Promise.all(allAppsPromises);
          const flatApps = appsNested.flat();
          setApplications(flatApps);
          setLoading(false);
          return;
        }
      }
    } catch {
      // Backend unavailable
    }

    setApplications([]);
    setJobs([]);
    setLoading(false);
  }, [language]);

  useEffect(() => {
    syncSubscription().catch(() => {});
    fetchData();
  }, [fetchData, syncSubscription]);

  const showToast = (type: "success" | "error", text: string) => {
    setToastMsg({ type, text });
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleStatusChange = async (appId: string, newStatus: ApplicationStatus) => {
    if (UUID_REGEX.test(appId)) {
      try {
        await updateApplicationStatusApi(appId, {
          status: mapFrontendApplicationStatusToBackend(newStatus),
        });
        setApplications((prev) =>
          prev.map((a) => (a.id === appId ? { ...a, status: newStatus } : a))
        );
        setInspectApp((prev) => (prev && prev.id === appId ? { ...prev, status: newStatus } : prev));
        showToast("success", `Đã chuyển trạng thái hồ sơ sang "${newStatus}"`);

        // Realtime notification dispatched to Candidate
        const targetApp = applications.find((a) => a.id === appId) || inspectApp;
        const addNotification = useAppStore.getState().addNotification;
        addNotification({
          id: `notif-status-${Date.now()}`,
          recipientRole: "candidate",
          type: "status_updated",
          title:
            newStatus === "Interview"
              ? "🎉 Bạn nhận được lời mời phỏng vấn!"
              : newStatus === "Offered"
              ? "🌟 Chúc mừng! Bạn đã nhận được lời mời nhận việc (Offer)!"
              : newStatus === "Screening"
              ? "📋 Hồ sơ ứng tuyển của bạn đang được sàng lọc"
              : newStatus === "Rejected"
              ? "Thông báo về kết quả hồ sơ ứng tuyển"
              : "Cập nhật trạng thái đơn ứng tuyển",
          desc: `Nhà tuyển dụng đã cập nhật trạng thái đơn ứng tuyển vị trí "${targetApp?.jobTitle || "công việc"}" thành "${newStatus}". Bấm để xem chi tiết.`,
          time: "Vừa xong",
          timestamp: Date.now(),
          unread: true,
          link: "/applications",
          jobId: targetApp?.jobId,
          jobTitle: targetApp?.jobTitle,
        });
        return;
      } catch (err: any) {
        console.warn("Backend status update error:", err);
      }
    }
  };

  const handleInspect = async (app: Application, tab: "cv" | "ai" = "cv") => {
    setInspectApp(app);
    setInspectTab(tab);
    setInspectLoading(true);
    setInspectScreening(null);
    setInspectMatch(null);
    setInspectHistory([]);
    setDownloadError(null);
    setScreeningLocked(!hasAiAccess);

    try {
      const shouldFetchAi = tab === "ai" && hasAiAccess && UUID_REGEX.test(app.id);
      const [screening, freshApp, historyRes] = await Promise.all([
        shouldFetchAi
          ? getApplicationScreeningApi(app.id, false, language).catch((err: any) => ({
              error: err?.message || "Service unavailable",
              status: err?.status,
            }))
          : null,
        UUID_REGEX.test(app.id)
          ? getApplicationApi(app.id).catch(() => null)
          : null,
        UUID_REGEX.test(app.id)
          ? getApplicationHistoryApi(app.id).catch(() => [])
          : [],
      ]);

      if (Array.isArray(historyRes)) {
        setInspectHistory(historyRes);
      }

      if (freshApp) {
        const normSub = (v?: number) =>
          v !== undefined && v !== null ? (Number(v) <= 1 ? Math.round(Number(v) * 100) : Math.round(Number(v))) : undefined;
        setInspectApp((prev) => prev ? {
          ...prev,
          cvMetadata: freshApp.cvMetadata || prev.cvMetadata,
          candidateSkills: (freshApp.candidateSkills && freshApp.candidateSkills.length > 0) ? freshApp.candidateSkills : prev.candidateSkills,
          candidateSummary: freshApp.candidateSummary || prev.candidateSummary,
          candidateLocation: freshApp.candidateLocation || prev.candidateLocation,
          candidateHeadline: freshApp.candidateHeadline || prev.candidateHeadline,
          notes: freshApp.coverNote || prev.notes,
          skillScore: hasAiAccess ? (normSub(freshApp.skillScore) ?? prev.skillScore) : undefined,
          experienceScore: hasAiAccess ? (normSub(freshApp.experienceScore) ?? prev.experienceScore) : undefined,
          educationScore: hasAiAccess ? (normSub(freshApp.educationScore) ?? prev.educationScore) : undefined,
        } : prev);
      }

      if (screening && "error" in (screening as any)) {
        const errStatus = (screening as any).status;
        if (errStatus === 402 || errStatus === 403) {
          setScreeningLocked(true);
        }
      } else if (screening) {
        setInspectScreening(screening as RecruiterDeepMatchResult);
        setScreeningLocked(false);
      }

      if (!hasAiAccess) {
        setInspectLoading(false);
        return;
      }

      const appMatchScore =
        app.matchScore > 0
          ? app.matchScore
          : freshApp?.matchScore !== undefined && freshApp?.matchScore !== null
          ? Math.round(Number(freshApp.matchScore) <= 1 ? Number(freshApp.matchScore) * 100 : Number(freshApp.matchScore))
          : 0;
      const appMatched = (app.matchedSkills && app.matchedSkills.length > 0)
        ? app.matchedSkills
        : (freshApp?.matchedSkills && freshApp.matchedSkills.length > 0 ? freshApp.matchedSkills : []);
      const appMissing = (app.missingSkills && app.missingSkills.length > 0)
        ? app.missingSkills
        : (freshApp?.missingSkills && freshApp.missingSkills.length > 0 ? freshApp.missingSkills : []);
      const appExpl = app.matchExplanation || freshApp?.matchExplanation;

      if (appMatched.length > 0 || appMissing.length > 0 || appExpl) {
        setInspectMatch({
          overallScore: appMatchScore,
          explanation: appExpl || "Điểm đánh giá và kỹ năng được so khớp trực tiếp từ bản CV ứng tuyển với Job Description.",
          relevantExperienceSummary: "Kinh nghiệm thực tế đáp ứng các yêu cầu cốt lõi của vị trí tuyển dụng.",
          matchedSkills: appMatched,
          missingSkills: appMissing,
        });
      } else if (tab === "ai") {
        let rInfo = candidateRankings.get(`${app.jobId}_${app.candidateId}`);
        if (!rInfo && UUID_REGEX.test(app.jobId)) {
          try {
            const rPage = await getJobCandidatesRankingApi(app.jobId, { size: 50 });
            if (rPage && rPage.content) {
              rInfo = rPage.content.find((r: any) => r.candidateId === app.candidateId);
              if (rInfo) {
                setCandidateRankings((prev) => {
                  const next = new Map(prev);
                  next.set(`${app.jobId}_${app.candidateId}`, rInfo);
                  return next;
                });
              }
            }
          } catch (rankErr: any) {
            if (rankErr?.status === 402 || rankErr?.status === 403) {
              setScreeningLocked(true);
            }
          }
        }

        if (rInfo) {
          setInspectMatch({
            overallScore: Math.round(Number(rInfo.overallScore) <= 1 ? Number(rInfo.overallScore) * 100 : Number(rInfo.overallScore)),
            explanation: rInfo.explanation || "Hệ thống đã phân tích hồ sơ và so khớp kỹ năng với Job Description.",
            relevantExperienceSummary: "Kinh nghiệm thực tế đáp ứng các yêu cầu cốt lõi của vị trí tuyển dụng.",
            matchedSkills: rInfo.matchedSkills || rInfo.matched_skills || [],
            missingSkills: rInfo.missingSkills || rInfo.missing_skills || [],
          });
        } else {
          setInspectMatch({
            overallScore: app.matchScore,
            explanation: "Hệ thống đã phân tích hồ sơ và so khớp kỹ năng từ bản CV ứng tuyển với Job Description.",
            relevantExperienceSummary: "Ứng viên có kỹ năng nền tảng vững vàng, đáp ứng các tiêu chuẩn cốt lõi.",
            matchedSkills: [],
            missingSkills: [],
          });
        }
      }
    } catch (e) {
      console.warn("Inspect error:", e);
    } finally {
      setInspectLoading(false);
    }
  };

  const handleRefreshScreening = async () => {
    if (!inspectApp || !UUID_REGEX.test(inspectApp.id) || !hasAiAccess) return;
    setRefreshingScreening(true);
    try {
      const refreshed = await getApplicationScreeningApi(inspectApp.id, true, language);
      if (refreshed) {
        setInspectScreening(refreshed);
        setScreeningLocked(false);
      }
    } catch (e: any) {
      if (e?.status === 402 || e?.status === 403) {
        setScreeningLocked(true);
      }
      console.warn("Error refreshing screening:", e);
    } finally {
      setRefreshingScreening(false);
    }
  };

  useEffect(() => {
    if (!inspectApp || inspectTab !== "ai") return;
    if (!hasAiAccess) {
      setScreeningLocked(true);
      setInspectScreening(null);
      return;
    }
    if (UUID_REGEX.test(inspectApp.id) && !inspectScreening && !screeningLocked) {
      getApplicationScreeningApi(inspectApp.id, false, language)
        .then((res) => {
          if (res && !("error" in (res as any))) {
            setInspectScreening(res as RecruiterDeepMatchResult);
            setScreeningLocked(false);
          }
        })
        .catch((err: any) => {
          if (err?.status === 402 || err?.status === 403) {
            setScreeningLocked(true);
          }
        });
    }
  }, [language, inspectApp?.id, inspectTab, hasAiAccess]);

  const handleDownloadCv = async () => {
    if (!inspectApp || downloadingCv) return;
    setDownloadingCv(true);
    setDownloadError(null);
    try {
      const { blob, filename } = await downloadApplicationCvFileApi(
        inspectApp.id,
        inspectApp.cvTitle || "candidate-cv.pdf"
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setDownloadError(
        err?.message || "Không thể tải xuống file PDF gốc của ứng viên. File có thể không còn tồn tại trên máy chủ."
      );
    } finally {
      setDownloadingCv(false);
    }
  };

  // Summary telemetry counts
  const highMatchTotal = applications.filter((a) => a.matchScore >= 85).length;
  const interviewingTotal = applications.filter((a) => a.status === "Interview").length;
  const offeredTotal = applications.filter((a) => a.status === "Offered").length;
  const statusCounts = {
    ALL: applications.length,
    Applied: applications.filter((a) => a.status === "Applied").length,
    Screening: applications.filter((a) => a.status === "Screening").length,
    Interview: interviewingTotal,
    Offered: offeredTotal,
    Rejected: applications.filter((a) => a.status === "Rejected").length,
  };

  // Filter & sort
  let filtered = [...applications];
  if (selectedJobFilter !== "all") {
    filtered = filtered.filter((a) => a.jobId === selectedJobFilter);
  }
  if (statusFilter !== "ALL") {
    filtered = filtered.filter((a) => a.status === statusFilter);
  }
  if (hasAiAccess && minScoreFilter > 0) {
    filtered = filtered.filter((a) => a.matchScore >= minScoreFilter);
  }
  if (searchQuery.trim()) {
    const q = searchQuery.trim().toLowerCase();
    filtered = filtered.filter((a) =>
      a.candidateName.toLowerCase().includes(q) ||
      a.candidateEmail.toLowerCase().includes(q) ||
      a.jobTitle.toLowerCase().includes(q) ||
      (a.candidateSkills || []).some((s) => s.toLowerCase().includes(q)) ||
      (hasAiAccess && (a.matchedSkills || []).some((s) => s.toLowerCase().includes(q)))
    );
  }
  // Sort descending by Match Score when AI access is unlocked; otherwise sort newest first
  if (hasAiAccess) {
    filtered.sort((a, b) => b.matchScore - a.matchScore);
  }

  return (
    <div className="bg-slate-50/70 min-h-screen flex-1">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-6">
        {/* Deep Emerald Aurora Talent Screening Header */}
        <div className="relative rounded-3xl bg-gradient-to-br from-[#041f18] via-[#06382b] to-[#0f172a] p-6 sm:p-8 text-white shadow-xl border border-emerald-800/40 overflow-hidden">
          <div className="absolute -right-12 -top-12 w-72 h-72 rounded-full bg-emerald-400/15 blur-3xl pointer-events-none" />
          <div className="absolute left-1/3 -bottom-16 w-60 h-60 rounded-full bg-teal-400/10 blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-emerald-400/15 border border-emerald-400/30 rounded-full text-emerald-200 text-xs font-bold">
                <Layers className="w-3.5 h-3.5 text-emerald-300" />
                <span>AI Talent Screening &amp; Bar-Raiser</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                Sàng lọc &amp; Xếp hạng Ứng viên Thông minh
              </h1>
              <p className="text-xs sm:text-sm text-emerald-100/80 leading-relaxed">
                Hệ thống tự động chấm điểm CV theo từng vị trí, phân tích khoảng trống kỹ năng (Skill Gap) và gợi ý bộ câu hỏi Bar-Raiser chuyên sâu.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
              <div className="rounded-2xl bg-white/10 border border-white/15 px-3.5 py-2.5 backdrop-blur-md">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/80">Tổng hồ sơ</div>
                <div className="text-xl font-black font-mono text-white mt-0.5">{applications.length}</div>
              </div>
              <div className="rounded-2xl bg-white/10 border border-white/15 px-3.5 py-2.5 backdrop-blur-md">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-200/90">Match ≥ 85%</div>
                <div className="text-xl font-black font-mono text-amber-300 mt-0.5">{highMatchTotal}</div>
              </div>
              <div className="rounded-2xl bg-white/10 border border-white/15 px-3.5 py-2.5 backdrop-blur-md">
                <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-200/90">Phỏng vấn</div>
                <div className="text-xl font-black font-mono text-indigo-200 mt-0.5">{interviewingTotal}</div>
              </div>
              <div className="rounded-2xl bg-white/10 border border-white/15 px-3.5 py-2.5 backdrop-blur-md">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/90">Đã Offer</div>
                <div className="text-xl font-black font-mono text-emerald-300 mt-0.5">{offeredTotal}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Enhanced Search, Job Filter, AI Score & Pipeline Status Filter Bar */}
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-end gap-3 flex-1">
              {/* Search Keyword */}
              <div className="min-w-[230px] flex-1">
                <label className="text-[11px] font-bold uppercase text-slate-500 block mb-1">
                  Tìm kiếm ứng viên / kỹ năng:
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tên, email, hoặc kỹ năng (React, Java...)"
                    className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 focus:bg-white rounded-xl border border-slate-200 focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 outline-none font-medium transition"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Job Dropdown */}
              <div>
                <label className="text-[11px] font-bold uppercase text-slate-500 block mb-1">
                  Vị trí tuyển dụng:
                </label>
                <select
                  value={selectedJobFilter}
                  onChange={(e) => setSelectedJobFilter(e.target.value)}
                  className="w-full sm:min-w-[260px] lg:min-w-[300px] sm:w-auto max-w-[360px] text-xs px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 focus:border-[#009951] outline-none font-semibold text-slate-800 cursor-pointer"
                >
                  <option value="all">Tất cả vị trí ({applications.length} hồ sơ)</option>
                  {jobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.title}
                    </option>
                  ))}
                </select>
              </div>

              {/* AI Threshold Filter */}
              <div>
                <label className="text-[11px] font-bold uppercase text-slate-500 block mb-1">
                  Ngưỡng điểm AI:
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMinScoreFilter(0)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      minScoreFilter === 0
                        ? "bg-[#009951] text-white border-[#009951] shadow-2xs"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-emerald-50/70 hover:text-[#00875a]"
                    }`}
                  >
                    Tất cả
                  </button>
                  <button
                    type="button"
                    onClick={() => setMinScoreFilter(80)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      minScoreFilter === 80
                        ? "bg-[#009951] text-white border-[#009951] shadow-2xs"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-emerald-50"
                    }`}
                  >
                    &ge; 80%
                  </button>
                  <button
                    type="button"
                    onClick={() => setMinScoreFilter(90)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      minScoreFilter === 90
                        ? "bg-[#009951] text-white border-[#009951] shadow-2xs"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-emerald-50"
                    }`}
                  >
                    &ge; 90%
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 self-start lg:self-end shrink-0">
              <div className="hidden md:inline-flex items-center p-0.5 bg-slate-100 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  className={`p-1.5 rounded-lg transition cursor-pointer ${
                    viewMode === "table"
                      ? "bg-white text-slate-950 shadow-xs"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                  title="Xem dạng bảng xếp hạng"
                >
                  <List className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("cards")}
                  className={`p-1.5 rounded-lg transition cursor-pointer ${
                    viewMode === "cards"
                      ? "bg-white text-slate-950 shadow-xs"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                  title="Xem dạng thẻ chi tiết"
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={fetchData}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-emerald-50 hover:text-[#00875a] text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-50"
                title="Làm mới danh sách ứng viên từ hệ thống"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                <span>Làm mới</span>
              </button>
            </div>
          </div>

          {/* Pipeline Status Filter Chips */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
              {(
                [
                  { id: "ALL", label: "Tất cả trạng thái" },
                  { id: "Applied", label: "Đã nộp" },
                  { id: "Screening", label: "Đang sàng lọc" },
                  { id: "Interview", label: "Mời phỏng vấn" },
                  { id: "Offered", label: "Đã Offer" },
                  { id: "Rejected", label: "Chưa phù hợp" },
                ] as const
              ).map((tab) => {
                const active = statusFilter === tab.id;
                const count = statusCounts[tab.id];
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      active
                        ? "bg-[#009951] text-white shadow-2xs"
                        : "bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-[#00875a]"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-md text-[10px] ${
                        active ? "bg-white/20 text-white" : "bg-white text-slate-700"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="text-xs text-slate-500 font-medium">
              Hiển thị <strong className="text-slate-900">{filtered.length}</strong> ứng viên đã xếp hạng
            </div>
          </div>
        </div>

        {/* Ranked Applicants Container: Table or Cards on Desktop */}
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
          {viewMode === "table" && (
          <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3.5 pl-4 pr-2.5 whitespace-nowrap">Thứ hạng & Ứng viên</th>
                <th className="py-3.5 px-2.5 whitespace-nowrap">Vị trí ứng tuyển</th>
                <th className="py-3.5 px-2.5 whitespace-nowrap">Điểm AI Match</th>
                <th className="py-3.5 px-2.5 whitespace-nowrap">Ngày nộp & CV</th>
                <th className="py-3.5 px-2.5 whitespace-nowrap">Trạng thái hồ sơ</th>
                <th className="py-3.5 pl-2.5 pr-4 text-right whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-slate-400">
                    <div className="max-w-xs mx-auto space-y-2">
                      <Briefcase className="w-8 h-8 text-slate-300 mx-auto" />
                      <p className="font-semibold text-slate-700 text-xs">Chưa có ứng viên nào ứng tuyển</p>
                      <p className="text-[11px] text-slate-400">
                        Khi ứng viên nộp hồ sơ, kết quả so khớp AI sẽ tự động xuất hiện tại đây
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((app, index) => (
                <tr key={app.id} className="hover:bg-slate-50/80 transition">
                  {/* Rank & Candidate */}
                  <td className="py-3.5 pl-4 pr-2.5">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center font-black text-xs shrink-0 ${
                          index === 0
                            ? "bg-amber-400 text-amber-950 shadow-xs"
                            : index === 1
                            ? "bg-slate-300 text-slate-800"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        #{index + 1}
                      </span>
                      <img
                        src={app.candidateAvatar}
                        alt={app.candidateName}
                        className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 text-sm truncate max-w-[155px]">{app.candidateName}</p>
                        <p className="text-slate-400 text-[11px] truncate max-w-[155px]">{app.candidateEmail}</p>
                      </div>
                    </div>
                  </td>

                  {/* Target Job & Top Skills */}
                  <td className="py-3.5 px-2.5 max-w-[205px]">
                    <div className="font-semibold text-slate-800 line-clamp-2">{app.jobTitle}</div>
                    {((app.matchedSkills && app.matchedSkills.length > 0) || (app.candidateSkills && app.candidateSkills.length > 0)) && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {(app.matchedSkills?.length ? app.matchedSkills : app.candidateSkills || [])
                          .slice(0, 3)
                          .map((sk) => (
                            <span
                              key={sk}
                              className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200/70 text-[10px] font-semibold"
                            >
                              {sk}
                            </span>
                          ))}
                      </div>
                    )}
                  </td>

                  {/* AI Match Score Badge & Bar */}
                  <td className="py-3.5 px-2.5">
                    {hasAiAccess ? (
                      <div className="space-y-1.5 w-20">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-black text-xs ${
                            app.matchScore >= 85
                              ? "bg-emerald-100 text-emerald-900 border border-emerald-200"
                              : "bg-emerald-50 text-emerald-800 border border-emerald-100"
                          }`}
                        >
                          <Sparkles className="w-3 h-3 text-amber-500" />
                          {app.matchScore}%
                        </span>
                        <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              app.matchScore >= 85 ? "bg-[#009951]" : app.matchScore >= 65 ? "bg-blue-500" : "bg-amber-400"
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, app.matchScore))}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openUpgradeModal("AI_SCREENING", isEn ? "Upgrade to Recruiter Business Pro to unlock AI Match Scores & Bar-Raiser Screening." : "Nâng cấp gói Recruiter Business Pro để mở khóa điểm so khớp AI & Sàng lọc Bar-Raiser.")}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold transition cursor-pointer"
                        title={isEn ? "Requires Recruiter Business Pro" : "Tính năng thuộc gói Recruiter Business Pro"}
                      >
                        <Lock className="w-3 h-3 text-amber-600" />
                        <span>Pro AI</span>
                      </button>
                    )}
                  </td>

                  {/* Applied date & CV */}
                  <td className="py-3.5 px-2.5">
                    <p className="text-slate-700 font-medium whitespace-nowrap">{formatDate(app.appliedAt)}</p>
                    <p
                      className="text-slate-400 text-[11px] flex items-center gap-1 mt-0.5 max-w-[140px]"
                      title={app.cvTitle}
                    >
                      <FileText className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span className="truncate">{app.cvTitle}</span>
                    </p>
                  </td>

                  {/* Status Dropdown & Quick ATS Action Buttons */}
                  <td className="py-3.5 px-2.5 min-w-[148px]">
                    <div className="space-y-1.5">
                      <select
                        value={app.status}
                        onChange={(e) => handleStatusChange(app.id, e.target.value as ApplicationStatus)}
                        className={`text-xs font-semibold py-1.5 px-2 rounded-xl border outline-hidden cursor-pointer w-full min-w-[140px] ${
                          app.status === "Interview"
                            ? "bg-teal-50 text-teal-800 border-teal-200"
                            : app.status === "Offered"
                            ? "bg-emerald-100 text-emerald-900 border-emerald-300 font-bold"
                            : app.status === "Screening"
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : app.status === "Rejected"
                            ? "bg-slate-100 text-slate-600 border-slate-200"
                            : "bg-emerald-50 text-emerald-800 border-emerald-200"
                        }`}
                      >
                        <option value="Applied">Đã nộp</option>
                        <option value="Screening">Đang sàng lọc</option>
                        <option value="Interview">Mời phỏng vấn</option>
                        <option value="Offered">Nhận Offer</option>
                        <option value="Rejected">Chưa phù hợp</option>
                      </select>

                      <div className="flex items-center gap-1 flex-nowrap">
                        {app.status === "Applied" && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(app.id, "Screening")}
                            className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition cursor-pointer whitespace-nowrap"
                            title="Sàng lọc hồ sơ ứng viên"
                          >
                            Duyệt HS
                          </button>
                        )}
                        {app.status !== "Interview" && app.status !== "Offered" && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(app.id, "Interview")}
                            className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 transition cursor-pointer whitespace-nowrap"
                            title="Mời ứng viên phỏng vấn"
                          >
                            Mời PV
                          </button>
                        )}
                        {app.status === "Interview" && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(app.id, "Offered")}
                            className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition cursor-pointer whitespace-nowrap"
                            title="Trao thư mời nhận việc"
                          >
                            Trao Offer
                          </button>
                        )}
                        {app.status !== "Rejected" && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(app.id, "Rejected")}
                            className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-50 hover:bg-rose-50 text-slate-500 hover:text-rose-700 border border-slate-200 hover:border-rose-200 transition cursor-pointer whitespace-nowrap"
                            title="Đánh dấu chưa phù hợp"
                          >
                            Từ chối
                          </button>
                        )}
                      </div>
                    </div>
                  </td>

                  {/* Actions */}
                  <td className="py-3.5 pl-2.5 pr-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5 justify-end flex-nowrap">
                      <button
                        onClick={() => handleInspect(app, "cv")}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl font-bold text-xs transition cursor-pointer whitespace-nowrap shrink-0"
                        title="Xem bản CV và thông tin hồ sơ ứng viên"
                      >
                        <FileText className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span>Xem CV</span>
                      </button>
                      <button
                        onClick={() => handleInspect(app, "ai")}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-semibold text-xs transition cursor-pointer whitespace-nowrap shrink-0"
                        title="Xem giải trình so khớp AI"
                      >
                        <Bot className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                        <span>Giải trình AI</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
          </table>
        </div>
        )}

        {/* Desktop Cards View (when viewMode === "cards") */}
        {viewMode === "cards" && (
          <div className="hidden md:grid grid-cols-1 lg:grid-cols-2 gap-4 p-5">
            {filtered.length === 0 ? (
              <div className="col-span-full py-14 text-center text-slate-400 space-y-2">
                <Users className="w-9 h-9 text-slate-300 mx-auto" />
                <p className="font-semibold text-slate-700 text-xs">Chưa có ứng viên nào phù hợp bộ lọc</p>
              </div>
            ) : (
              filtered.map((app, index) => (
                <div
                  key={app.id}
                  className="rounded-2xl border border-slate-200/90 hover:border-emerald-300 bg-slate-50/40 hover:bg-white p-5 space-y-4 transition shadow-2xs hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center font-black text-xs shrink-0 ${
                          index === 0
                            ? "bg-amber-400 text-amber-950 shadow-xs"
                            : index === 1
                            ? "bg-slate-300 text-slate-800"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        #{index + 1}
                      </span>
                      <img
                        src={app.candidateAvatar}
                        alt={app.candidateName}
                        className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 text-sm truncate">{app.candidateName}</p>
                        <p className="text-[11px] text-slate-500 truncate">{app.candidateEmail}</p>
                      </div>
                    </div>

                    {hasAiAccess ? (
                      <span
                        className={`inline-flex items-center gap-1 px-3 py-1 rounded-full font-black text-xs shrink-0 ${
                          app.matchScore >= 85
                            ? "bg-emerald-100 text-emerald-900 border border-emerald-200"
                            : "bg-emerald-50 text-emerald-800 border border-emerald-100"
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                        {app.matchScore}%
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openUpgradeModal("AI_SCREENING", isEn ? "Upgrade to Recruiter Business Pro to unlock AI Match Scores." : "Nâng cấp gói Recruiter Business Pro để mở khóa điểm so khớp AI.")}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-[11px] shrink-0 cursor-pointer"
                      >
                        <Lock className="w-3 h-3 text-amber-600" />
                        <span>Pro AI</span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <div className="font-semibold text-slate-800">{app.jobTitle}</div>
                    <div className="flex items-center gap-3 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <FileText className="w-3 h-3 text-[#00875a]" />
                        {app.cvTitle}
                      </span>
                      <span>•</span>
                      <span>{formatDate(app.appliedAt)}</span>
                    </div>
                  </div>

                  {((app.matchedSkills && app.matchedSkills.length > 0) || (app.candidateSkills && app.candidateSkills.length > 0)) && (
                    <div className="flex flex-wrap gap-1.5">
                      {(app.matchedSkills?.length ? app.matchedSkills : app.candidateSkills || [])
                        .slice(0, 5)
                        .map((sk) => (
                          <span
                            key={sk}
                            className="px-2 py-0.5 rounded-md bg-white text-emerald-800 border border-emerald-200 text-[10px] font-semibold"
                          >
                            {sk}
                          </span>
                        ))}
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-200/70 flex items-center justify-between gap-2">
                    <select
                      value={app.status}
                      onChange={(e) => handleStatusChange(app.id, e.target.value as ApplicationStatus)}
                      className="text-xs font-semibold py-1.5 px-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 cursor-pointer outline-none focus:border-[#009951]"
                    >
                      <option value="Applied">Đã nộp</option>
                      <option value="Screening">Đang sàng lọc</option>
                      <option value="Interview">Mời phỏng vấn</option>
                      <option value="Offered">Nhận Offer</option>
                      <option value="Rejected">Chưa phù hợp</option>
                    </select>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleInspect(app, "cv")}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-[#00875a] border border-emerald-200 rounded-xl font-bold text-xs transition cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Xem CV</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleInspect(app, "ai")}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#009951] hover:bg-[#008043] text-white rounded-xl font-bold text-xs transition cursor-pointer"
                      >
                        <Bot className="w-3.5 h-3.5" />
                        <span>Giải trình AI</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Mobile Dedicated Applicant Cards View (< md screens) */}
        <div className="block md:hidden divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-slate-400 space-y-2">
              <Briefcase className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="font-semibold text-slate-700 text-xs">Chưa có ứng viên nào ứng tuyển</p>
              <p className="text-[11px] text-slate-400">
                Khi ứng viên nộp hồ sơ, kết quả so khớp AI sẽ tự động xuất hiện tại đây
              </p>
            </div>
          ) : (
            filtered.map((app, index) => (
            <div key={app.id} className="p-4 space-y-3">
              {/* Header: Rank + Avatar + Name + Match Score */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center font-black text-xs shrink-0 ${
                      index === 0
                        ? "bg-amber-400 text-amber-950 shadow-xs"
                        : index === 1
                        ? "bg-slate-300 text-slate-800"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    #{index + 1}
                  </span>
                  <img
                    src={app.candidateAvatar}
                    alt={app.candidateName}
                    className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 text-xs truncate">{app.candidateName}</p>
                    <p className="text-slate-400 text-[10px] truncate">{app.candidateEmail}</p>
                  </div>
                </div>

                {hasAiAccess ? (
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-black text-xs shrink-0 ${
                      app.matchScore >= 85
                        ? "bg-emerald-100 text-emerald-900 border border-emerald-300"
                        : "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    }`}
                  >
                    <Sparkles className="w-3 h-3 text-amber-500" />
                    {app.matchScore}%
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => openUpgradeModal("AI_SCREENING", isEn ? "Upgrade to Recruiter Business Pro to unlock AI Match Scores." : "Nâng cấp gói Recruiter Business Pro để mở khóa điểm so khớp AI.")}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-bold text-[11px] shrink-0 cursor-pointer"
                  >
                    <Lock className="w-3 h-3 text-amber-600" />
                    <span>Pro</span>
                  </button>
                )}
              </div>

              {/* Target Job & CV Info */}
              <div className="bg-slate-50/70 p-2.5 rounded-xl border border-slate-100 text-xs space-y-1">
                <p className="font-bold text-slate-800">{app.jobTitle}</p>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="flex items-center gap-1">
                    <FileText className="w-3 h-3 text-emerald-600" />
                    {app.cvTitle}
                  </span>
                  <span>{formatDate(app.appliedAt)}</span>
                </div>
              </div>

              {/* Actions & Status on Mobile */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <select
                  value={app.status}
                  onChange={(e) => handleStatusChange(app.id, e.target.value as ApplicationStatus)}
                  className="text-xs font-semibold py-1.5 px-2.5 rounded-xl border outline-hidden bg-white text-slate-700 flex-1 cursor-pointer"
                >
                  <option value="Applied">Đã nộp</option>
                  <option value="Screening">Đang sàng lọc</option>
                  <option value="Interview">Mời phỏng vấn</option>
                  <option value="Offered">Nhận Offer</option>
                  <option value="Rejected">Chưa phù hợp</option>
                </select>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleInspect(app, "cv")}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl font-bold text-xs hover:bg-emerald-100 transition shrink-0 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Hồ sơ</span>
                  </button>
                  <button
                    onClick={() => handleInspect(app, "ai")}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 text-slate-800 border border-slate-200 rounded-xl font-semibold text-xs hover:bg-slate-200 transition shrink-0 cursor-pointer"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    <span>AI</span>
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
      </div>

      {/* Inspector Modal: Candidate CV, AI Screening & Raw API Response */}
      {inspectApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-4xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 relative max-h-[92vh] overflow-y-auto space-y-6">
            <button
              onClick={() => setInspectApp(null)}
              className="absolute top-5 right-5 p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition cursor-pointer z-10"
              title="Đóng modal"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Header: Candidate Overview & Quick Badges */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 pr-10">
              <div className="flex items-start sm:items-center gap-4">
                <img
                  src={inspectApp.candidateAvatar}
                  alt={inspectApp.candidateName}
                  className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shadow-xs shrink-0"
                />
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-xl font-bold text-slate-900">{inspectApp.candidateName}</h3>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-emerald-100 text-emerald-800 font-black rounded-full text-xs border border-emerald-200">
                      <Sparkles className="w-3 h-3 text-amber-500" />
                      {inspectApp.matchScore}% Match
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-700 mt-0.5">
                    {inspectApp.candidateHeadline || (isEn ? "Candidate" : "Ứng viên")}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 mt-1">
                    {inspectApp.candidateEmail && (
                      <span className="flex items-center gap-1">
                        <Mail className="w-3 h-3 text-slate-400" />
                        {inspectApp.candidateEmail}
                      </span>
                    )}
                    {inspectApp.cvMetadata?.phone && (
                      <span className="flex items-center gap-1">
                        <Phone className="w-3 h-3 text-slate-400" />
                        {inspectApp.cvMetadata.phone}
                      </span>
                    )}
                    {inspectApp.candidateLocation && (
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        {inspectApp.candidateLocation}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Status and Job Pill */}
              <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2">
                <span className="text-xs font-medium text-emerald-800 bg-emerald-50 px-3 py-1 rounded-xl border border-emerald-200 max-w-[200px] truncate">
                  Ứng tuyển: <strong>{inspectApp.jobTitle}</strong>
                </span>
                <span className="text-[11px] text-slate-400 font-mono">
                  Ngày nộp: {formatDate(inspectApp.appliedAt)}
                </span>
              </div>
            </div>

            {/* Main Tabs Navigation */}
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
              <button
                type="button"
                onClick={() => setInspectTab("cv")}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
                  inspectTab === "cv"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                <FileText className="w-4 h-4" />
                <span>Hồ sơ & Bản CV người nộp</span>
              </button>

              <button
                type="button"
                onClick={() => setInspectTab("ai")}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
                  inspectTab === "ai"
                    ? "bg-[#009951] text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-[#00875a]"
                }`}
              >
                {hasAiAccess && !screeningLocked ? (
                  <Bot className="w-4 h-4 text-amber-400" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-amber-500" />
                )}
                <span>Đánh giá & Khuyến nghị Bar-Raiser AI</span>
                {(!hasAiAccess || screeningLocked) && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-700 border border-amber-400/40 text-[9px] font-extrabold uppercase">
                    PRO
                  </span>
                )}
              </button>
            </div>

            {/* Modal Body */}
            {inspectLoading ? (
              <div className="py-20 text-center text-xs text-slate-500 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-7 h-7 animate-spin text-emerald-600" />
                <span className="font-medium text-slate-700">Đang tải toàn bộ hồ sơ CV và dữ liệu phản hồi từ AI...</span>
              </div>
            ) : (
              <div className="space-y-6">
                {/* ============================================================== */}
                {/* TAB 1: HỒ SƠ & BẢN CV NGƯỜI NỘP                                */}
                {/* ============================================================== */}
                {inspectTab === "cv" && (
                  <div className="space-y-6 text-xs animate-in fade-in">
                    {/* CV File Attachment Action Card */}
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                      <div className="flex items-center gap-3.5">
                        <div className="w-12 h-12 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0 border border-red-200">
                          <FileText className="w-6 h-6" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 text-sm">{inspectApp.cvTitle}</span>
                            <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-bold rounded text-[10px]">
                              Đã xác thực AI
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Định dạng: PDF • Thời gian nộp: {formatDate(inspectApp.appliedAt)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-start sm:self-auto">
                        <button
                          type="button"
                          onClick={handleDownloadCv}
                          disabled={downloadingCv}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl font-bold transition shadow-2xs cursor-pointer"
                        >
                          {downloadingCv ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                          <span>{downloadingCv ? "Đang tải PDF..." : "Tải xuống CV (PDF)"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl font-semibold transition cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>In hồ sơ</span>
                        </button>
                      </div>
                    </div>

                    {downloadError && (
                      <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          {downloadError}
                        </span>
                        <button
                          type="button"
                          onClick={() => setDownloadError(null)}
                          className="text-rose-500 hover:text-rose-700 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {/* Interactive CV Document Viewer */}
                    {(() => {
                      const cvMeta = inspectApp.cvMetadata || {};
                      const cvPhone = cvMeta.phone || "";
                      const cvEmail = cvMeta.email || inspectApp.candidateEmail;
                      const cvLocation = cvMeta.location || inspectApp.candidateLocation || "";
                      const cvSummary = cvMeta.summary || inspectApp.candidateSummary;
                      const cvSkills: string[] = (cvMeta.skills && cvMeta.skills.length > 0)
                        ? cvMeta.skills
                        : (inspectApp.candidateSkills && inspectApp.candidateSkills.length > 0 ? inspectApp.candidateSkills : []);
                      const cvExperiences: any[] = Array.isArray(cvMeta.experiences) ? cvMeta.experiences : (Array.isArray(cvMeta.experience) ? cvMeta.experience : []);
                      const cvEducations: any[] = Array.isArray(cvMeta.educations) ? cvMeta.educations : (Array.isArray(cvMeta.education) ? cvMeta.education : []);
                      const cvProjects: any[] = Array.isArray(cvMeta.projects) ? cvMeta.projects : (Array.isArray(cvMeta.project) ? cvMeta.project : []);
                      const cvCerts: any[] = Array.isArray(cvMeta.certifications) ? cvMeta.certifications : [];
                      const cvLanguages: string[] = Array.isArray(cvMeta.languages) ? cvMeta.languages : [];

                      return (
                        <div className="bg-white rounded-2xl border border-slate-300 p-6 sm:p-8 space-y-6 shadow-sm font-sans text-slate-800">
                          {/* CV Top Heading */}
                          <div className="border-b border-slate-200 pb-5 space-y-2">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                                  {cvMeta.full_name || inspectApp.candidateName}
                                </h2>
                                <p className="text-sm font-semibold text-emerald-700 mt-0.5">
                                  {cvMeta.title || inspectApp.candidateHeadline || "Chuyên viên"}
                                </p>
                              </div>
                              <div className="text-right text-[11px] text-slate-500 space-y-0.5">
                                {cvEmail && <p><strong>Email:</strong> {cvEmail}</p>}
                                {cvPhone && <p><strong>Điện thoại:</strong> {cvPhone}</p>}
                                {cvLocation && <p><strong>Địa điểm:</strong> {cvLocation}</p>}
                              </div>
                            </div>
                          </div>

                          {/* 1. Tóm tắt chuyên môn */}
                          {cvSummary && (
                            <div className="space-y-2">
                              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-l-3 border-emerald-600 pl-2.5">
                                Tóm tắt chuyên môn & Mục tiêu nghề nghiệp
                              </h4>
                              <p className="text-slate-600 leading-relaxed font-normal pl-3.5 text-xs">
                                {cvSummary}
                              </p>
                            </div>
                          )}

                          {/* 2. Kỹ năng chuyên môn */}
                          <div className="space-y-2.5">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-l-3 border-emerald-600 pl-2.5">
                              Kỹ năng công nghệ & Năng lực cốt lõi
                            </h4>
                            <div className="pl-3.5 space-y-2">
                              <div>
                                <span className="text-[11px] font-bold text-slate-700 block mb-1">Kỹ năng kỹ thuật:</span>
                                <div className="flex flex-wrap gap-1.5">
                                  {cvSkills.length > 0 ? (
                                    cvSkills.map((s) => (
                                      <span
                                        key={s}
                                        className="px-2.5 py-1 bg-slate-100 text-slate-800 rounded-lg font-semibold text-[11px] border border-slate-200"
                                      >
                                        {s}
                                      </span>
                                    ))
                                  ) : (
                                    <span className="text-slate-400 italic text-[11px]">Chưa cập nhật kỹ năng</span>
                                  )}
                                </div>
                              </div>
                              {cvLanguages.length > 0 && (
                                <div>
                                  <span className="text-[11px] font-bold text-slate-700 block mb-1">Ngoại ngữ:</span>
                                  <div className="flex flex-wrap gap-1.5">
                                    {cvLanguages.map((lang, idx) => (
                                      <span
                                        key={idx}
                                        className="px-2 py-0.5 bg-blue-50 text-blue-800 rounded-md text-[10px] font-medium border border-blue-200"
                                      >
                                        {lang}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* 3. Kinh nghiệm làm việc */}
                          <div className="space-y-3">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-l-3 border-emerald-600 pl-2.5">
                              Kinh nghiệm làm việc thực tế
                            </h4>
                            <div className="pl-3.5 space-y-4">
                              {cvExperiences.length > 0 ? (
                                cvExperiences.map((exp: any, i: number) => (
                                  <div key={i} className="space-y-1.5 border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                                    <div className="flex items-center justify-between">
                                      <span className="font-bold text-slate-900 text-xs">
                                        {exp.title || "Kỹ sư"} {exp.company ? `— ${exp.company}` : ""}
                                      </span>
                                      <span className="text-[11px] text-emerald-800 font-mono font-medium">
                                        {exp.start_date || ""} {exp.end_date ? `– ${exp.end_date}` : ""}
                                      </span>
                                    </div>
                                    {exp.description && (
                                      <p className="text-slate-600 text-[11px] leading-relaxed whitespace-pre-line">
                                        {exp.description}
                                      </p>
                                    )}
                                    {Array.isArray(exp.skills_used) && exp.skills_used.length > 0 && (
                                      <div className="flex flex-wrap gap-1 pt-1">
                                        {exp.skills_used.map((sk: string, sIdx: number) => (
                                          <span key={sIdx} className="px-1.5 py-0.5 bg-slate-50 text-slate-600 rounded text-[10px] border border-slate-200">
                                            {sk}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                ))
                              ) : (
                                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-500 italic text-[11px]">
                                  Ứng viên chưa cập nhật lịch sử làm việc chính thức tại doanh nghiệp (Hồ sơ Sinh viên / Fresher). Vui lòng tham khảo các dự án thực chiến và học vấn bên dưới.
                                </div>
                              )}
                            </div>
                          </div>

                          {/* 4. Dự án thực tế (Projects) */}
                          {cvProjects.length > 0 && (
                            <div className="space-y-3">
                              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-l-3 border-emerald-600 pl-2.5">
                                Dự án thực chiến nổi bật ({cvProjects.length})
                              </h4>
                              <div className="pl-3.5 space-y-3">
                                {cvProjects.map((p: any, idx: number) => (
                                  <div key={idx} className="p-3 bg-slate-50/70 border border-slate-200 rounded-xl space-y-1.5">
                                    <div className="flex items-center justify-between">
                                      <span className="font-bold text-slate-900 text-xs">
                                        {p.name || `Dự án #${idx + 1}`}
                                      </span>
                                      {p.url && (
                                        <a
                                          href={p.url}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="inline-flex items-center gap-1 text-[11px] text-emerald-700 hover:text-emerald-800 font-medium hover:underline"
                                        >
                                          <span>Xem mã nguồn / Demo</span>
                                          <ExternalLink className="w-3 h-3" />
                                        </a>
                                      )}
                                    </div>
                                    {p.description && (
                                      <p className="text-slate-600 text-[11px] leading-relaxed">
                                        {p.description}
                                      </p>
                                    )}
                                    {Array.isArray(p.technologies) && p.technologies.length > 0 && (
                                      <div className="flex flex-wrap gap-1 pt-1">
                                        {p.technologies.map((tech: string, tIdx: number) => (
                                          <span
                                            key={tIdx}
                                            className="px-2 py-0.5 bg-white text-emerald-800 rounded text-[10px] font-medium border border-emerald-200"
                                          >
                                            {tech}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* 5. Học vấn & Bằng cấp */}
                          <div className="space-y-2.5">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-l-3 border-emerald-600 pl-2.5">
                              Học vấn & Bằng cấp
                            </h4>
                            <div className="pl-3.5 space-y-2">
                              {cvEducations.length > 0 ? (
                                cvEducations.map((e: any, idx: number) => (
                                  <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                                    <div>
                                      <span className="font-bold text-slate-900">{e.institution || e.school || "Đại học"}</span>
                                      {(e.field_of_study || e.degree || e.major) && (
                                        <span className="text-slate-600"> — {e.field_of_study || e.degree || e.major}</span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-slate-500 font-mono">
                                      {e.start_date || e.startDate || ""} {(e.end_date || e.endDate) ? `– ${e.end_date || e.endDate}` : ""}{" "}
                                      {e.gpa ? `(GPA: ${e.gpa})` : ""}
                                    </div>
                                  </div>
                                ))
                              ) : (
                                <p className="text-[11px] text-slate-400 italic">Chưa cập nhật thông tin học vấn</p>
                              )}

                              {cvCerts.length > 0 && (
                                <div className="flex flex-wrap gap-2 pt-1">
                                  {cvCerts.map((cert: any, idx: number) => {
                                    const certName = typeof cert === "string" ? cert : (cert.name || cert.title || "");
                                    const certIssuer = typeof cert === "object" && cert.issuer ? ` (${cert.issuer})` : "";
                                    return (
                                      <span
                                        key={idx}
                                        className="px-2.5 py-1 bg-amber-50 text-amber-900 border border-amber-200 rounded-md text-[10px] font-semibold flex items-center gap-1"
                                      >
                                        <Award className="w-3 h-3 text-amber-600" />
                                        {certName}{certIssuer}
                                      </span>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* 6. Lời nhắn từ ứng viên */}
                          <div className="space-y-1.5 pt-3 border-t border-slate-100">
                            <h4 className="text-xs font-bold text-slate-800">Thư ứng tuyển / Lời nhắn từ ứng viên:</h4>
                            {inspectApp.notes ? (
                              <p className="text-slate-700 text-[11px] bg-slate-50 p-3 rounded-xl border border-slate-200 whitespace-pre-line">
                                “{inspectApp.notes}”
                              </p>
                            ) : (
                              <p className="text-slate-400 italic text-[11px] bg-slate-50 p-3 rounded-xl border border-slate-200">
                                Ứng viên không đính kèm thư giới thiệu cho đơn ứng tuyển này.
                              </p>
                            )}
                          </div>

                          {/* 7. Lịch sử thay đổi trạng thái hồ sơ */}
                          {inspectHistory.length > 0 && (
                            <div className="space-y-2 pt-3 border-t border-slate-100">
                              <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Lịch sử xử lý hồ sơ ({inspectHistory.length})</span>
                              </h4>
                              <div className="space-y-2">
                                {inspectHistory.map((h) => (
                                  <div
                                    key={h.id}
                                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] bg-slate-50 px-3 py-2 rounded-xl border border-slate-200"
                                  >
                                    <div>
                                      <span className="font-bold text-slate-900">
                                        {h.fromStatus ? `${h.fromStatus} → ${h.toStatus}` : h.toStatus}
                                      </span>
                                      {h.changedByName && (
                                        <span className="text-slate-500"> • bởi {h.changedByName}</span>
                                      )}
                                      {h.note && <p className="text-slate-600 mt-0.5">{h.note}</p>}
                                    </div>
                                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                      {formatDate(h.createdAt)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* ============================================================== */}
                {/* TAB 2: ĐÁNH GIÁ & KHUYẾN NGHỊ BAR-RAISER AI                    */}
                {/* ============================================================== */}
                {inspectTab === "ai" && (!hasAiAccess || screeningLocked ? (
                  <div className="rounded-3xl border border-amber-200 bg-gradient-to-br from-amber-50/70 via-white to-emerald-50/40 p-6 sm:p-10 text-center space-y-5 animate-in fade-in">
                    <div className="w-16 h-16 rounded-2xl bg-amber-100 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto shadow-xs">
                      <Lock className="w-8 h-8" />
                    </div>
                    <div className="max-w-lg mx-auto space-y-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-extrabold uppercase tracking-wider">
                        <Crown className="w-3.5 h-3.5 text-amber-600" />
                        {isEn ? "Recruiter Business Pro Feature" : "Tính năng gói Recruiter Business Pro"}
                      </span>
                      <h3 className="text-lg sm:text-xl font-extrabold text-slate-900">
                        {isEn
                          ? "Unlock Bar-Raiser AI Screening & 5-Axis Radar"
                          : "Mở khóa Sàng lọc Bar-Raiser AI & Biểu đồ 5 Trục"}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {isEn
                          ? "Your current Starter plan allows reviewing submitted CVs and managing application status. Upgrade to Recruiter Business Pro to access AI match scoring, 5-axis radar breakdown, risk analysis, and tailored Bar-Raiser interview questions."
                          : "Gói Starter hiện tại cho phép bạn xem đầy đủ hồ sơ & CV ứng viên và quản lý trạng thái tuyển dụng. Nâng cấp lên Recruiter Business Pro để mở khóa chấm điểm AI, biểu đồ Radar 5 trục, phân tích rủi ro hồ sơ và bộ câu hỏi phỏng vấn Bar-Raiser."}
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl mx-auto text-left text-xs">
                      <div className="p-3 rounded-2xl bg-white border border-slate-200/80 shadow-2xs">
                        <div className="font-bold text-slate-900 mb-0.5">
                          {isEn ? "5-Axis Explainable AI" : "Radar AI 5 trục minh bạch"}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {isEn ? "Deep skill, experience & education fit breakdown" : "Phân rã kỹ năng, kinh nghiệm, học vấn & khoảng trống kỹ năng"}
                        </p>
                      </div>
                      <div className="p-3 rounded-2xl bg-white border border-slate-200/80 shadow-2xs">
                        <div className="font-bold text-slate-900 mb-0.5">
                          {isEn ? "Bar-Raiser Risk Check" : "Kiểm định rủi ro Bar-Raiser"}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {isEn ? "Detect red flags, tenure risk & technical depth gaps" : "Phát hiện red flags, nhảy việc & lỗ hổng chuyên môn"}
                        </p>
                      </div>
                      <div className="p-3 rounded-2xl bg-white border border-slate-200/80 shadow-2xs">
                        <div className="font-bold text-slate-900 mb-0.5">
                          {isEn ? "Tailored Interview Kit" : "Bộ câu hỏi phỏng vấn riêng"}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {isEn ? "Probing questions with expected answer criteria" : "Câu hỏi đào sâu kèm tiêu chí đánh giá câu trả lời"}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() =>
                          openUpgradeModal(
                            "AI_SCREENING",
                            isEn
                              ? "Upgrade to Recruiter Business Pro to unlock AI Bar-Raiser Screening & 5-Axis Radar."
                              : "Nâng cấp gói Recruiter Business Pro để mở khóa AI Bar-Raiser Screening & Radar 5 trục."
                          )
                        }
                        className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[#009951] hover:bg-[#008043] text-white text-xs sm:text-sm font-bold shadow-md shadow-emerald-600/20 transition cursor-pointer"
                      >
                        <Crown className="w-4 h-4 text-amber-300" />
                        <span>{isEn ? "Upgrade to Recruiter Pro" : "Nâng cấp gói Recruiter Pro"}</span>
                      </button>
                      <Link
                        href="/pricing"
                        className="inline-flex items-center gap-1.5 px-5 py-3 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-bold transition"
                      >
                        <span>{isEn ? "View Pricing Plans" : "Xem bảng giá chi tiết"}</span>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-6 text-xs animate-in fade-in">
                    {/* Sub-scores Breakdown Bar */}
                    {(() => {
                      const normAxis = (v?: number | null): number | null => {
                        if (v === undefined || v === null || Number.isNaN(Number(v))) return null;
                        const num = Number(v);
                        return Math.min(Math.max(Math.round(num <= 1 ? num * 100 : num), 0), 100);
                      };
                      const skillVal = normAxis(inspectApp.skillScore);
                      const expVal = normAxis(inspectApp.experienceScore);
                      const eduVal = normAxis(inspectApp.educationScore);

                      return (
                        <>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            {[
                              {
                                label: isEn ? "Skill Fit" : "Phù hợp Kỹ năng",
                                val: skillVal,
                                bar: "bg-[#009951]",
                              },
                              {
                                label: isEn ? "Experience" : "Kinh nghiệm",
                                val: expVal,
                                bar: "bg-blue-500",
                              },
                              {
                                label: isEn ? "Education" : "Học vấn",
                                val: eduVal,
                                bar: "bg-indigo-500",
                              },
                            ].map((metric) => (
                              <div key={metric.label} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] font-bold text-slate-500">{metric.label}</span>
                                  <span className="font-mono font-black text-slate-900">
                                    {metric.val !== null ? `${metric.val}%` : "N/A"}
                                  </span>
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${metric.bar}`}
                                    style={{ width: `${metric.val !== null ? metric.val : 0}%` }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>

                          {/* Explainable AI: 5-Axis Radar Chart & Matched / Missing Skill Gap */}
                          <div className="bg-slate-50/80 p-4 sm:p-5 rounded-3xl border border-slate-200">
                            <ExplainableAiRadar
                              data={{
                                overallScore: inspectApp.matchScore,
                                skillScore: skillVal ?? undefined,
                                experienceScore: expVal ?? undefined,
                                educationScore: eduVal ?? undefined,
                                semanticScore: undefined,
                                jobFitScore: inspectApp.matchScore,
                                matchedSkills: inspectMatch?.matchedSkills?.length ? inspectMatch.matchedSkills : (inspectApp.matchedSkills || []),
                                missingSkills: inspectMatch?.missingSkills?.length ? inspectMatch.missingSkills : (inspectApp.missingSkills || []),
                                explanation:
                                  inspectMatch?.explanation ||
                                  inspectApp.matchExplanation ||
                                  (inspectApp.matchScore > 0
                                    ? "Hệ thống AI đã phân tích hồ sơ ứng viên bằng pgvector Cosine Similarity 768-chiều kết hợp chuẩn hóa năng lực ATS."
                                    : "Chưa có dữ liệu điểm so khớp AI chi tiết cho hồ sơ này."),
                                candidateName: inspectApp.candidateName,
                                jobTitle: inspectApp.jobTitle,
                              }}
                              isVi={!isEn}
                            />
                          </div>
                        </>
                      );
                    })()}

                    {/* Stale Warning Banner */}
                    {(inspectScreening?.isStale || (inspectScreening as any)?.is_stale) && (
                      <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2 text-amber-900">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>
                            <strong>Hồ sơ có cập nhật mới:</strong> Ứng viên vừa cập nhật CV sau lần đánh giá gần nhất.
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={handleRefreshScreening}
                          disabled={refreshingScreening}
                          className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold text-[11px] shadow-2xs transition self-start sm:self-auto cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3 h-3 ${refreshingScreening ? "animate-spin" : ""}`} />
                          <span>{isEn ? "Re-run AI Screening" : "Chạy lại AI Screening ngay"}</span>
                        </button>
                      </div>
                    )}

                    {/* Hiring Recommendation Banner */}
                    {(() => {
                      const recRaw = inspectScreening?.hiringRecommendation || (inspectScreening as any)?.hiring_recommendation;
                      const recText = (() => {
                        if (isEn) {
                          if (recRaw === "STRONG_HIRE") return "STRONG HIRE";
                          if (recRaw === "HIRE") return "HIRE";
                          if (recRaw === "NEUTRAL" || recRaw === "HOLD") return "NEUTRAL / HOLD";
                          if (recRaw === "NO_HIRE" || recRaw === "STRONG_NO_HIRE" || recRaw === "REJECT") return "NO HIRE";
                          if (inspectApp.matchScore >= 80) return "RECOMMENDED";
                          return "SCREENING IN PROGRESS";
                        }
                        if (recRaw === "STRONG_HIRE") return "TUYỂN DỤNG XUẤT SẮC (STRONG HIRE)";
                        if (recRaw === "HIRE") return "ĐẠT CHUẨN TUYỂN DỤNG (HIRE)";
                        if (recRaw === "NEUTRAL" || recRaw === "HOLD") return "CẦN CÂN NHẮC THÊM (NEUTRAL / HOLD)";
                        if (recRaw === "NO_HIRE" || recRaw === "STRONG_NO_HIRE" || recRaw === "REJECT") return "CHƯA PHÙ HỢP (NO HIRE)";
                        if (inspectApp.matchScore >= 80) return "KHUYẾN NGHỊ PHỎNG VẤN (RECOMMENDED)";
                        return "ĐANG SÀNG LỌC HỒ SƠ";
                      })();

                      const riskObj = inspectScreening?.riskAnalysis || (inspectScreening as any)?.risk_analysis || {};
                      const riskLevel = riskObj.risk_level || riskObj.overallRiskLevel || "LOW";
                      const redFlags: string[] = riskObj.red_flags || riskObj.risks || [];
                      const depthGaps: string[] = riskObj.technical_depth_gaps || riskObj.mitigations || [];
                      const questions: any[] = inspectScreening?.suggestedInterviewQuestions || (inspectScreening as any)?.suggested_interview_questions || [];

                      return (
                        <>
                          <div className="p-4 bg-gradient-to-r from-[#041f18] via-[#06382b] to-[#0f172a] rounded-2xl text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md border border-emerald-800/60">
                            <div>
                              <div className="flex items-center gap-2">
                                <Bot className="w-4 h-4 text-emerald-300" />
                                <span className="text-[10px] uppercase font-bold text-emerald-200/80 tracking-wider">
                                  {isEn ? "Bar-Raiser Hiring Recommendation" : "Khuyến nghị tuyển dụng Bar-Raiser"}
                                </span>
                              </div>
                              <div className="text-xl font-black mt-1 flex items-center gap-2">
                                <span>{recText}</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={handleRefreshScreening}
                                disabled={refreshingScreening}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold border border-white/15 transition cursor-pointer disabled:opacity-50"
                                title={isEn ? "Refresh AI analysis" : "Làm mới phân tích AI"}
                              >
                                <RefreshCw className={`w-3.5 h-3.5 ${refreshingScreening ? "animate-spin" : ""}`} />
                                <span>{refreshingScreening ? (isEn ? "Analyzing..." : "Đang phân tích...") : (isEn ? "Refresh AI" : "Làm mới AI")}</span>
                              </button>
                            </div>
                          </div>

                          {/* Technical Fit Summary */}
                          <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-1.5">
                            <span className="font-bold text-slate-900 flex items-center gap-1.5">
                              <Sparkles className="w-4 h-4 text-emerald-600" />
                              {isEn ? "Technical Fit Assessment:" : "Đánh giá độ phù hợp chuyên môn kỹ thuật:"}
                            </span>
                            <p className="text-slate-600 leading-relaxed font-normal">
                              {inspectScreening?.technicalFitSummary ||
                                (inspectScreening as any)?.technical_fit_summary ||
                                inspectMatch?.explanation ||
                                (isEn
                                  ? `Candidate's profile for ${inspectApp.candidateName} has been matched with ${inspectApp.jobTitle} by AI.`
                                  : `Hồ sơ của ${inspectApp.candidateName} đã được hệ thống AI so khớp với vị trí ${inspectApp.jobTitle}.`)}
                            </p>
                          </div>

                          {/* Skills Comparison */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-2xl">
                              <span className="font-bold text-emerald-800 block mb-2">
                                {isEn
                                  ? `Candidate Matched Skills (${inspectMatch?.matchedSkills?.length || 0}):`
                                  : `Kỹ năng ứng viên đáp ứng (${inspectMatch?.matchedSkills?.length || 0}):`}
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {inspectMatch?.matchedSkills && inspectMatch.matchedSkills.length > 0 ? (
                                  inspectMatch.matchedSkills.map((s) => (
                                    <span
                                      key={s}
                                      className="px-2 py-0.5 bg-white text-emerald-700 font-semibold rounded-md border border-emerald-200 text-[11px]"
                                    >
                                      ✓ {s}
                                    </span>
                                  ))
                                ) : (
                                  <span className="text-xs text-zinc-400 italic">
                                    {isEn ? "No matching skills recorded yet" : "Chưa ghi nhận kỹ năng phù hợp"}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="p-4 bg-amber-50/60 border border-amber-200 rounded-2xl">
                              <span className="font-bold text-amber-800 block mb-2">
                                {isEn
                                  ? `Skill Gaps (${inspectMatch?.missingSkills?.length || 0}):`
                                  : `Kỹ năng còn thiếu (Skill Gap - ${inspectMatch?.missingSkills?.length || 0}):`}
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {inspectMatch?.missingSkills && inspectMatch.missingSkills.length > 0 ? (
                                  inspectMatch.missingSkills.map((s) => (
                                    <span
                                      key={s}
                                      className="px-2 py-0.5 bg-white text-amber-800 font-semibold rounded-md border border-amber-200 text-[11px]"
                                    >
                                      ! {s}
                                    </span>
                                  ))
                                ) : (
                                  <span className="text-xs text-emerald-700 font-medium">
                                    {isEn ? "Candidate covers all required skills!" : "Hồ sơ đã bao phủ đầy đủ các kỹ năng yêu cầu!"}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Risk Analysis Grid */}
                          <div className="p-4 bg-red-50/50 border border-red-200/80 rounded-2xl space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-red-900 flex items-center gap-1.5">
                                <ShieldAlert className="w-4 h-4 text-red-600" />
                                {isEn ? "Hiring Risk Analysis" : "Phân tích rủi ro tuyển dụng (Risk Analysis)"}
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                  riskLevel === "HIGH" || riskLevel === "CRITICAL"
                                    ? "bg-red-100 text-red-800 border border-red-200"
                                    : riskLevel === "MEDIUM"
                                    ? "bg-amber-100 text-amber-800 border border-amber-200"
                                    : "bg-emerald-100 text-emerald-800 border border-emerald-200"
                                }`}
                              >
                                {isEn ? `Risk: ${riskLevel}` : `Rủi ro: ${riskLevel}`}
                              </span>
                            </div>

                            <div>
                              <span className="text-[11px] font-bold text-red-800 block mb-1">
                                {isEn ? "Points of Concern or Investigation (Red Flags):" : "Điểm cần lưu ý hoặc thẩm tra (Red Flags):"}
                              </span>
                              {redFlags.length > 0 ? (
                                <ul className="space-y-1 text-slate-700">
                                  {redFlags.map((r, i) => (
                                    <li key={i} className="flex items-start gap-2">
                                      <span className="text-red-500 font-bold shrink-0">•</span>
                                      <span>{r}</span>
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="text-[11px] text-slate-500 italic">
                                  {isEn ? "No abnormal risks or contradictions detected in profile." : "Không phát hiện rủi ro bất thường hoặc mâu thuẫn trong hồ sơ."}
                                </p>
                              )}
                            </div>

                            {depthGaps.length > 0 && (
                              <div className="pt-2 border-t border-red-200/60">
                                <span className="text-[11px] font-bold text-amber-800 block mb-1">
                                  {isEn ? "Technical Depth Gaps to Verify:" : "Khoảng trống chuyên môn cần kiểm tra (Technical Depth Gaps):"}
                                </span>
                                <ul className="space-y-1 text-slate-700">
                                  {depthGaps.map((m, i) => (
                                    <li key={i} className="flex items-start gap-2">
                                      <span className="text-amber-600 font-bold shrink-0">•</span>
                                      <span>{m}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>

                          {/* Suggested Interview Questions */}
                          <div className="p-4 bg-slate-50/80 border border-slate-200 rounded-2xl space-y-3">
                            <span className="font-bold text-slate-900 flex items-center gap-1.5">
                              <HelpCircle className="w-4 h-4 text-[#009951]" />
                              {isEn
                                ? `Suggested Interview Questions (${questions.length}):`
                                : `Bộ câu hỏi phỏng vấn đề xuất theo hồ sơ ứng viên (${questions.length}):`}
                            </span>

                            <div className="space-y-3">
                              {questions.length > 0 ? (
                                questions.map((q: any, idx: number) => {
                                  const qText = q.question || q.questionText || "";
                                  const qPurpose = q.purpose || q.targetSkill || "";
                                  const qCriteria = q.expected_answer_criteria || q.expectedAnswerCriteria || (Array.isArray(q.expectedAnswerPoints) ? q.expectedAnswerPoints.join(", ") : q.expectedAnswerPoints) || "";

                                  return (
                                    <div
                                      key={idx}
                                      className="p-3 bg-white rounded-xl border border-zinc-200 space-y-1.5 shadow-2xs"
                                    >
                                      <div className="flex items-start gap-2">
                                        <span className="w-5 h-5 rounded-md bg-[#009951] text-white font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                                          Q{idx + 1}
                                        </span>
                                        <span className="font-bold text-slate-900 text-xs">{qText}</span>
                                      </div>

                                      {qPurpose && (
                                        <p className="text-[11px] text-slate-500 italic pl-7">
                                          {isEn ? "Purpose: " : "Mục đích: "}{qPurpose}
                                        </p>
                                      )}

                                      {qCriteria && (
                                        <div className="pl-7 pt-1 border-t border-slate-100">
                                          <span className="text-[10px] font-bold text-zinc-600 uppercase tracking-wider block mb-1">
                                            {isEn ? "Key evaluation criteria for candidate's answer:" : "Điểm cốt lõi kỳ vọng ở câu trả lời:"}
                                          </span>
                                          <p className="text-[11px] text-slate-700 font-normal leading-relaxed">
                                            {qCriteria}
                                          </p>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })
                              ) : (
                                <p className="text-[11px] text-slate-500 italic p-2">
                                  {isEn
                                    ? "AI is ready to generate interview questions when detailed screening data is available."
                                    : "Hệ thống đang sẵn sàng tạo câu hỏi phỏng vấn khi có dữ liệu đánh giá chi tiết."}
                                </p>
                              )}
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                ))}

                {/* Recruiter Quick Status Action Footer */}
                <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-700">Cập nhật trạng thái:</span>
                    <select
                      value={inspectApp.status}
                      onChange={(e) => {
                        const newStat = e.target.value as ApplicationStatus;
                        handleStatusChange(inspectApp.id, newStat);
                        setInspectApp({ ...inspectApp, status: newStat });
                      }}
                      className="text-xs font-semibold py-1.5 px-3 rounded-xl border border-slate-300 bg-white text-slate-800 outline-none cursor-pointer"
                    >
                      <option value="Applied">Đã nộp</option>
                      <option value="Screening">Đang sàng lọc</option>
                      <option value="Interview">Mời phỏng vấn</option>
                      <option value="Offered">Nhận Offer</option>
                      <option value="Rejected">Chưa phù hợp</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        handleStatusChange(inspectApp.id, "Interview");
                        setInspectApp(null);
                      }}
                      className="px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold transition shadow-xs cursor-pointer text-xs"
                    >
                      Mời Phỏng vấn
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleStatusChange(inspectApp.id, "Offered");
                        setInspectApp(null);
                      }}
                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold transition shadow-xs cursor-pointer text-xs"
                    >
                      Trao Offer
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleStatusChange(inspectApp.id, "Rejected");
                        setInspectApp(null);
                      }}
                      className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-bold transition shadow-xs cursor-pointer text-xs"
                    >
                      Từ chối
                    </button>
                    <button
                      type="button"
                      onClick={() => setInspectApp(null)}
                      className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold transition cursor-pointer text-xs"
                    >
                      Đóng
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

        {/* Toast Notification */}
        {toastMsg && (
          <div
            className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-2xl shadow-xl text-xs font-bold flex items-center gap-2 border ${
              toastMsg.type === "success"
                ? "bg-emerald-950 text-white border-emerald-700"
                : "bg-rose-600 text-white border-rose-500"
            }`}
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>{toastMsg.text}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function ApplicantsSearchParamWrapper() {
  const searchParams = useSearchParams();
  const filterJobId = searchParams.get("jobId");
  const filterStatusParam = searchParams.get("status") as ApplicationStatus | null;
  const rawMin = Number(searchParams.get("minScore") || "0");
  const filterMinScoreParam = Number.isFinite(rawMin) && rawMin > 0 ? rawMin : 0;
  const filterQueryParam = searchParams.get("q") || "";
  return (
    <ApplicantsRankingContent
      key={searchParams.toString()}
      filterJobId={filterJobId}
      filterStatusParam={filterStatusParam}
      filterMinScoreParam={filterMinScoreParam}
      filterQueryParam={filterQueryParam}
    />
  );
}

export default function ApplicantsRankingPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-xs text-slate-500">Đang tải bảng xếp hạng...</div>}>
      <ApplicantsSearchParamWrapper />
    </Suspense>
  );
}
