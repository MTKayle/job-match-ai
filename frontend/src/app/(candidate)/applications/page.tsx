"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { Application } from "@/types";
import {
  listCandidateApplicationsApi,
  updateApplicationCvApi,
  getApplicationHistoryApi,
  BackendApplicationStatusHistoryResponse,
} from "@/lib/api/application";
import { listCvsApi, BackendCvDto } from "@/lib/api/candidate";
import { adaptBackendApplication } from "@/lib/adapters/applicationAdapter";
import { useAppStore } from "@/store/useAppStore";
import { formatDate } from "@/lib/utils";
import { resolveCompanyLogo } from "@/components/shared/RealtimeSearch";
import {
  Send,
  Clock,
  CheckCircle2,
  Calendar,
  Sparkles,
  MessageSquareCode,
  ArrowRight,
  Building2,
  AlertCircle,
  FileText,
  ShieldCheck,
  TrendingUp,
  Layers,
  Award,
  ChevronRight,
  ExternalLink,
  Bot,
  Zap,
  Filter,
  Lock,
  RefreshCw,
  X,
  Check,
  Loader2
} from "lucide-react";
import { ExplainableAiRadar } from "@/components/shared/ExplainableAiRadar";

type FilterStatus = "all" | "Applied" | "Screening" | "Interview" | "Offered" | "Rejected";

