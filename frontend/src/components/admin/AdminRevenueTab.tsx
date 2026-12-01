"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import {
  TrendingUp,
  Wallet,
  Cpu,
  CreditCard,
  Users,
  RefreshCw,
  Download,
  AlertTriangle,
  CheckCircle2,
  Clock,
  XCircle,
  PieChart,
} from "lucide-react";
import {
  AdminRevenueAnalyticsResponse,
  DailyFinancialPoint,
  getAdminRevenueApi,
} from "@/lib/api/adminBilling";
import AdminInteractiveChart from "./AdminInteractiveChart";
import { AdminUserAvatar } from "./AdminAvatar";

interface AdminRevenueTabProps {
  isVi: boolean;
  onNotify?: (msg: { type: "success" | "error"; text: string }) => void;
}

const PLAN_COLORS = ["#059669", "#f59e0b", "#2563eb", "#7c3aed", "#ec4899", "#0891b2"];

const formatVnd = (val: number) => `${Math.round(val).toLocaleString("vi-VN")} ₫`;

export default function AdminRevenueTab({ isVi, onNotify }: AdminRevenueTabProps) {
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<AdminRevenueAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [hoveredPlanId, setHoveredPlanId] = useState<string | null>(null);
  const onNotifyRef = useRef(onNotify);
  useEffect(() => {
    onNotifyRef.current = onNotify;
  }, [onNotify]);

  const loadData = useCallback(async (range: number) => {
    setLoading(true);
    try {
      const res = await getAdminRevenueApi(range);
      setData(res);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load revenue analytics";
      onNotifyRef.current?.({ type: "error", text: message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) {
        return loadData(days);
      }
      return undefined;
    });
    return () => {
      active = false;
    };
  }, [days, loadData]);

  const exportCsv = () => {
    if (!data) return;
    const rows = [
      ["Date", "Revenue (VND)", "AI Cost (VND)", "Paid Orders", "AI Calls"].join(","),
      ...data.dailySeries.map((d) =>
        [d.date, d.revenueVnd, d.aiCostVnd, d.paidOrders, d.aiCalls].join(",")
      ),
    ];
    const blob = new Blob(["\uFEFF" + rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `jobmatch-revenue-${days === 0 ? "all" : `${days}d`}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const series: DailyFinancialPoint[] = data?.dailySeries ?? [];

  const activePlans = (data?.planBreakdown ?? []).filter((p) => p.revenueVnd > 0 || p.activeSubscribers > 0);
  const totalShareBase = Math.max(1, data?.totalRevenueVnd ?? 0);
  const hoveredPlan = activePlans.find((p) => p.planId === hoveredPlanId) ?? null;

  const donutRadius = 46;
  const donutCirc = 2 * Math.PI * donutRadius;
  const donutSegments = activePlans.reduce<
    Array<{
      plan: (typeof activePlans)[number];
      color: string;
      dashLen: number;
      dashOffset: number;
    }>
  >((acc, plan, idx) => {
    const prevSum = acc.reduce((sum, item) => sum + item.dashLen, 0);
    const share = plan.revenueVnd > 0 ? plan.revenueVnd / totalShareBase : 0;
    const dashLen = share * donutCirc;
    acc.push({
      plan,
      color: PLAN_COLORS[idx % PLAN_COLORS.length],
      dashLen,
      dashOffset: -prevSum,
    });
    return acc;
  }, []);

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">
            {isVi ? "Phân tích Doanh thu & Biên lợi nhuận" : "Revenue & Margin Analytics"}
          </h2>
          <p className="text-xs text-slate-500">
            {isVi
              ? `Đối chiếu doanh thu PayOS thực tế với chi phí vận hành Gemini AI (1 USD = ${(data?.usdToVndRate ?? 25400).toLocaleString("vi-VN")} ₫)`
              : `PayOS settled revenue vs Gemini AI cost (1 USD = ${(data?.usdToVndRate ?? 25400).toLocaleString("vi-VN")} ₫)`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            {[
              { label: isVi ? "7 ngày" : "7d", value: 7 },
              { label: isVi ? "30 ngày" : "30d", value: 30 },
              { label: isVi ? "90 ngày" : "90d", value: 90 },
              { label: isVi ? "Tất cả" : "All", value: 0 },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDays(opt.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  days === opt.value
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => loadData(days)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>{isVi ? "Làm mới" : "Refresh"}</span>
          </button>

          <button
            type="button"
            onClick={exportCsv}
            disabled={!data || series.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#00875a] hover:bg-[#00704a] text-xs font-bold text-white transition disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isVi ? "Xuất CSV" : "Export CSV"}</span>
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-3xl p-5 border border-zinc-200/90 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500">
            <span>{isVi ? "TỔNG DOANH THU (PAID)" : "TOTAL REVENUE (PAID)"}</span>
            <span className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-black text-zinc-900">
            {formatVnd(data?.totalRevenueVnd ?? 0)}
          </div>
          <div className="mt-1.5 text-xs text-zinc-500 flex items-center gap-2">
            <span className="font-bold text-emerald-700">{data?.totalPaidOrders ?? 0}</span>
            <span>{isVi ? "đơn thành công" : "paid orders"}</span>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-zinc-200/90 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500">
            <span>{isVi ? "BIÊN LỢI NHUẬN RÒNG" : "NET MARGIN (REV - AI)"}</span>
            <span
              className={`p-2 rounded-xl ${
                (data?.netMarginVnd ?? 0) >= 0
                  ? "bg-blue-50 text-blue-700"
                  : "bg-rose-50 text-rose-700"
              }`}
            >
              {(data?.netMarginVnd ?? 0) >= 0 ? (
                <TrendingUp className="w-4 h-4" />
              ) : (
                <AlertTriangle className="w-4 h-4" />
              )}
            </span>
          </div>
          <div
            className={`mt-2 text-2xl font-black ${
              (data?.netMarginVnd ?? 0) >= 0 ? "text-zinc-900" : "text-rose-600"
            }`}
          >
            {formatVnd(data?.netMarginVnd ?? 0)}
          </div>
          <div className="mt-1.5 text-xs text-zinc-500 flex items-center justify-between">
            <span>
              {isVi ? "Biên gộp:" : "Margin:"}{" "}
              <strong className="text-zinc-800">{data?.grossMarginPct ?? 0}%</strong>
            </span>
            <span className="text-amber-700 font-semibold">
              AI: {formatVnd(data?.totalAiCostVnd ?? 0)}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-zinc-200/90 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500">
            <span>{isVi ? "CHUYỂN ĐỔI & ARPU" : "CONVERSION & ARPU"}</span>
            <span className="p-2 rounded-xl bg-amber-50 text-amber-700">
              <CreditCard className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-black text-zinc-900">
            {data?.conversionRatePct ?? 0}%
          </div>
          <div className="mt-1.5 text-xs text-zinc-500">
            ARPU:{" "}
            <strong className="text-zinc-800">{formatVnd(data?.arpuVnd ?? 0)}</strong> /{" "}
            {data?.payingUsersCount ?? 0} {isVi ? "khách trả phí" : "paying users"}
          </div>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-zinc-200/90 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500">
            <span>{isVi ? "GÓI ĐANG HOẠT ĐỘNG" : "ACTIVE PAID SUBS"}</span>
            <span className="p-2 rounded-xl bg-purple-50 text-purple-700">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-black text-zinc-900">
            {data?.activePaidSubscriptions ?? 0}
          </div>
          <div className="mt-1.5 text-xs text-zinc-500">
            MRR:{" "}
            <strong className="text-zinc-800">{formatVnd(data?.mrrEstimateVnd ?? 0)}</strong>
            /{isVi ? "tháng" : "mo"}
          </div>
        </div>
      </div>

      {/* Order Status Mini Bar */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl px-4 py-3 flex items-center gap-3">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <div className="text-xs">
            <div className="text-emerald-800 font-bold">{data?.totalPaidOrders ?? 0} PAID</div>
            <div className="text-emerald-600">{isVi ? "Đã kích hoạt gói" : "Activated"}</div>
          </div>
        </div>
        <div className="bg-amber-50/70 border border-amber-200 rounded-2xl px-4 py-3 flex items-center gap-3">
          <Clock className="w-4 h-4 text-amber-600 shrink-0" />
          <div className="text-xs">
            <div className="text-amber-800 font-bold">{data?.totalPendingOrders ?? 0} PENDING</div>
            <div className="text-amber-600">{isVi ? "Đang chờ thanh toán" : "Awaiting PayOS"}</div>
          </div>
        </div>
        <div className="bg-zinc-100 border border-zinc-200 rounded-2xl px-4 py-3 flex items-center gap-3">
          <XCircle className="w-4 h-4 text-zinc-500 shrink-0" />
          <div className="text-xs">
            <div className="text-zinc-800 font-bold">
              {data?.totalCancelledOrExpiredOrders ?? 0} CANCELLED / EXPIRED
            </div>
            <div className="text-zinc-500">{isVi ? "Hủy hoặc quá hạn" : "Abandoned"}</div>
          </div>
        </div>
        <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl px-4 py-3 flex items-center gap-3">
          <Cpu className="w-4 h-4 text-indigo-600 shrink-0" />
          <div className="text-xs">
            <div className="text-indigo-900 font-bold">
              ${(data?.totalAiCostUsd ?? 0).toFixed(4)} USD
            </div>
            <div className="text-indigo-700">{isVi ? "Tổng chi phí Gemini kỳ này" : "Gemini burn in period"}</div>
          </div>
        </div>
      </div>

      {/* Main Chart + Plan Donut */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Daily Revenue vs AI Cost Interactive Chart */}
        <div className="xl:col-span-2">
          <AdminInteractiveChart<DailyFinancialPoint>
            title={isVi ? "Biểu đồ Doanh thu vs Chi phí AI theo ngày" : "Daily Revenue vs AI Cost"}
            subtitle={
              isVi
                ? "Chuyển đổi linh hoạt giữa biểu đồ Cột & Đường • Di chuột vào từng điểm để xem chi tiết"
                : "Switch between Bar & Line views • Hover points to inspect daily financial figures"
            }
            emptyText={isVi ? "Chưa có dữ liệu tài chính trong khoảng thời gian này" : "No financial data"}
            data={series}
            getDateLabel={(pt) => pt.date}
            defaultMode="bar"
            isVi={isVi}
            ariaLabel={isVi ? "Biểu đồ doanh thu và chi phí AI theo ngày" : "Daily revenue vs AI cost chart"}
            formatYAxis={(val) => {
              if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
              if (val >= 1000) return `${Math.round(val / 1000)}k`;
              return `${Math.round(val)}₫`;
            }}
            series={[
              {
                key: "revenue",
                label: isVi ? "Doanh thu (₫)" : "Revenue",
                color: "#10b981",
                gradientTo: "#059669",
                getValue: (pt) => pt.revenueVnd,
                formatValue: (val) => formatVnd(val),
                getSubtext: (pt) => `${pt.paidOrders} ${isVi ? "đơn PAID" : "paid orders"}`,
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
              const prefix = net >= 0 ? "+" : "";
              return `${isVi ? "Biên ròng trong ngày:" : "Daily net margin:"} ${prefix}${formatVnd(net)}`;
            }}
          />
        </div>

        {/* Plan Revenue Breakdown Interactive Donut + List */}
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-zinc-200/90 shadow-2xs flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-extrabold text-zinc-900">
                {isVi ? "Cơ cấu Doanh thu theo Gói" : "Revenue by Plan"}
              </h3>
              <p className="text-xs text-zinc-500">
                {isVi ? "Di chuột vào biểu đồ tròn hoặc thẻ gói" : "Hover donut or cards to inspect share"}
              </p>
            </div>
            <PieChart className="w-4 h-4 text-zinc-400" />
          </div>

          {activePlans.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-zinc-400 py-8">
              {isVi ? "Chưa phát sinh giao dịch gói trả phí" : "No paid plan orders yet"}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Interactive SVG Donut Chart */}
              <div className="relative flex items-center justify-center py-1">
                <svg
                  viewBox="0 0 132 132"
                  className="w-40 h-40 overflow-visible select-none"
                  role="img"
                  aria-label={isVi ? "Biểu đồ tròn cơ cấu doanh thu theo gói" : "Revenue share by plan donut chart"}
                >
                  <circle
                    cx="66"
                    cy="66"
                    r={donutRadius}
                    fill="none"
                    stroke="#f4f4f5"
                    strokeWidth="14"
                  />
                  {donutSegments.map(({ plan, color, dashLen, dashOffset }) => {
                    if (dashLen <= 0) return null;
                    const isFocused = hoveredPlanId === plan.planId;
                    const isDimmed = hoveredPlanId !== null && !isFocused;
                    return (
                      <circle
                        key={plan.planId}
                        cx="66"
                        cy="66"
                        r={donutRadius}
                        fill="none"
                        stroke={color}
                        strokeWidth={isFocused ? 18 : 14}
                        strokeDasharray={`${Math.max(2, dashLen)} ${donutCirc}`}
                        strokeDashoffset={dashOffset}
                        transform="rotate(-90 66 66)"
                        className="cursor-pointer transition-all duration-200 ease-out"
                        style={{ opacity: isDimmed ? 0.38 : 1 }}
                        tabIndex={0}
                        onMouseEnter={() => setHoveredPlanId(plan.planId)}
                        onMouseLeave={() => setHoveredPlanId(null)}
                        onFocus={() => setHoveredPlanId(plan.planId)}
                        onBlur={() => setHoveredPlanId(null)}
                      />
                    );
                  })}
                </svg>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-8">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 truncate max-w-[92px]">
                    {hoveredPlan ? hoveredPlan.planName : isVi ? "Tổng gói" : "All Plans"}
                  </span>
                  <span className="text-sm font-black text-zinc-900 leading-tight mt-0.5">
                    {hoveredPlan ? `${hoveredPlan.revenueSharePct}%` : formatVnd(data?.totalRevenueVnd ?? 0)}
                  </span>
                  <span className="text-[10px] font-semibold text-emerald-700 mt-0.5">
                    {hoveredPlan
                      ? formatVnd(hoveredPlan.revenueVnd)
                      : `${data?.totalPaidOrders ?? 0} ${isVi ? "đơn" : "orders"}`}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                {(data?.planBreakdown ?? []).map((plan, idx) => {
                  const isActive = hoveredPlanId === plan.planId;
                  return (
                    <div
                      key={plan.planId}
                      onMouseEnter={() => setHoveredPlanId(plan.planId)}
                      onMouseLeave={() => setHoveredPlanId(null)}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-2 transition-all duration-150 cursor-pointer ${
                        isActive
                          ? "border-emerald-300 bg-emerald-50/50 shadow-xs scale-[1.01]"
                          : "border-zinc-100 bg-zinc-50/70 hover:bg-zinc-100/70"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: PLAN_COLORS[idx % PLAN_COLORS.length] }}
                          />
                          <span className="text-xs font-bold text-zinc-900 truncate">
                            {plan.planName}
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-500 mt-0.5 pl-4">
                          {plan.targetRole} • {plan.paidOrders} {isVi ? "đơn" : "orders"} •{" "}
                          {plan.activeSubscribers} active
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-black text-zinc-900">
                          {formatVnd(plan.revenueVnd)}
                        </div>
                        <div className="text-[11px] font-semibold text-emerald-700">
                          {plan.revenueSharePct}%
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Top Spenders Table */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-zinc-200/90 shadow-2xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 id="top-spenders-caption" className="text-sm font-extrabold text-zinc-900">
              {isVi
                ? "Top Khách hàng đóng góp doanh thu & Giá trị ròng (LTV - AI Cost)"
                : "Top Paying Users & Net Contribution"}
            </h3>
            <p className="text-xs text-zinc-500">
              {isVi
                ? "Theo dõi khách hàng mua gói và mức độ tiêu thụ AI thực tế của từng tài khoản"
                : "Customer payments compared directly against their AI usage burn"}
            </p>
          </div>
        </div>

        {(data?.topSpenders ?? []).length === 0 ? (
          <div className="py-10 text-center text-xs text-zinc-400">
            {isVi ? "Chưa có khách hàng thanh toán trong kỳ này" : "No paying users in selected period"}
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="top-spenders-caption"
            className="admin-table-wrapper rounded-2xl border border-zinc-200"
          >
            <table className="admin-responsive-table text-left text-xs">
              <caption className="sr-only">
                {isVi ? "Top Khách hàng đóng góp doanh thu và giá trị ròng" : "Top Paying Users"}
              </caption>
              <thead className="bg-zinc-50 text-[11px] font-bold uppercase tracking-wider text-zinc-500 border-b border-zinc-200">
                <tr>
                  <th scope="col" className="px-4 py-3">{isVi ? "Người dùng" : "User"}</th>
                  <th scope="col" className="px-4 py-3">{isVi ? "Vai trò" : "Role"}</th>
                  <th scope="col" className="px-4 py-3">{isVi ? "Gói hiện tại" : "Current Plan"}</th>
                  <th scope="col" className="px-4 py-3 text-right">{isVi ? "Số đơn" : "Orders"}</th>
                  <th scope="col" className="px-4 py-3 text-right">{isVi ? "Đã thanh toán" : "Total Paid"}</th>
                  <th scope="col" className="px-4 py-3 text-right">{isVi ? "Chi phí AI" : "AI Cost"}</th>
                  <th scope="col" className="px-4 py-3 text-right">{isVi ? "Đóng góp ròng" : "Net Margin"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {(data?.topSpenders ?? []).map((u) => (
                  <tr key={u.userId} className="hover:bg-slate-50/70">
                    <th scope="row" className="px-4 py-3 font-semibold text-slate-900">
                      <div className="flex items-center gap-2.5">
                        <AdminUserAvatar src={u.avatarUrl} name={u.fullName} role={u.role} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate max-w-[190px]">{u.fullName}</div>
                          <div className="text-[11px] font-normal text-slate-500 truncate max-w-[190px]">
                            {u.email}
                          </div>
                        </div>
                      </div>
                    </th>
                    <td data-label={isVi ? "Vai trò" : "Role"} className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-100 text-zinc-700">
                        {u.role}
                      </span>
                    </td>
                    <td data-label={isVi ? "Gói hiện tại" : "Current Plan"} className="px-4 py-3">
                      <span className="font-mono text-[11px] text-zinc-700">
                        {u.currentPlanId || "FREE"}
                      </span>
                    </td>
                    <td data-label={isVi ? "Số đơn" : "Orders"} className="px-4 py-3 text-right font-semibold">
                      {u.paidOrders}
                    </td>
                    <td
                      data-label={isVi ? "Đã thanh toán" : "Total Paid"}
                      className="px-4 py-3 text-right font-bold text-emerald-700"
                    >
                      {formatVnd(u.totalPaidVnd)}
                    </td>
                    <td data-label={isVi ? "Chi phí AI" : "AI Cost"} className="px-4 py-3 text-right text-amber-700">
                      {formatVnd(u.aiCostVnd)}
                    </td>
                    <td
                      data-label={isVi ? "Đóng góp ròng" : "Net Margin"}
                      className={`px-4 py-3 text-right font-black ${
                        u.netContributionVnd >= 0 ? "text-emerald-700" : "text-rose-600"
                      }`}
                    >
                      {formatVnd(u.netContributionVnd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
