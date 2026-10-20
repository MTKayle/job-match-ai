"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { Application } from "@/types";
import { listCandidateApplicationsApi } from "@/lib/api/application";
import { adaptBackendApplication } from "@/lib/adapters/applicationAdapter";
import { getApplications } from "@/lib/api-mock";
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
  Filter
} from "lucide-react";

type FilterStatus = "all" | "Applied" | "Screening" | "Interview" | "Offered" | "Rejected";

export default function ApplicationsPage() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [isMockData, setIsMockData] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState<FilterStatus>("all");

  useEffect(() => {
    const fetchApps = async () => {
      setLoading(true);
      try {
        const pageRes = await listCandidateApplicationsApi({ size: 50 });
        if (pageRes && pageRes.content && pageRes.content.length > 0) {
          const adapted = pageRes.content.map((bApp) => adaptBackendApplication(bApp));
          setApplications(adapted);
          setIsMockData(false);
          setLoading(false);
          return;
        }
      } catch {
        // Fallback to mock
      }

      setIsMockData(true);
      const mockData = await getApplications("candidate");
      setApplications(mockData);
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
    const avgScore = total > 0 ? Math.round(applications.reduce((acc, a) => acc + (a.matchScore || 0), 0) / total) : 0;
    return { total, interviewCount, screeningCount, offeredCount, avgScore };
  }, [applications]);

  const getStatusBadge = (status: Application["status"]) => {
    switch (status) {
      case "Applied":
        return {
          label: "Đã nộp hồ sơ",
          className: "bg-emerald-50 text-emerald-800 border-emerald-200",
          icon: Clock,
          color: "emerald",
        };
      case "Screening":
        return {
          label: "Đang sàng lọc hồ sơ",
          className: "bg-amber-50 text-amber-800 border-amber-200",
          icon: Sparkles,
          color: "amber",
        };
      case "Interview":
        return {
          label: "Mời phỏng vấn",
          className: "bg-teal-50 text-teal-800 border-teal-200",
          icon: Calendar,
          color: "teal",
        };
      case "Offered":
        return {
          label: "Nhận Offer",
          className: "bg-emerald-100 text-emerald-900 border-emerald-300 font-bold",
          icon: CheckCircle2,
          color: "emerald",
        };
      case "Rejected":
        return {
          label: "Chưa phù hợp",
          className: "bg-slate-100 text-slate-600 border-slate-200",
          icon: AlertCircle,
          color: "slate",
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
          <Link href="/" className="hover:text-[#00b14f] transition">
            Trang chủ
          </Link>
          <span>›</span>
          <span className="hover:text-[#00b14f] transition cursor-pointer">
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
        <div className="relative bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-sm mb-8 overflow-hidden">
          {/* Subtle background ambient glow */}
          <div className="absolute top-0 right-0 w-80 h-80 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-64 h-64 rounded-full bg-teal-500/5 blur-2xl pointer-events-none" />

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
            {/* Left Column: Heading, Subtitle & Value Props */}
            <div className="max-w-3xl">
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Hệ sinh thái ứng tuyển AI 2026</span>
                </span>
                {isMockData && (
                  <span className="px-2 py-0.5 bg-red-600 text-white rounded-full text-[10px] font-black uppercase tracking-wider animate-pulse shadow-xs">
                    MOCK DEMO
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-black text-slate-900 tracking-tight leading-tight">
                Theo Dõi Đơn Ứng Tuyển{" "}
                <span className="text-[#00b14f]">Trực Quan & Tự Động</span>
              </h1>

              <p className="mt-2.5 text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl font-normal">
                Cập nhật tức thời tiến độ xử lý hồ sơ từ nhà tuyển dụng, nhận thông báo phỏng vấn thời gian thực và đồng hành cùng Linh vật AI tối ưu cơ hội nhận việc.
              </p>

              {/* Quick AI status pill */}
              <div className="mt-4 inline-flex items-center gap-2 px-3.5 py-1.5 bg-emerald-50/80 rounded-xl border border-emerald-200/80 text-xs text-emerald-900 font-medium">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600"></span>
                </span>
                <span>AI Agent đang đồng hành theo dõi tiến trình 24/7 giúp bạn</span>
              </div>
            </div>

            {/* Right Column: Cute 3D AI Robot Mascot Image (Tracking Checklist Pose with Hover Effect) */}
            <div className="shrink-0 flex items-center justify-center md:justify-end">
              <div className="relative group cursor-pointer">
                {/* Luminous aura on hover */}
                <div className="absolute -inset-3 bg-gradient-to-r from-emerald-400/30 to-teal-400/30 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-all duration-500 scale-90 group-hover:scale-110 pointer-events-none" />

                {/* Interactive Mascot Speech Bubble on Hover - auto-sized, no text overflow */}
                <div className="absolute -top-10 left-1/2 -translate-x-1/2 md:translate-x-0 md:left-auto md:right-0 w-max max-w-[calc(100vw-2.5rem)] px-4 py-2 bg-white/95 backdrop-blur-md rounded-2xl border border-emerald-300 shadow-xl flex items-center gap-2 text-xs font-bold text-slate-800 opacity-0 group-hover:opacity-100 translate-y-1.5 group-hover:translate-y-0 transition-all duration-300 pointer-events-none z-20 whitespace-nowrap">
                  <span className="text-emerald-600 text-sm shrink-0">📋</span>
                  <span>Mình đang theo dõi hồ sơ của bạn từng giờ nè!</span>
                  <span className="w-2.5 h-2.5 bg-white border-r border-b border-emerald-300 absolute -bottom-1.5 left-1/2 -translate-x-1/2 md:left-auto md:right-14 md:translate-x-0 rotate-45" />
                </div>

                <img
                  src="/images/robot_mascot_application.webp"
                  alt="JobMatch AI Applications Tracker Mascot"
                  className="w-32 h-32 sm:w-40 sm:h-40 object-contain drop-shadow-md select-none transition-all duration-300 group-hover:scale-110 group-hover:-translate-y-2 group-hover:rotate-1 group-hover:drop-shadow-xl"
                />

                {/* Subtitle pulse badge */}
                <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-0.5 rounded-full bg-white/95 border border-emerald-200/90 shadow-2xs text-[10px] font-bold text-emerald-800 flex items-center gap-1 group-hover:border-emerald-400 transition">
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
          <div className="p-4 sm:p-5 bg-white rounded-2xl border border-slate-200/80 shadow-2xs hover:border-emerald-300 transition">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Tổng đơn nộp</span>
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <FileText className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-black text-slate-900">{stats.total}</span>
              <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                100% hoạt động
              </span>
            </div>
          </div>

          {/* Card 2: Interview Invitations */}
          <div className="p-4 sm:p-5 bg-white rounded-2xl border border-slate-200/80 shadow-2xs hover:border-teal-300 transition">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Mời phỏng vấn</span>
              <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
                <Calendar className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-black text-teal-700">{stats.interviewCount}</span>
              <span className="text-[11px] font-semibold text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded">
                Cần phản hồi
              </span>
            </div>
          </div>

          {/* Card 3: In Screening */}
          <div className="p-4 sm:p-5 bg-white rounded-2xl border border-slate-200/80 shadow-2xs hover:border-amber-300 transition">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Đang sàng lọc</span>
              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-black text-amber-700">{stats.screeningCount}</span>
              <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                Xử lý 24-48h
              </span>
            </div>
          </div>

          {/* Card 4: Average Match Score */}
          <div className="p-4 sm:p-5 bg-white rounded-2xl border border-slate-200/80 shadow-2xs hover:border-emerald-300 transition">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Điểm Match TB</span>
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-amber-500" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-black text-[#009951]">{stats.avgScore}%</span>
              <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                Chuẩn ATS cao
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
                      : "bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/90 shadow-2xs"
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
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#009951] hover:text-[#008244] transition"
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
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#009951] hover:bg-[#008244] text-white text-xs font-bold rounded-xl shadow-md shadow-emerald-600/20 transition cursor-pointer"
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
                          <h2 className="text-base sm:text-lg font-black text-slate-900 hover:text-[#009951] transition">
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
                        </div>
                      </div>
                    </div>

                    {/* Right Side: ATS Score & Practice CTA */}
                    <div className="flex items-center gap-3 self-start lg:self-center shrink-0 flex-wrap">
                      {/* ATS Match Gauge */}
                      <div className="flex items-center gap-2.5 bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200/80 rounded-2xl px-3.5 py-2">
                        <div className="w-9 h-9 rounded-xl bg-white shadow-2xs border border-emerald-200 flex items-center justify-center text-[#009951] font-black text-sm">
                          {app.matchScore}%
                        </div>
                        <div className="text-left">
                          <span className="text-[10px] text-emerald-800 font-bold uppercase tracking-wider block">
                            Điểm so khớp ATS
                          </span>
                          <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                            <Sparkles className="w-3 h-3 text-amber-500" />
                            {app.matchScore >= 90 ? "Rất tiềm năng" : "Tương thích tốt"}
                          </span>
                        </div>
                      </div>

                      {/* Mock Interview Button */}
                      <Link
                        href={`/interview/new?jobId=${app.jobId}`}
                        className="inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-emerald-600 to-[#009951] hover:from-emerald-700 hover:to-[#008244] text-white text-xs font-bold rounded-xl shadow-md shadow-emerald-500/20 transition cursor-pointer hover:scale-[1.02]"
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
                      <span className="text-emerald-700 text-[11px] font-semibold bg-emerald-50 px-2 py-0.5 rounded-md">
                        Cập nhật tự động
                      </span>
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
                                    ? "bg-emerald-600 ring-2 ring-emerald-200"
                                    : isDone
                                    ? "bg-[#009951]"
                                    : "bg-slate-200"
                                }`}
                              />
                            </div>

                            {/* Node Icon & Label */}
                            <div className="flex items-center gap-1 mt-0.5">
                              <StepIcon
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isCurrent
                                    ? "text-emerald-700 font-bold"
                                    : isDone
                                    ? "text-emerald-600"
                                    : "text-slate-400"
                                }`}
                              />
                              <span
                                className={`text-[11px] sm:text-xs truncate ${
                                  isCurrent
                                    ? "text-emerald-800 font-black"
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
                  </div>

                  {/* ========================================================================= */}
                  {/* AI MASCOT ADVICE & RECRUITER FEEDBACK BUBBLE                              */}
                  {/* ========================================================================= */}
                  <div className="mt-2 bg-gradient-to-r from-emerald-50/70 via-teal-50/40 to-slate-50/60 rounded-2xl p-4 border border-emerald-200/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      {/* Mini AI Mascot Avatar */}
                      <div className="w-10 h-10 rounded-full bg-white border border-emerald-300 p-0.5 shrink-0 shadow-2xs overflow-hidden flex items-center justify-center">
                        <img
                          src="/images/robot_avatar_portrait.webp"
                          alt="AI Advisor"
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div>
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <Bot className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-xs font-bold text-emerald-900">{advice.tag}</span>
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed font-normal">
                          {app.notes || advice.text}
                        </p>
                      </div>
                    </div>

                    <Link
                      href={advice.actionLink}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-bold shadow-2xs transition shrink-0 self-end sm:self-center"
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
    </div>
  );
}
