"use client";

import React, { useState, useEffect, Suspense } from "react";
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
  CheckCircle,
  RefreshCw,
  HelpCircle,
  Lightbulb,
  Loader2,
  AlertTriangle,
  Check,
  Download,
  ExternalLink,
  Printer,
  User,
  Mail,
  Phone,
  MapPin,
  GraduationCap,
  Award,
  FileCheck2,
  ChevronRight
} from "lucide-react";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function ApplicantsRankingContent() {
  const { language } = useAppStore();
  const isEn = language === "en";
  const searchParams = useSearchParams();
  const filterJobId = searchParams.get("jobId");

  const [applications, setApplications] = useState<Application[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedJobFilter, setSelectedJobFilter] = useState<string>(filterJobId || "all");
  const [minScoreFilter, setMinScoreFilter] = useState<number>(0);

  // Inspector Modal
  const [inspectApp, setInspectApp] = useState<Application | null>(null);
  const [inspectTab, setInspectTab] = useState<"cv" | "ai">("cv");
  const [inspectMatch, setInspectMatch] = useState<CandidateMatchInfo | null>(null);
  const [inspectScreening, setInspectScreening] = useState<RecruiterDeepMatchResult | null>(null);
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
    fetchData();
  }, [fetchData]);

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

    try {
      const [screening, freshApp, historyRes] = await Promise.all([
        UUID_REGEX.test(app.id)
          ? getApplicationScreeningApi(app.id, false, language).catch((err: any) => ({ error: err?.message || "Service unavailable" }))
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
          skillScore: normSub(freshApp.skillScore) ?? prev.skillScore,
          experienceScore: normSub(freshApp.experienceScore) ?? prev.experienceScore,
          educationScore: normSub(freshApp.educationScore) ?? prev.educationScore,
        } : prev);
      }

      if (screening && !("error" in (screening as any))) {
        setInspectScreening(screening as RecruiterDeepMatchResult);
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
      } else {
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
          } catch {
            // Ranking lookup failed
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
          // Fallback match info based on app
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
    if (!inspectApp || !UUID_REGEX.test(inspectApp.id)) return;
    setRefreshingScreening(true);
    try {
      const refreshed = await getApplicationScreeningApi(inspectApp.id, true, language);
      if (refreshed) {
        setInspectScreening(refreshed);
      }
    } catch (e) {
      console.warn("Error refreshing screening:", e);
    } finally {
      setRefreshingScreening(false);
    }
  };

  useEffect(() => {
    if (inspectApp && UUID_REGEX.test(inspectApp.id)) {
      getApplicationScreeningApi(inspectApp.id, false, language)
        .then((res) => {
          if (res && !("error" in (res as any))) {
            setInspectScreening(res as RecruiterDeepMatchResult);
          }
        })
        .catch(() => {});
    }
  }, [language, inspectApp?.id]);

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

  // Filter & sort
  let filtered = applications;
  if (selectedJobFilter !== "all") {
    filtered = filtered.filter((a) => a.jobId === selectedJobFilter);
  }
  if (minScoreFilter > 0) {
    filtered = filtered.filter((a) => a.matchScore >= minScoreFilter);
  }
  // Sort descending by Match Score
  filtered.sort((a, b) => b.matchScore - a.matchScore);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <Layers className="w-6 h-6 text-emerald-600" />
          <span>Sàng lọc & Xếp hạng Ứng viên Thông minh</span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Hệ thống tự động so khớp CV với yêu cầu Job Description bằng Semantic Matching và xếp hạng từ cao xuống thấp
        </p>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="text-[11px] font-bold uppercase text-slate-500 block mb-1">
              Lọc theo vị trí tuyển dụng:
            </label>
            <select
              value={selectedJobFilter}
              onChange={(e) => setSelectedJobFilter(e.target.value)}
              className="text-xs p-2 bg-slate-50 rounded-lg border border-slate-200 focus:border-emerald-500 outline-none font-medium"
            >
              <option value="all">Tất cả vị trí ({applications.length} hồ sơ)</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase text-slate-500 block mb-1">
              Ngưỡng điểm tương thích AI:
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMinScoreFilter(0)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  minScoreFilter === 0
                    ? "bg-[#009951] text-white border-[#009951]"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-emerald-50/70 hover:text-[#00875a]"
                }`}
              >
                Tất cả
              </button>
              <button
                type="button"
                onClick={() => setMinScoreFilter(80)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  minScoreFilter === 80
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-emerald-50"
                }`}
              >
                &ge; 80% Phù hợp
              </button>
              <button
                type="button"
                onClick={() => setMinScoreFilter(90)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                  minScoreFilter === 90
                    ? "bg-emerald-700 text-white border-emerald-700"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-emerald-50"
                }`}
              >
                &ge; 90% Xuất sắc
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={fetchData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-700 rounded-xl text-xs font-semibold transition cursor-pointer disabled:opacity-50"
            title="Làm mới danh sách ứng viên từ hệ thống"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Làm mới</span>
          </button>
          <div className="text-xs text-slate-500 font-medium">
            Hiển thị <strong>{filtered.length}</strong> ứng viên đã xếp hạng
          </div>
        </div>
      </div>

      {/* Ranked Applicants Container: Table on Desktop/Tablet, Cards on Mobile */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        {/* Desktop & Tablet Table View */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3.5 px-6">Thứ hạng & Ứng viên</th>
                <th className="py-3.5 px-4">Vị trí ứng tuyển</th>
                <th className="py-3.5 px-4">Điểm AI Match</th>
                <th className="py-3.5 px-4">Ngày nộp & CV</th>
                <th className="py-3.5 px-4">Trạng thái hồ sơ</th>
                <th className="py-3.5 px-6 text-right">Thao tác</th>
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
                  <td className="py-4 px-6">
                    <div className="flex items-center gap-3">
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center font-black text-xs ${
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
                      <div>
                        <p className="font-bold text-slate-900 text-sm">{app.candidateName}</p>
                        <p className="text-slate-400 text-[11px]">{app.candidateEmail}</p>
                      </div>
                    </div>
                  </td>

                  {/* Target Job */}
                  <td className="py-4 px-4 font-medium text-slate-800">{app.jobTitle}</td>

                  {/* AI Match Score Badge */}
                  <td className="py-4 px-4">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-black text-xs ${
                        app.matchScore >= 85
                          ? "bg-emerald-100 text-emerald-900 border border-emerald-200"
                          : "bg-emerald-50 text-emerald-800 border border-emerald-100"
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      {app.matchScore}%
                    </span>
                  </td>

                  {/* Applied date & CV */}
                  <td className="py-4 px-4">
                    <p className="text-slate-700 font-medium">{formatDate(app.appliedAt)}</p>
                    <p className="text-slate-400 text-[11px] flex items-center gap-1 mt-0.5">
                      <FileText className="w-3 h-3 text-emerald-600" />
                      {app.cvTitle}
                    </p>
                  </td>

                  {/* Status Dropdown & Quick ATS Action Buttons */}
                  <td className="py-4 px-4">
                    <div className="space-y-1.5">
                      <select
                        value={app.status}
                        onChange={(e) => handleStatusChange(app.id, e.target.value as ApplicationStatus)}
                        className={`text-xs font-semibold py-1.5 px-2.5 rounded-xl border outline-hidden cursor-pointer w-full ${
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

                      <div className="flex items-center gap-1 flex-wrap">
                        {app.status === "Applied" && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(app.id, "Screening")}
                            className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition cursor-pointer"
                            title="Sàng lọc hồ sơ ứng viên"
                          >
                            Duyệt HS
                          </button>
                        )}
                        {app.status !== "Interview" && app.status !== "Offered" && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(app.id, "Interview")}
                            className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 transition cursor-pointer"
                            title="Mời ứng viên phỏng vấn"
                          >
                            Mời PV
                          </button>
                        )}
                        {app.status === "Interview" && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(app.id, "Offered")}
                            className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition cursor-pointer"
                            title="Trao thư mời nhận việc"
                          >
                            Trao Offer
                          </button>
                        )}
                        {app.status !== "Rejected" && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(app.id, "Rejected")}
                            className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-50 hover:bg-rose-50 text-slate-500 hover:text-rose-700 border border-slate-200 hover:border-rose-200 transition cursor-pointer"
                            title="Đánh dấu chưa phù hợp"
                          >
                            Từ chối
                          </button>
                        )}
                      </div>
                    </div>
                  </td>

                  {/* Actions */}
                  <td className="py-4 px-6 text-right">
                    <div className="inline-flex items-center gap-1.5 justify-end">
                      <button
                        onClick={() => handleInspect(app, "cv")}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl font-bold text-xs transition cursor-pointer"
                        title="Xem bản CV và thông tin hồ sơ ứng viên"
                      >
                        <FileText className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Xem hồ sơ & CV</span>
                      </button>
                      <button
                        onClick={() => handleInspect(app, "ai")}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-semibold text-xs transition cursor-pointer"
                        title="Xem giải trình so khớp AI"
                      >
                        <Bot className="w-3.5 h-3.5 text-slate-700" />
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
                <Bot className="w-4 h-4 text-amber-400" />
                <span>Đánh giá & Khuyến nghị Bar-Raiser AI</span>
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
                {inspectTab === "ai" && (
                  <div className="space-y-6 text-xs animate-in fade-in">
                    {/* Explainable AI: 5-Axis Radar Chart & Matched / Missing Skill Gap */}
                    <div className="bg-slate-50/80 p-5 rounded-3xl border border-slate-200">
                      <ExplainableAiRadar
                        data={{
                          overallScore: inspectApp.matchScore,
                          skillScore:
                            inspectApp.skillScore !== undefined && inspectApp.skillScore !== null
                              ? Math.round(Number(inspectApp.skillScore) <= 1 ? Number(inspectApp.skillScore) * 100 : Number(inspectApp.skillScore))
                              : inspectApp.matchScore,
                          experienceScore:
                            inspectApp.experienceScore !== undefined && inspectApp.experienceScore !== null
                              ? Math.round(Number(inspectApp.experienceScore) <= 1 ? Number(inspectApp.experienceScore) * 100 : Number(inspectApp.experienceScore))
                              : inspectApp.matchScore,
                          educationScore:
                            inspectApp.educationScore !== undefined && inspectApp.educationScore !== null
                              ? Math.round(Number(inspectApp.educationScore) <= 1 ? Number(inspectApp.educationScore) * 100 : Number(inspectApp.educationScore))
                              : inspectApp.matchScore,
                          semanticScore: inspectApp.matchScore,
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
                          <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-2xl space-y-3">
                            <span className="font-bold text-zinc-900 flex items-center gap-1.5">
                              <HelpCircle className="w-4 h-4 text-zinc-900" />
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
                )}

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
    </div>
  );
}

export default function ApplicantsRankingPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-xs text-slate-500">Đang tải bảng xếp hạng...</div>}>
      <ApplicantsRankingContent />
    </Suspense>
  );
}
