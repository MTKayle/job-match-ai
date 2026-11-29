"use client";

import React, { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Building2,
  Clock,
  Coins,
  Cpu,
  FileText,
  RefreshCw,
  Server,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { AdminSkillMarket, AdminStats } from "@/types";
import { AdminSystemHealthResponse, getAdminSkillMarketApi } from "@/lib/api/admin";
import {
  AdminAiCostAnalyticsResponse,
  AdminRevenueAnalyticsResponse,
  DailyFinancialPoint,
  getAdminAiCostsApi,
  getAdminRevenueApi,
} from "@/lib/api/adminBilling";
import AdminInteractiveChart from "./AdminInteractiveChart";
import type { AdminTab } from "@/app/(admin)/admin/page";

interface AdminOverviewTabProps {
  isVi: boolean;
  stats: AdminStats | null;
  systemHealth: AdminSystemHealthResponse | null;
  checkingHealth: boolean;
  refreshKey?: number;
  onRefreshHealth: () => void;
  onNavigateTab: (tab: AdminTab, options?: { jobStatus?: string }) => void;
}

const formatVnd = (val: number) => `${Math.round(val).toLocaleString("vi-VN")} ₫`;

function formatActivityTime(timestamp: string, isVi: boolean): string {
  if (!timestamp) return "—";
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) return timestamp;
  return parsed.toLocaleString(isVi ? "vi-VN" : "en-US", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const PIPELINE_STAGES: Array<{
  key: string;
  labelVi: string;
  labelEn: string;
  barClass: string;
  pillClass: string;
}> = [
  { key: "APPLIED", labelVi: "Mới ứng tuyển", labelEn: "Applied", barClass: "bg-sky-500", pillClass: "bg-sky-50 text-sky-700 border-sky-200" },
  { key: "SCREENING", labelVi: "AI Sàng lọc", labelEn: "Screening", barClass: "bg-indigo-500", pillClass: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  { key: "SHORTLISTED", labelVi: "Vào vòng trong", labelEn: "Shortlisted", barClass: "bg-amber-500", pillClass: "bg-amber-50 text-amber-800 border-amber-200" },
  { key: "INTERVIEW", labelVi: "Phỏng vấn", labelEn: "Interview", barClass: "bg-violet-500", pillClass: "bg-violet-50 text-violet-700 border-violet-200" },
  { key: "ACCEPTED", labelVi: "Trúng tuyển", labelEn: "Accepted", barClass: "bg-emerald-500", pillClass: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  { key: "REJECTED", labelVi: "Từ chối", labelEn: "Rejected", barClass: "bg-slate-400", pillClass: "bg-slate-100 text-slate-600 border-slate-200" },
];

export default function AdminOverviewTab({
  isVi,
  stats,
  systemHealth,
  checkingHealth,
  refreshKey = 0,
  onRefreshHealth,
  onNavigateTab,
}: AdminOverviewTabProps) {
  const [revenue, setRevenue] = useState<AdminRevenueAnalyticsResponse | null>(null);
  const [aiCost, setAiCost] = useState<AdminAiCostAnalyticsResponse | null>(null);
  const [skills, setSkills] = useState<AdminSkillMarket[]>([]);
  const [loadingExtra, setLoadingExtra] = useState(true);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      setLoadingExtra(true);
      try {
        const [revRes, aiRes, skillRes] = await Promise.all([
          getAdminRevenueApi(30).catch(() => null),
          getAdminAiCostsApi(30).catch(() => null),
          getAdminSkillMarketApi().catch(() => []),
        ]);
        if (!active) return;
        setRevenue(revRes);
        setAiCost(aiRes);
        setSkills(Array.isArray(skillRes) ? skillRes : []);
      } finally {
        if (active) setLoadingExtra(false);
      }
    });

    return () => {
      active = false;
    };
  }, [refreshKey]);

  const downServices = (systemHealth?.services || []).filter((s) => s.status === "DOWN");
  const draftJobsCount = stats?.draftJobs ?? 0;
  const pendingOrdersCount = revenue?.totalPendingOrders ?? 0;
  const negativeMarginCount = aiCost?.negativeMarginUsersCount ?? 0;

  const totalUsers = Math.max(1, stats?.totalUsers ?? 0);
  const activeUserPct = stats ? Math.round((stats.activeUsers / totalUsers) * 100) : 100;

  const totalCvs = stats?.totalCvs ?? 0;
  const aiCompletedCvs = stats?.aiCompletedCvs ?? 0;
  const cvAiPct = totalCvs > 0 ? Math.round((aiCompletedCvs / totalCvs) * 100) : 0;

  const breakdown = stats?.applicationStatusBreakdown || {};
  const maxStageCount = Math.max(
    1,
    ...PIPELINE_STAGES.map((st) => Number(breakdown[st.key] ?? 0))
  );

  const topSkills = skills.slice(0, 7);
  const maxSkillMetric = Math.max(
    1,
    ...topSkills.flatMap((s) => [s.demandJobCount, s.supplyCandidateCount])
  );

  const dailyFinancialSeries: DailyFinancialPoint[] = revenue?.dailySeries ?? [];

  return (
    <div className="space-y-6">
      {/* Priority Action Alerts */}
      {(draftJobsCount > 0 || downServices.length > 0 || pendingOrdersCount > 0 || negativeMarginCount > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {draftJobsCount > 0 && (
            <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-xl bg-amber-500 text-slate-950 shrink-0">
                  <Briefcase className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-amber-950">
                    {isVi
                      ? `${draftJobsCount} tin tuyển dụng đang chờ duyệt (DRAFT)`
                      : `${draftJobsCount} job posting(s) awaiting review`}
                  </div>
                  <div className="text-[11px] text-amber-800 truncate">
                    {isVi
                      ? "Kiểm tra nội dung JD và duyệt xuất bản lên sàn việc làm."
                      : "Review JD content and publish or moderate drafts."}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab("jobs", { jobStatus: "DRAFT" })}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shrink-0 transition cursor-pointer whitespace-nowrap"
              >
                <span>{isVi ? "Kiểm duyệt" : "Review"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {downServices.length > 0 && (
            <div className="p-4 rounded-2xl bg-rose-50/90 border border-rose-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-xl bg-rose-600 text-white shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-rose-950">
                    {isVi
                      ? `${downServices.length} dịch vụ hạ tầng đang mất kết nối`
                      : `${downServices.length} infrastructure service(s) DOWN`}
                  </div>
                  <div className="text-[11px] text-rose-800 truncate">
                    {downServices.map((s) => s.name).join(", ")}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab("system")}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shrink-0 transition cursor-pointer whitespace-nowrap"
              >
                <span>{isVi ? "Kiểm tra" : "Inspect"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {negativeMarginCount > 0 && (
            <div className="p-4 rounded-2xl bg-rose-50/80 border border-rose-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-xl bg-rose-600 text-white shrink-0">
                  <Coins className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-rose-950">
                    {isVi
                      ? `${negativeMarginCount} tài khoản có chi phí AI vượt doanh thu`
                      : `${negativeMarginCount} account(s) burning negative AI margin`}
                  </div>
                  <div className="text-[11px] text-rose-800 truncate">
                    {isVi
                      ? "Kiểm tra người dùng tiêu thụ Gemini API vượt hạn mức gói."
                      : "Inspect users exceeding plan AI burn threshold."}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab("ai-cost")}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shrink-0 transition cursor-pointer whitespace-nowrap"
              >
                <span>{isVi ? "Xem chi phí" : "View burn"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {pendingOrdersCount > 0 && (
            <div className="p-4 rounded-2xl bg-sky-50/80 border border-sky-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-xl bg-sky-600 text-white shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-sky-950">
                    {isVi
                      ? `${pendingOrdersCount} đơn hàng PayOS đang chờ thanh toán`
                      : `${pendingOrdersCount} pending PayOS order(s)`}
                  </div>
                  <div className="text-[11px] text-sky-800 truncate">
                    {isVi
                      ? "Có thể đối soát trực tiếp với PayOS nếu webhook bị chậm."
                      : "Reconcile directly with PayOS if webhook is delayed."}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab("transactions")}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shrink-0 transition cursor-pointer whitespace-nowrap"
              >
                <span>{isVi ? "Đối soát" : "Reconcile"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* 6 Executive KPI Bento Cards (3x2 on xl) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {/* 1. Users */}
        <button
          type="button"
          onClick={() => onNavigateTab("users")}
          className="text-left bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-sm hover:border-emerald-300 transition cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {isVi ? "Tổng người dùng" : "Total Users"}
            </span>
            <div className="p-2.5 rounded-xl bg-sky-50 text-sky-600 group-hover:bg-sky-100 transition">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-2xl font-black text-slate-900 tabular-nums">
              {(stats?.totalUsers ?? 0).toLocaleString("vi-VN")}
            </div>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
              {activeUserPct}% {isVi ? "hoạt động" : "active"}
            </span>
          </div>
          <div className="mt-2.5 text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
            <span className="text-emerald-700 font-bold tabular-nums">
              {stats?.totalCandidates ?? stats?.candidateCount ?? 0} {isVi ? "Ứng viên" : "Candidates"}
            </span>
            <span>•</span>
            <span className="text-sky-700 font-bold tabular-nums">
              {stats?.totalRecruiters ?? stats?.recruiterCount ?? 0} {isVi ? "NTD" : "Recruiters"}
            </span>
            {(stats?.totalAdmins ?? 0) > 0 && (
              <>
                <span>•</span>
                <span className="text-slate-700 font-bold tabular-nums">
                  {stats?.totalAdmins} Admin
                </span>
              </>
            )}
            {(stats?.lockedUsers ?? 0) > 0 && (
              <>
                <span>•</span>
                <span className="text-rose-600 font-bold tabular-nums">
                  {stats?.lockedUsers} {isVi ? "Khóa" : "Locked"}
                </span>
              </>
            )}
          </div>
        </button>

        {/* 2. Jobs */}
        <button
          type="button"
          onClick={() => onNavigateTab("jobs")}
          className="text-left bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-sm hover:border-emerald-300 transition cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {isVi ? "Tin tuyển dụng" : "Job Postings"}
            </span>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-[#00875a] group-hover:bg-emerald-100 transition">
              <Briefcase className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-2xl font-black text-slate-900 tabular-nums">
              {(stats?.totalJobs ?? 0).toLocaleString("vi-VN")}
            </div>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
              {stats?.activeJobs ?? stats?.publishedJobs ?? 0} {isVi ? "đang mở" : "live"}
            </span>
          </div>
          <div className="mt-2.5 text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
            <span className="text-emerald-700 font-bold tabular-nums">
              {stats?.publishedJobs ?? 0} {isVi ? "Đang tuyển" : "Published"}
            </span>
            <span>•</span>
            <span className="text-amber-700 font-bold tabular-nums">
              {stats?.draftJobs ?? 0} {isVi ? "Nháp" : "Draft"}
            </span>
            <span>•</span>
            <span className="text-slate-600 font-semibold tabular-nums">
              {stats?.closedJobs ?? 0} {isVi ? "Đóng" : "Closed"}
            </span>
          </div>
        </button>

        {/* 3. Applications & AI Match Score */}
        <button
          type="button"
          onClick={() => onNavigateTab("jobs")}
          className="text-left bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-sm hover:border-emerald-300 transition cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {isVi ? "Ứng tuyển & AI Matching" : "Applications & AI Match"}
            </span>
            <div className="p-2.5 rounded-xl bg-violet-50 text-violet-600 group-hover:bg-violet-100 transition">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-2xl font-black text-slate-900 tabular-nums">
              {(stats?.totalApplications ?? 0).toLocaleString("vi-VN")}
            </div>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-violet-50 text-violet-700 border border-violet-200 tabular-nums">
              Match TB: {(stats?.averageMatchScore ?? 0).toFixed(1)}%
            </span>
          </div>
          <div className="mt-2.5 text-xs text-slate-500 flex items-center justify-between gap-2">
            <span>
              {isVi ? "Kho CV:" : "CVs:"}{" "}
              <strong className="text-slate-800 tabular-nums">{totalCvs}</strong>
            </span>
            <span className="text-emerald-700 font-semibold tabular-nums">
              {aiCompletedCvs}/{totalCvs} {isVi ? "AI đã phân tích" : "AI parsed"} ({cvAiPct}%)
            </span>
          </div>
        </button>

        {/* 4. Partner Companies */}
        <button
          type="button"
          onClick={() => onNavigateTab("companies")}
          className="text-left bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-sm hover:border-emerald-300 transition cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {isVi ? "Doanh nghiệp đối tác" : "Partner Companies"}
            </span>
            <div className="p-2.5 rounded-xl bg-teal-50 text-teal-700 group-hover:bg-teal-100 transition">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-2xl font-black text-slate-900 tabular-nums">
              {(stats?.totalCompanies ?? 0).toLocaleString("vi-VN")}
            </div>
            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
              {stats?.totalRecruiters ?? 0} {isVi ? "NTD" : "recruiters"}
            </span>
          </div>
          <div className="mt-2.5 text-xs text-slate-500">
            {isVi
              ? `${stats?.activeJobs ?? stats?.publishedJobs ?? 0} vị trí đang mở tuyển công khai`
              : `${stats?.activeJobs ?? stats?.publishedJobs ?? 0} active public listings`}
          </div>
        </button>

        {/* 5. 30-day Revenue & Net Margin */}
        <button
          type="button"
          onClick={() => onNavigateTab("revenue")}
          className="text-left bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-sm hover:border-emerald-300 transition cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {isVi ? "Doanh thu (30 ngày)" : "30d Revenue"}
            </span>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-[#00875a] group-hover:bg-emerald-100 transition">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-2xl font-black text-slate-900 tabular-nums">
              {loadingExtra && !revenue ? "—" : formatVnd(revenue?.totalRevenueVnd ?? 0)}
            </div>
            {revenue && (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
                {revenue.totalPaidOrders} {isVi ? "đơn PAID" : "paid"}
              </span>
            )}
          </div>
          <div className="mt-2.5 text-xs text-slate-500 flex items-center justify-between gap-2">
            <span>
              {isVi ? "Biên ròng:" : "Net:"}{" "}
              <strong
                className={`tabular-nums ${
                  (revenue?.netMarginVnd ?? 0) >= 0 ? "text-emerald-700" : "text-rose-600"
                }`}
              >
                {revenue ? formatVnd(revenue.netMarginVnd) : "—"}
              </strong>
            </span>
            {revenue && (
              <span className="font-mono font-semibold text-slate-600">
                {revenue.grossMarginPct}%
              </span>
            )}
          </div>
        </button>

        {/* 6. 30-day Gemini AI Burn */}
        <button
          type="button"
          onClick={() => onNavigateTab("ai-cost")}
          className="text-left bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-sm hover:border-emerald-300 transition cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {isVi ? "Chi phí AI Gemini (30 ngày)" : "30d Gemini AI Cost"}
            </span>
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-700 group-hover:bg-amber-100 transition">
              <Cpu className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-2xl font-black text-slate-900 tabular-nums">
              {loadingExtra && !aiCost ? "—" : formatVnd(aiCost?.totalCostVnd ?? 0)}
            </div>
            {aiCost && (
              <span className="text-[11px] font-mono font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                ${aiCost.totalCostUsd.toFixed(4)}
              </span>
            )}
          </div>
          <div className="mt-2.5 text-xs text-slate-500 flex items-center justify-between gap-2 tabular-nums">
            <span>
              {aiCost ? `${aiCost.totalTokens.toLocaleString("vi-VN")} tokens` : "—"}
            </span>
            <span>
              {aiCost ? `${aiCost.totalRequests.toLocaleString("vi-VN")} logs` : ""}
            </span>
          </div>
        </button>
      </div>

      {/* Middle Tier: Financial Pulse Chart + Recruitment Funnel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7">
          <AdminInteractiveChart<DailyFinancialPoint>
            title={isVi ? "Nhịp độ Doanh thu vs Chi phí AI (30 ngày)" : "Revenue vs AI Cost Pulse (30d)"}
            subtitle={
              isVi
                ? "Đối chiếu tiền về PayOS và chi phí gọi Gemini hàng ngày • Di chuột để xem chi tiết"
                : "Daily PayOS revenue vs Gemini AI spend • Hover to inspect"
            }
            emptyText={isVi ? "Chưa có dữ liệu tài chính 30 ngày qua" : "No financial data in last 30 days"}
            data={dailyFinancialSeries}
            getDateLabel={(pt) => pt.date}
            defaultMode="bar"
            isVi={isVi}
            height={210}
            ariaLabel={isVi ? "Biểu đồ doanh thu và chi phí AI 30 ngày" : "30-day revenue vs AI cost chart"}
            formatYAxis={(val) => {
              if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
              if (val >= 1000) return `${Math.round(val / 1000)}k`;
              return `${Math.round(val)}₫`;
            }}
            series={[
              {
                key: "revenue",
                label: isVi ? "Doanh thu (₫)" : "Revenue",
                color: "#00875a",
                gradientTo: "#059669",
                getValue: (pt) => pt.revenueVnd,
                formatValue: (val) => formatVnd(val),
                getSubtext: (pt) => `${pt.paidOrders} ${isVi ? "đơn PAID" : "paid"}`,
              },
              {
                key: "aiCost",
                label: isVi ? "Chi phí AI (₫)" : "AI Cost",
                color: "#f59e0b",
                gradientTo: "#d97706",
                getValue: (pt) => pt.aiCostVnd,
                formatValue: (val) => formatVnd(val),
                getSubtext: (pt) => `${pt.aiCalls} ${isVi ? "lượt AI" : "AI calls"}`,
              },
            ]}
            getTooltipFooter={(pt) => {
              const net = pt.revenueVnd - pt.aiCostVnd;
              return `${isVi ? "Biên ròng trong ngày:" : "Daily net:"} ${net >= 0 ? "+" : ""}${formatVnd(net)}`;
            }}
          />
        </div>

        {/* Recruitment Funnel & AI Matching Quality */}
        <div className="xl:col-span-5 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {isVi ? "Phễu Trạng thái Ứng tuyển" : "Application Pipeline Funnel"}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isVi
                    ? `Phân bổ ${stats?.totalApplications ?? 0} hồ sơ theo từng giai đoạn`
                    : `Distribution across ${stats?.totalApplications ?? 0} applications`}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 tabular-nums shrink-0">
                Match TB: {(stats?.averageMatchScore ?? 0).toFixed(1)}%
              </span>
            </div>

            <div className="space-y-3">
              {PIPELINE_STAGES.map((stage) => {
                const count = Number(breakdown[stage.key] ?? 0);
                const totalApps = Math.max(1, stats?.totalApplications ?? 0);
                const pctOfTotal = stats?.totalApplications ? Math.round((count / totalApps) * 100) : 0;
                const barWidth = count > 0 ? Math.max(6, Math.round((count / maxStageCount) * 100)) : 0;
                return (
                  <div key={stage.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">
                        {isVi ? stage.labelVi : stage.labelEn}
                      </span>
                      <div className="flex items-center gap-2 tabular-nums">
                        <span className="font-bold text-slate-900">{count}</span>
                        <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full border ${stage.pillClass}`}>
                          {pctOfTotal}%
                        </span>
                      </div>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${stage.barClass} transition-all duration-300`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>
              {isVi ? "Tỷ lệ CV hoàn tất bóc tách AI" : "CV AI parsing completion"}
            </span>
            <span className="font-bold text-slate-900 tabular-nums">
              {aiCompletedCvs} / {totalCvs} ({cvAiPct}%)
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Operational Intelligence Trio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Top Skill Market Demand vs Supply */}
        <div className="lg:col-span-5 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#00875a]" />
                <span>{isVi ? "Cung – Cầu Kỹ năng Thị trường" : "Skill Market Demand vs Supply"}</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isVi ? "Top kỹ năng được JD yêu cầu so với hồ sơ ứng viên" : "Top job skill demands vs candidate supply"}
              </p>
            </div>
          </div>

          {topSkills.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              {isVi ? "Chưa có dữ liệu phân tích kỹ năng." : "No skill market data available."}
            </div>
          ) : (
            <div className="space-y-3">
              {topSkills.map((sk) => {
                const demandW = sk.demandJobCount > 0 ? Math.max(8, Math.round((sk.demandJobCount / maxSkillMetric) * 100)) : 0;
                const supplyW = sk.supplyCandidateCount > 0 ? Math.max(8, Math.round((sk.supplyCandidateCount / maxSkillMetric) * 100)) : 0;
                return (
                  <div key={sk.skillName} className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-100">
                    <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-bold text-slate-900 truncate">{sk.skillName}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-white border border-slate-200 text-slate-500 shrink-0">
                          {sk.category}
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold text-slate-600 tabular-nums shrink-0">
                        {isVi ? `Cầu ${sk.demandJobCount} • Cung ${sk.supplyCandidateCount}` : `${sk.demandJobCount} jobs • ${sk.supplyCandidateCount} cand`}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="h-1.5 rounded-full bg-slate-200/70 overflow-hidden">
                        <div className="h-full rounded-full bg-[#00875a]" style={{ width: `${demandW}%` }} />
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200/70 overflow-hidden">
                        <div className="h-full rounded-full bg-sky-500" style={{ width: `${supplyW}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })}
              <div className="flex items-center gap-4 pt-1 text-[11px] text-slate-500 font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2 rounded-xs bg-[#00875a]" />
                  {isVi ? "Nhu cầu từ JD" : "Job demand"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2 rounded-xs bg-sky-500" />
                  {isVi ? "Ứng viên có kỹ năng" : "Candidate supply"}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Multi-source System Activity Feed */}
        <div className="lg:col-span-4 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#00875a]" />
              <h3 className="font-bold text-slate-900 text-sm">
                {isVi ? "Nhật ký Hoạt động Mới nhất" : "Recent Activity Feed"}
              </h3>
            </div>
            <span className="text-[11px] text-slate-400 font-mono">
              {isVi ? "Live DB" : "Live"}
            </span>
          </div>

          <div className="space-y-2.5">
            {(stats?.recentActivities || []).length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs">
                {isVi ? "Chưa có hoạt động mới nào." : "No recent activity."}
              </div>
            ) : (
              (stats?.recentActivities || []).map((act) => {
                const typeUpper = (act.type || "").toUpperCase();
                return (
                  <div
                    key={act.id}
                    className="p-3 rounded-xl bg-slate-50/80 hover:bg-slate-100/70 transition border border-slate-100 flex items-start gap-3"
                  >
                    <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0 mt-0.5">
                      {typeUpper === "APPLICATION" ? (
                        <FileText className="w-4 h-4 text-violet-600" />
                      ) : typeUpper === "JOB" ? (
                        <Briefcase className="w-4 h-4 text-[#00875a]" />
                      ) : (
                        <Users className="w-4 h-4 text-sky-600" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-bold text-slate-900 truncate">{act.title}</h4>
                        <span className="text-[10px] text-slate-400 font-mono tabular-nums shrink-0">
                          {formatActivityTime(act.timestamp, isVi)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5 truncate">{act.description}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Live Services Health */}
        <div className="lg:col-span-3 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-[#00875a]" />
                <h3 className="font-bold text-slate-900 text-sm">
                  {isVi ? "Cụm Dịch vụ" : "Service Health"}
                </h3>
              </div>
              <button
                type="button"
                onClick={onRefreshHealth}
                disabled={checkingHealth}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition cursor-pointer disabled:opacity-50"
                title={isVi ? "Kiểm tra lại kết nối" : "Re-probe services"}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingHealth ? "animate-spin text-[#00875a]" : ""}`} />
              </button>
            </div>

            <div className="space-y-2">
              {(systemHealth?.services || []).length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-500 text-center">
                  {isVi ? "Đang kiểm tra trạng thái..." : "Probing services..."}
                </div>
              ) : (
                systemHealth!.services.map((svc) => {
                  const isUp = svc.status === "UP";
                  return (
                    <div
                      key={svc.key}
                      className="px-3 py-2.5 rounded-xl bg-slate-50/80 border border-slate-100 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            isUp ? "bg-emerald-500" : "bg-rose-500"
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 truncate">{svc.name}</div>
                          <div className="text-[10px] text-slate-400 font-mono">:{svc.port}</div>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border shrink-0 tabular-nums ${
                          isUp
                            ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                            : "text-rose-700 bg-rose-50 border-rose-200"
                        }`}
                      >
                        {svc.status} {svc.latencyMs}ms
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab("system")}
            className="mt-4 w-full py-2 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 transition flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>{isVi ? "Xem chi tiết hạ tầng" : "Inspect Infrastructure"}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