export default function ApplicationsPage() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFilter, setSelectedFilter] = useState<FilterStatus>("all");

  // Change CV Modal State
  const [changeCvApp, setChangeCvApp] = useState<Application | null>(null);
  const [candidateCvs, setCandidateCvs] = useState<{ id: string; title: string; fileName: string; isPrimary?: boolean }[]>([]);
  const [selectedCvId, setSelectedCvId] = useState<string>("");
  const [cvModalLoading, setCvModalLoading] = useState(false);
  const [cvModalSubmitting, setCvModalSubmitting] = useState(false);
  const [cvModalError, setCvModalError] = useState<string | null>(null);
  const [cvModalSuccess, setCvModalSuccess] = useState<string | null>(null);

  // Match Breakdown Inspection Modal State
  const [inspectMatchApp, setInspectMatchApp] = useState<Application | null>(null);

  // Status History Timeline State
  const [openHistoryAppId, setOpenHistoryAppId] = useState<string | null>(null);
  const [loadingHistoryId, setLoadingHistoryId] = useState<string | null>(null);
  const [historyByAppId, setHistoryByAppId] = useState<Record<string, BackendApplicationStatusHistoryResponse[]>>({});

  const toggleHistory = async (appId: string) => {
    if (openHistoryAppId === appId) {
      setOpenHistoryAppId(null);
      return;
    }
    setOpenHistoryAppId(appId);
    if (historyByAppId[appId]) return;
    setLoadingHistoryId(appId);
    try {
      const items = await getApplicationHistoryApi(appId);
      setHistoryByAppId((prev) => ({ ...prev, [appId]: Array.isArray(items) ? items : [] }));
    } catch {
      setHistoryByAppId((prev) => ({ ...prev, [appId]: [] }));
    } finally {
      setLoadingHistoryId(null);
    }
  };

  useEffect(() => {
    const fetchApps = async () => {
      setLoading(true);
      try {
        const pageRes = await listCandidateApplicationsApi({ size: 50 });
        if (pageRes && pageRes.content) {
          const adapted = pageRes.content.map((bApp) => adaptBackendApplication(bApp));
          setApplications(adapted);
          setLoading(false);
          return;
        }
      } catch {
        // Backend error
      }

      setApplications([]);
      setLoading(false);
    };

    fetchApps();
  }, []);

  // Filter applications by status tab
  const filteredApplications = useMemo(() => {
    if (selectedFilter === "all") return applications;
    return applications.filter((app) => app.status === selectedFilter);
  }, [applications, selectedFilter]);

  // Statistics
  const stats = useMemo(() => {
    const total = applications.length;
    const interviewCount = applications.filter((a) => a.status === "Interview").length;
    const screeningCount = applications.filter((a) => a.status === "Screening").length;
    const offeredCount = applications.filter((a) => a.status === "Offered").length;
    const rejectedCount = applications.filter((a) => a.status === "Rejected").length;
    const scoredApps = applications.filter((a) => (a.matchScore || 0) > 0);
    const avgScore =
      scoredApps.length > 0
        ? Math.round(scoredApps.reduce((acc, a) => acc + a.matchScore, 0) / scoredApps.length)
        : 0;
    return { total, interviewCount, screeningCount, offeredCount, rejectedCount, avgScore };
  }, [applications]);

  const openChangeCvModal = async (app: Application) => {
    setChangeCvApp(app);
    setSelectedCvId(app.cvId);
    setCvModalError(null);
    setCvModalSuccess(null);
    setCvModalLoading(true);

    try {
      const cvList = await listCvsApi();
      if (cvList && cvList.length > 0) {
        setCandidateCvs(
          cvList.map((c) => {
            const fName = c.originalFilename || c.fileName || "Hồ sơ ứng viên.pdf";
            return {
              id: c.id,
              title: fName.replace(/\.pdf$/i, ""),
              fileName: fName,
              isPrimary: c.isPrimary,
            };
          })
        );
        setCvModalLoading(false);
        return;
      }
    } catch {
      // Fallback to mock
    }

    try {
      const storeCvs = useAppStore.getState().cvs;
      setCandidateCvs(
        storeCvs.map((c) => ({
          id: c.id,
          title: c.title,
          fileName: c.fileName,
          isPrimary: c.isPrimary,
        }))
      );
    } catch {
      setCandidateCvs([]);
    }
    setCvModalLoading(false);
  };

  const handleConfirmChangeCv = async () => {
    if (!changeCvApp || !selectedCvId) return;
    if (selectedCvId === changeCvApp.cvId) {
      setCvModalError("Vui lòng chọn một CV khác với CV hiện tại của bạn.");
      return;
    }

    setCvModalSubmitting(true);
    setCvModalError(null);

    try {
      const updated = await updateApplicationCvApi(changeCvApp.id, selectedCvId);
      const chosenCv = candidateCvs.find((c) => c.id === selectedCvId);
      const newTitle = chosenCv?.title || updated.cvOriginalFilename || "CV mới cập nhật";
      const adapted = adaptBackendApplication(updated, {
        companyName: changeCvApp.company,
        candidateEmail: changeCvApp.candidateEmail,
        candidateAvatar: changeCvApp.candidateAvatar,
        cvTitle: newTitle,
      });

      setApplications((prev) =>
        prev.map((a) => (a.id === changeCvApp.id ? adapted : a))
      );

      setCvModalSuccess("Cập nhật CV thành công! AI đã tính toán lại điểm so khớp.");
      setTimeout(() => {
        setChangeCvApp(null);
        setCvModalSubmitting(false);
        setCvModalSuccess(null);
      }, 1200);
    } catch (err: any) {
      if (err.status === 400 || err.status === 409 || err.message?.includes("khoá") || err.message?.includes("locked")) {
        setCvModalError("Hồ sơ đã được nhà tuyển dụng tiếp nhận xét duyệt nên đã khóa, không thể thay đổi CV.");
        setApplications((prev) =>
          prev.map((a) => (a.id === changeCvApp.id ? { ...a, isLocked: true } : a))
        );
      } else {
        setCvModalError(err.message || "Không thể cập nhật CV. Vui lòng thử lại sau.");
      }
      setCvModalSubmitting(false);
    }
  };

  const getStatusBadge = (status: Application["status"]) => {
    switch (status) {
      case "Applied":
        return {
          label: "Đã nộp hồ sơ",
          className: "bg-slate-100 text-slate-700 border-slate-200",
          icon: Clock,
          color: "slate",
        };
      case "Screening":
        return {
          label: "Đang sàng lọc hồ sơ",
          className: "bg-blue-50 text-blue-700 border-blue-200",
          icon: Sparkles,
          color: "blue",
        };
      case "Interview":
        return {
          label: "Mời phỏng vấn",
          className: "bg-indigo-600 text-white border-indigo-600 shadow-xs",
          icon: Calendar,
          color: "indigo",
        };
      case "Offered":
        return {
          label: "Nhận Offer",
          className: "bg-[#009951] text-white border-[#009951] font-bold shadow-xs",
          icon: CheckCircle2,
          color: "emerald",
        };
      case "Rejected":
        return {
          label: "Chưa phù hợp",
          className: "bg-rose-50 text-rose-700 border-rose-200",
          icon: AlertCircle,
          color: "rose",
        };
    }
  };

  // Personalized Mascot Tips depending on application state
  const getMascotAdvice = (app: Application) => {
    if (app.status === "Interview") {
      return {
        tag: "Lời khuyên chuẩn bị phỏng vấn",
        text: `Hồ sơ đạt độ khớp cao (${app.matchScore}%). Nhà tuyển dụng ${app.company} đã lên lịch phỏng vấn! Hãy luyện tập thử ngay vòng phỏng vấn 1-1 với linh vật AI để tự tin ghi điểm tuyệt đối.`,
        actionText: "Luyện phỏng vấn ngay",
        actionLink: `/interview/new?jobId=${app.jobId}`,
      };
    }
    if (app.status === "Screening") {
      return {
        tag: "Đánh giá sơ bộ từ AI",
        text: `Hồ sơ của bạn đang được AI và bộ phận nhân sự ${app.company} phân tích chuyên sâu. Các kỹ năng cốt lõi trong CV rất sát với JD tuyển dụng.`,
        actionText: "Xem gợi ý tối ưu CV",
        actionLink: `/cv`,
      };
    }
    if (app.status === "Offered") {
      return {
        tag: "Chúc mừng bạn nhận Offer",
        text: `Tuyệt vời! Nhà tuyển dụng ${app.company} đã chính thức gửi đề nghị nhận việc. Hãy xem xét kỹ các điều khoản đãi ngộ nhé!`,
        actionText: "Xem chi tiết",
        actionLink: `/jobs`,
      };
    }
    return {
      tag: "Hồ sơ đã gửi thành công",
      text: `Hệ thống đã mã hóa và chuyển giao hồ sơ của bạn an toàn tới cổng tuyển dụng của ${app.company}. Thông báo mới sẽ được cập nhật liên tục tại đây.`,
      actionText: "Xem việc làm tương tự",
      actionLink: `/jobs`,
    };
  };

  return (
    <div className="w-full min-h-screen bg-[#f8fafc] flex flex-col">
      <div className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 w-full">
        {/* Breadcrumb navigation */}
        <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-4">
          <Link href="/" className="hover:text-zinc-900 transition">
            Trang chủ
          </Link>
          <span>›</span>
          <span className="hover:text-zinc-900 transition cursor-pointer">
            Góc ứng viên
          </span>
          <span>›</span>
          <span className="text-slate-800 font-semibold truncate">
            Theo dõi Đơn ứng tuyển
          </span>
        </div>

        {/* ========================================================================= */}
        {/* 1. HERO HEADER WITH CUTE 3D AI ROBOT MASCOT COMPANION                     */}
        {/* ========================================================================= */}
        <div className="relative bg-gradient-to-br from-emerald-50/60 via-white to-teal-50/40 rounded-3xl p-6 sm:p-8 border border-emerald-200/80 shadow-sm mb-8 overflow-hidden">
          {/* Subtle background ambient glow */}
          <div className="absolute top-0 right-0 w-80 h-80 rounded-full bg-emerald-400/15 blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-64 h-64 rounded-full bg-teal-400/10 blur-2xl pointer-events-none" />

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
            {/* Left Column: Heading, Subtitle & Value Props */}
            <div className="max-w-3xl">
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Hệ sinh thái ứng tuyển AI 2026</span>
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-black text-slate-900 tracking-tight leading-tight">
                {`Theo Dõi Đơn Ứng Tuyển `}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#00875a] to-teal-600">
                  Trực Quan & Tự Động
                </span>
              </h1>

              <p className="mt-2.5 text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl font-normal">
                Cập nhật tức thời tiến độ xử lý hồ sơ từ nhà tuyển dụng, nhận thông báo phỏng vấn thời gian thực và đồng hành cùng Linh vật AI tối ưu cơ hội nhận việc.
              </p>

              {/* Quick AI status pill */}
              <div className="mt-4 inline-flex items-center gap-2 px-3.5 py-1.5 bg-white/90 rounded-xl border border-emerald-200/80 text-xs text-emerald-900 font-medium shadow-2xs">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                <span>AI Agent đang đồng hành theo dõi tiến trình 24/7 giúp bạn</span>
              </div>
            </div>

            {/* Right Column: Cute 3D AI Robot Mascot Image (Tracking Checklist Pose with Hover Effect) */}
            <div className="shrink-0 flex items-center justify-center md:justify-end">
              <div className="relative group cursor-pointer">
                {/* Luminous aura on hover */}
                <div className="absolute -inset-3 bg-emerald-300/35 rounded-full blur-xl opacity-50 group-hover:opacity-100 transition-all duration-500 scale-95 group-hover:scale-110 pointer-events-none" />

                {/* Interactive Mascot Speech Bubble on Hover - auto-sized, no text overflow */}
                <div className="absolute -top-10 left-1/2 -translate-x-1/2 md:translate-x-0 md:left-auto md:right-0 w-max max-w-[calc(100vw-2.5rem)] px-4 py-2 bg-white/95 backdrop-blur-md rounded-2xl border border-emerald-200 shadow-xl flex items-center gap-2 text-xs font-bold text-slate-800 opacity-0 group-hover:opacity-100 translate-y-1.5 group-hover:translate-y-0 transition-all duration-300 pointer-events-none z-20 whitespace-nowrap">
                  <span className="text-emerald-600 text-sm shrink-0">📋</span>
                  <span>Mình đang theo dõi hồ sơ của bạn từng giờ nè!</span>
                  <span className="w-2.5 h-2.5 bg-white border-r border-b border-emerald-200 absolute -bottom-1.5 left-1/2 -translate-x-1/2 md:left-auto md:right-14 md:translate-x-0 rotate-45" />
                </div>

                <img
                  src="/images/robot_mascot_application.webp"
                  alt="JobMatch AI Applications Tracker Mascot"
                  className="w-32 h-32 sm:w-40 sm:h-40 object-contain drop-shadow-md select-none transition-all duration-300 group-hover:scale-110 group-hover:-translate-y-2 group-hover:rotate-1 group-hover:drop-shadow-xl"
                />

                {/* Subtitle pulse badge */}
                <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-0.5 rounded-full bg-white/95 border border-emerald-200 shadow-2xs text-[10px] font-bold text-emerald-800 flex items-center gap-1 group-hover:border-emerald-400 transition">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Theo dõi tiến độ 24/7</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 2. STATS SUMMARY METRICS CARDS                                            */}
        {/* ========================================================================= */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-8">
          {/* Card 1: Total Applications */}
          <div className="p-4 sm:p-5 bg-white rounded-2xl border border-emerald-200/70 shadow-2xs hover:shadow-md transition">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Tổng đơn nộp</span>
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/70 flex items-center justify-center">
                <FileText className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-black text-slate-900">{stats.total}</span>
              <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-1.5 py-0.5 rounded">
                {stats.total > 0 ? "100% hoạt động" : "Chưa có đơn"}
              </span>
            </div>
          </div>

          {/* Card 2: Interview Invitations */}
          <div className="p-4 sm:p-5 bg-white rounded-2xl border border-indigo-200/70 shadow-2xs hover:shadow-md transition">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Mời phỏng vấn</span>
              <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200/70 flex items-center justify-center">
                <Calendar className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-black text-indigo-700">{stats.interviewCount}</span>
              <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                {stats.interviewCount > 0 ? "Cần phản hồi" : "Chờ lịch hẹn"}
              </span>
            </div>
          </div>

          {/* Card 3: In Screening */}
          <div className="p-4 sm:p-5 bg-white rounded-2xl border border-blue-200/70 shadow-2xs hover:shadow-md transition">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Đang sàng lọc</span>
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 border border-blue-200/70 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-black text-blue-700">{stats.screeningCount}</span>
              <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                {stats.screeningCount > 0 ? "Xử lý 24-48h" : "Sẵn sàng nộp"}
              </span>
            </div>
          </div>

          {/* Card 4: Average Match Score */}
          <div className="p-4 sm:p-5 bg-white rounded-2xl border border-amber-200/70 shadow-2xs hover:shadow-md transition">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Điểm Match TB</span>
              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 border border-amber-200/70 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-amber-500" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-black text-amber-700">{stats.avgScore}%</span>
              <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded">
                {stats.avgScore > 0 ? (stats.avgScore >= 75 ? "Chuẩn ATS cao" : "Đang tối ưu") : "Chưa có dữ liệu"}
              </span>
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 3. VISUAL FILTER PILLS / TABS                                             */}
        {/* ========================================================================= */}
        <div className="flex items-center justify-between gap-4 mb-6 flex-wrap">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
            {[
              { id: "all", label: "Tất cả đơn nộp", count: stats.total, icon: Layers },
              { id: "Interview", label: "Mời phỏng vấn", count: stats.interviewCount, icon: Calendar },
              { id: "Screening", label: "Đang sàng lọc", count: stats.screeningCount, icon: Sparkles },
              { id: "Applied", label: "Đã nộp", count: applications.filter((a) => a.status === "Applied").length, icon: Clock },
              { id: "Offered", label: "Nhận offer", count: stats.offeredCount, icon: Award },
              { id: "Rejected", label: "Chưa phù hợp", count: stats.rejectedCount, icon: AlertCircle },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = selectedFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedFilter(tab.id as FilterStatus)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                    isActive
                      ? "bg-[#009951] text-white shadow-xs"
                      : "bg-white hover:bg-emerald-50/70 text-slate-700 hover:text-[#00875a] border border-slate-200/90 shadow-2xs"
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? "text-white" : "text-slate-500"}`} />
                  <span>{tab.label}</span>
                  <span
                    className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      isActive ? "bg-white/25 text-white" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <Link
            href="/jobs"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#00875a] hover:text-[#006b47] transition"
          >
            <span>Khám phá thêm việc làm</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* ========================================================================= */}
        {/* 4. APPLICATIONS LIST WITH RICH VISUAL CARDS & STEPPERS                    */}
        {/* ========================================================================= */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div key={i} className="h-44 bg-white rounded-3xl border border-slate-200 animate-pulse shadow-sm" />
            ))}
          </div>
        ) : filteredApplications.length === 0 ? (
          /* Empty State with Mascot */
          <div className="bg-white rounded-3xl border border-slate-200/90 p-10 text-center shadow-sm">
            <div className="relative w-24 h-24 mx-auto mb-3">
              <img
                src="/images/robot_mascot_application.webp"
                alt="JobMatch Mascot Empty"
                className="w-full h-full object-contain"
              />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              {selectedFilter === "all"
                ? "Bạn chưa có đơn ứng tuyển nào"
                : "Không có đơn ứng tuyển nào ở trạng thái này"}
            </h3>
            <p className="text-xs text-slate-500 mt-1 mb-5 max-w-md mx-auto leading-relaxed">
              Hãy ứng tuyển vào các vị trí hàng đầu từ FPT, Viettel, MoMo, Shopee để kích hoạt tiến trình xét duyệt tự động.
            </p>
            <Link
              href="/jobs"
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#009951] hover:bg-[#008043] text-white text-xs font-bold rounded-xl shadow-md transition cursor-pointer"
            >
              <span>Khám phá việc làm hot ngay</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {filteredApplications.map((app) => {
              const badge = getStatusBadge(app.status);
              const StatusIcon = badge.icon;
              const logoSrc = resolveCompanyLogo(app.company, undefined, app.companyLogo);
              const advice = getMascotAdvice(app);

              return (
                <div
                  key={app.id}
                  className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-7 shadow-xs hover:border-emerald-300 hover:shadow-md transition-all duration-300"
                >
                  {/* Top Header: Company Logo, Job Title, Badges, Match Score & Action */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100">
                    <div className="flex items-start gap-4">
                      {/* Company Logo Image with White Container */}
                      <div className="w-14 h-14 rounded-2xl bg-white border border-slate-200/90 shadow-2xs p-2 shrink-0 flex items-center justify-center overflow-hidden">
                        <img
                          src={logoSrc}
                          alt={app.company}
                          className="w-full h-full object-contain"
                          loading="lazy"
                        />
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base sm:text-lg font-black text-slate-900 hover:text-black transition">
                            {app.jobTitle}
                          </h2>
                          <span
                            className={`inline-flex items-center gap-1 px-3 py-0.5 rounded-full text-xs font-bold border ${badge.className}`}
                          >
                            <StatusIcon className="w-3.5 h-3.5" />
                            <span>{badge.label}</span>
                          </span>
                        </div>

                        <div className="flex items-center gap-2 mt-1 text-xs text-slate-600 font-semibold">
                          <span>{app.company}</span>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        </div>

                        <div className="flex items-center gap-3 mt-2 text-[11px] text-slate-400 flex-wrap">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-400" />
                            Đã nộp: <strong>{formatDate(app.appliedAt)}</strong>
                          </span>
                          <span>•</span>
                          <span className="flex items-center gap-1">
                            <FileText className="w-3 h-3 text-slate-400" />
                            CV: <strong className="text-slate-700">{app.cvTitle}</strong>
                          </span>
                          {app.isLocked ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200 shadow-2xs">
                              <Lock className="w-3 h-3 text-amber-600" />
                              Đã khóa xét duyệt
                            </span>
                          ) : app.status === "Applied" ? (
                            <button
                              type="button"
                              onClick={() => openChangeCvModal(app)}
                              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-zinc-900 bg-zinc-100 hover:bg-zinc-200 px-2.5 py-0.5 rounded-lg border border-zinc-300 transition cursor-pointer hover:shadow-xs active:scale-95"
                              title="Thay đổi bản CV đính kèm cho đơn này khi còn ở vòng nộp đơn"
                            >
                              <RefreshCw className="w-3 h-3 text-zinc-700" />
                              <span>Đổi CV</span>
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {/* Right Side: ATS Score & Practice CTA */}
                    <div className="flex items-center gap-3 self-start lg:self-center shrink-0 flex-wrap">
                      {/* ATS Match Gauge (Clickable to view detailed breakdown) */}
                      <button
                        type="button"
                        onClick={() => setInspectMatchApp(app)}
                        className="flex items-center gap-2.5 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200/80 hover:border-zinc-300 rounded-2xl px-3.5 py-2 transition cursor-pointer text-left group shadow-2xs"
                        title="Bấm để xem phân tích chi tiết độ tương thích của CV này"
                      >
                        <div className="w-9 h-9 rounded-xl bg-white shadow-2xs border border-zinc-200 flex items-center justify-center text-zinc-900 font-black text-sm group-hover:scale-105 transition">
                          {app.matchScore > 0 ? `${app.matchScore}%` : "—"}
                        </div>
                        <div className="text-left">
                          <span className="text-[10px] text-zinc-600 font-bold uppercase tracking-wider block">
                            Điểm so khớp ATS
                          </span>
                          <span className="text-[11px] font-bold text-zinc-800 flex items-center gap-1">
                            <Sparkles className="w-3 h-3 text-amber-500" />
                            <span>
                              {app.matchScore >= 90
                                ? "Rất tiềm năng"
                                : app.matchScore > 0
                                ? "Tương thích tốt"
                                : "Đang phân tích AI"}
                            </span>
                            <span className="text-[10px] text-zinc-500 underline ml-0.5 font-normal">Chi tiết</span>
                          </span>
                        </div>
                      </button>

                      {/* Mock Interview Button */}
                      <Link
                        href={`/interview/new?jobId=${app.jobId}`}
                        className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#009951] hover:bg-[#008043] text-white text-xs font-bold rounded-xl shadow-md transition cursor-pointer hover:scale-[1.02]"
                      >
                        <MessageSquareCode className="w-4 h-4" />
                        <span>Luyện phỏng vấn thử</span>
                      </Link>
                    </div>
                  </div>

                  {/* ========================================================================= */}
                  {/* ILLUSTRATED PROGRESS STEPPER (4 MILESTONES)                               */}
                  {/* ========================================================================= */}
                  <div className="py-5">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-700 mb-4 px-1">
                      <span className="flex items-center gap-1.5">
                        <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Tiến trình xét duyệt hồ sơ:</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleHistory(app.id)}
                        className="inline-flex items-center gap-1 text-slate-700 hover:text-[#00875a] text-[11px] font-semibold bg-slate-100 hover:bg-emerald-50 px-2.5 py-1 rounded-lg transition cursor-pointer"
                      >
                        <Clock className="w-3 h-3" />
                        <span>{openHistoryAppId === app.id ? "Ẩn lịch sử" : "Lịch sử trạng thái"}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-4 gap-2 sm:gap-3">
                      {[
                        { step: 1, label: "Đã nộp hồ sơ", icon: FileText, done: true, current: app.status === "Applied" },
                        { step: 2, label: "Sàng lọc AI & HR", icon: Sparkles, done: app.status !== "Applied", current: app.status === "Screening" },
                        { step: 3, label: "Mời phỏng vấn", icon: Calendar, done: app.status === "Interview" || app.status === "Offered", current: app.status === "Interview" },
                        { step: 4, label: app.status === "Rejected" ? "Chưa phù hợp" : "Nhận việc (Offer)", icon: app.status === "Rejected" ? AlertCircle : Award, done: app.status === "Offered" || app.status === "Rejected", current: app.status === "Offered" || app.status === "Rejected" },
                      ].map((s) => {
                        const StepIcon = s.icon;
                        const isDone = s.done;
                        const isCurrent = s.current;

                        return (
                          <div key={s.step} className="flex flex-col items-center text-center">
                            {/* Step Indicator Node */}
                            <div className="w-full flex items-center mb-2">
                              <div
                                className={`h-1.5 flex-1 rounded-full transition-all ${
                                  isCurrent
                                    ? "bg-[#009951] ring-2 ring-emerald-200"
                                    : isDone
                                    ? "bg-emerald-500"
                                    : "bg-slate-200"
                                }`}
                              />
                            </div>

                            {/* Node Icon & Label */}
                            <div className="flex items-center gap-1 mt-0.5">
                              <StepIcon
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isCurrent
                                    ? "text-[#00875a] font-bold"
                                    : isDone
                                    ? "text-emerald-600"
                                    : "text-slate-400"
                                }`}
                              />
                              <span
                                className={`text-[11px] sm:text-xs truncate ${
                                  isCurrent
                                    ? "text-[#00875a] font-black"
                                    : isDone
                                    ? "text-slate-800 font-bold"
                                    : "text-slate-400 font-medium"
                                }`}
                              >
                                {s.label}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Collapsible Real Status History Timeline */}
                    {openHistoryAppId === app.id && (
                      <div className="mt-4 pt-3 border-t border-slate-100 space-y-2 animate-in fade-in">
                        <p className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                          Nhật ký cập nhật trạng thái
                        </p>
                        {loadingHistoryId === app.id ? (
                          <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Đang tải lịch sử...</span>
                          </div>
                        ) : (historyByAppId[app.id] || []).length === 0 ? (
                          <p className="text-[11px] text-slate-400 italic">Chưa có lịch sử chuyển đổi trạng thái nào.</p>
                        ) : (
                          <div className="space-y-1.5">
                            {(historyByAppId[app.id] || []).map((item) => (
                              <div
                                key={item.id}
                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2"
                              >
                                <div>
                                  <span className="font-bold text-slate-900">
                                    {item.fromStatus ? `${item.fromStatus} → ${item.toStatus}` : item.toStatus}
                                  </span>
                                  {item.changedByName && (
                                    <span className="text-slate-500"> • {item.changedByName}</span>
                                  )}
                                  {item.note && <p className="text-slate-600 mt-0.5">{item.note}</p>}
                                </div>
                                <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                  {formatDate(item.createdAt)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* ========================================================================= */}
                  {/* AI MASCOT ADVICE & RECRUITER FEEDBACK BUBBLE                              */}
                  {/* ========================================================================= */}
                  <div className="mt-2 bg-zinc-50/80 rounded-2xl p-4 border border-zinc-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      {/* Mini AI Mascot Avatar */}
                      <div className="w-10 h-10 rounded-full bg-white border border-zinc-200 p-0.5 shrink-0 shadow-2xs overflow-hidden flex items-center justify-center">
                        <img
                          src="/images/robot_avatar_portrait.webp"
                          alt="AI Advisor"
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div>
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <Bot className="w-3.5 h-3.5 text-zinc-900" />
                          <span className="text-xs font-bold text-zinc-900">{advice.tag}</span>
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed font-normal">
                          {app.notes || advice.text}
                        </p>
                      </div>
                    </div>

                    <Link
                      href={advice.actionLink}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-zinc-100 text-zinc-900 border border-zinc-300 rounded-xl text-xs font-bold shadow-2xs transition shrink-0 self-end sm:self-center"
                    >
                      <span>{advice.actionText}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* CHANGE CV MODAL                                                           */}
      {/* ========================================================================= */}
      {changeCvApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 relative">
            <button
              onClick={() => !cvModalSubmitting && setChangeCvApp(null)}
              className="absolute top-5 right-5 p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition"
              disabled={cvModalSubmitting}
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-zinc-100 border border-zinc-200 flex items-center justify-center text-zinc-900">
                <RefreshCw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Cập nhật CV ứng tuyển</h3>
                <p className="text-xs text-slate-500 line-clamp-1">{changeCvApp.jobTitle}</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 mb-4 leading-relaxed">
              Bạn có thể đổi bản CV nộp cho vị trí này khi hồ sơ vẫn ở trạng thái <strong>Đã nộp</strong>. Khi chuyển sang xét duyệt, hồ sơ sẽ được khóa cố định.
            </p>

            {cvModalError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-xs text-red-700 font-medium">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{cvModalError}</span>
              </div>
            )}

            {cvModalSuccess && (
              <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2 text-xs text-emerald-700 font-medium">
                <Check className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{cvModalSuccess}</span>
              </div>
            )}

            {cvModalLoading ? (
              <div className="py-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-zinc-900" />
                <span>Đang tải danh sách CV của bạn...</span>
              </div>
            ) : candidateCvs.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                Bạn chưa có bản CV nào khác trong hệ thống. Hãy tạo hoặc tải lên CV mới trong mục Quản lý CV.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-56 overflow-y-auto mb-5 pr-1">
                {candidateCvs.map((cv) => {
                  const isCurrent = cv.id === changeCvApp.cvId;
                  const isSelected = cv.id === selectedCvId;

                  return (
                    <div
                      key={cv.id}
                      onClick={() => !cvModalSubmitting && setSelectedCvId(cv.id)}
                      className={`p-3 rounded-2xl border text-xs cursor-pointer transition flex items-center justify-between ${
                        isSelected
                          ? "border-zinc-900 bg-zinc-50 ring-1 ring-zinc-900"
                          : "border-slate-200 hover:border-zinc-300 bg-white"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className={`w-4 h-4 shrink-0 ${isSelected ? "text-zinc-900" : "text-slate-400"}`} />
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">{cv.title}</p>
                          <div className="flex items-center gap-1.5 text-[10px] text-slate-500 mt-0.5">
                            {isCurrent && (
                              <span className="px-1.5 py-0.2 bg-zinc-200 text-zinc-800 rounded font-semibold">
                                CV hiện tại
                              </span>
                            )}
                            {cv.isPrimary && (
                              <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-800 rounded font-semibold">
                                Mặc định
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                        isSelected ? "border-[#009951] bg-[#009951] text-white" : "border-slate-300"
                      }`}>
                        {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setChangeCvApp(null)}
                disabled={cvModalSubmitting}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmChangeCv}
                disabled={cvModalSubmitting || cvModalLoading || selectedCvId === changeCvApp.cvId}
                className="inline-flex items-center gap-2 px-5 py-2 bg-zinc-900 hover:bg-black text-white text-xs font-bold rounded-xl shadow-md transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {cvModalSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <span>Lưu thay đổi CV</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MATCH BREAKDOWN INSPECTION MODAL                                          */}
      {/* ========================================================================= */}
      {inspectMatchApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 relative max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setInspectMatchApp(null)}
              className="absolute top-5 right-5 p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Header */}
            <div className="flex items-start gap-3 mb-5 pr-8">
              <div className="w-10 h-10 rounded-2xl bg-zinc-900 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900">Chi tiết đối sánh hồ sơ AI</h3>
                <p className="text-xs text-slate-600 font-semibold truncate">{inspectMatchApp.jobTitle}</p>
                <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-1">
                  <span>{inspectMatchApp.company}</span>
                  <span>•</span>
                  <span className="flex items-center gap-1 truncate">
                    <FileText className="w-3 h-3 text-slate-400" />
                    <span className="font-medium text-slate-700">{inspectMatchApp.cvTitle}</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Explainable AI 5-Axis Radar and Skill Gap */}
            <div className="mb-4">
              <ExplainableAiRadar
                data={{
                  overallScore: inspectMatchApp.matchScore,
                  skillScore:
                    inspectMatchApp.skillScore !== undefined && inspectMatchApp.skillScore !== null
                      ? Math.round(Number(inspectMatchApp.skillScore) <= 1 ? Number(inspectMatchApp.skillScore) * 100 : Number(inspectMatchApp.skillScore))
                      : inspectMatchApp.matchScore,
                  experienceScore:
                    inspectMatchApp.experienceScore !== undefined && inspectMatchApp.experienceScore !== null
                      ? Math.round(Number(inspectMatchApp.experienceScore) <= 1 ? Number(inspectMatchApp.experienceScore) * 100 : Number(inspectMatchApp.experienceScore))
                      : inspectMatchApp.matchScore,
                  educationScore:
                    inspectMatchApp.educationScore !== undefined && inspectMatchApp.educationScore !== null
                      ? Math.round(Number(inspectMatchApp.educationScore) <= 1 ? Number(inspectMatchApp.educationScore) * 100 : Number(inspectMatchApp.educationScore))
                      : inspectMatchApp.matchScore,
                  semanticScore: inspectMatchApp.matchScore,
                  jobFitScore: inspectMatchApp.matchScore,
                  matchedSkills: inspectMatchApp.matchedSkills || [],
                  missingSkills: inspectMatchApp.missingSkills || [],
                  explanation:
                    inspectMatchApp.matchExplanation ||
                    (inspectMatchApp.matchScore > 0
                      ? "Hệ thống AI đã phân tích hồ sơ ứng viên bằng pgvector Cosine Similarity 768-chiều kết hợp chuẩn hóa năng lực ATS."
                      : "Hệ thống đang xử lý phân tích điểm tương thích AI cho hồ sơ của bạn."),
                  candidateName: "Hồ sơ của bạn",
                  jobTitle: inspectMatchApp.jobTitle,
                }}
                isVi={true}
              />
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setInspectMatchApp(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
              >
                Đóng
              </button>
              <Link
                href={`/interview/new?jobId=${inspectMatchApp.jobId}`}
                className="inline-flex items-center gap-2 px-4 py-2 bg-zinc-900 hover:bg-black text-white text-xs font-bold rounded-xl shadow-md transition"
              >
                <MessageSquareCode className="w-3.5 h-3.5" />
                <span>Luyện phỏng vấn thử</span>
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
