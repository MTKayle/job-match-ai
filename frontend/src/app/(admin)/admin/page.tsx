"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  Briefcase,
  Building2,
  CheckCircle2,
  Coins,
  Database,
  ExternalLink,
  Lock,
  Menu,
  Receipt,
  RefreshCw,
  Server,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import AdminRevenueTab from "@/components/admin/AdminRevenueTab";
import AdminAiCostTab from "@/components/admin/AdminAiCostTab";
import AdminTransactionsTab from "@/components/admin/AdminTransactionsTab";
import AdminOverviewTab from "@/components/admin/AdminOverviewTab";
import AdminUsersTab from "@/components/admin/AdminUsersTab";
import AdminJobsTab from "@/components/admin/AdminJobsTab";
import AdminCompaniesTab from "@/components/admin/AdminCompaniesTab";
import AdminSystemHealthTab from "@/components/admin/AdminSystemHealthTab";
import { AdminUserAvatar } from "@/components/admin/AdminAvatar";
import { useAppStore } from "@/store/useAppStore";
import { AdminStats } from "@/types";
import {
  AdminSystemHealthResponse,
  getAdminStatsApi,
  getAdminSystemHealthApi,
} from "@/lib/api/admin";

export type AdminTab =
  | "overview"
  | "revenue"
  | "ai-cost"
  | "transactions"
  | "users"
  | "jobs"
  | "companies"
  | "system";

interface NavItemConfig {
  id: AdminTab;
  group: "overview" | "finance" | "operations" | "system";
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
  icon: React.ComponentType<{ className?: string }>;
  badge: string | number | null;
  badgeColor: string;
}

export default function AdminDashboardPage() {
  const { currentRole, admin, language, isAuthenticated, openAuthModal } = useAppStore();
  const isVi = language === "vi";

  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Shell data (lightweight KPIs + live infra health)
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [systemHealth, setSystemHealth] = useState<AdminSystemHealthResponse | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [overviewRefreshKey, setOverviewRefreshKey] = useState(0);

  // Cross-tab filters for Jobs tab
  const [jobsStatusShortcut, setJobsStatusShortcut] = useState<string | undefined>(undefined);
  const [jobsCompanyShortcut, setJobsCompanyShortcut] = useState<{ id: string; name: string } | null>(null);

  // UI feedback states
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!actionMessage) return;
    const timer = setTimeout(() => setActionMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [actionMessage]);

  const refreshSystemHealth = useCallback(async () => {
    try {
      setCheckingHealth(true);
      const health = await getAdminSystemHealthApi();
      setSystemHealth(health);
    } catch (err) {
      console.warn("Failed to probe system health:", err);
    } finally {
      setCheckingHealth(false);
    }
  }, []);

  const loadShellData = useCallback(async () => {
    try {
      setRefreshing(true);
      setLoadError(null);
      const [statsData, healthData] = await Promise.all([
        getAdminStatsApi(),
        getAdminSystemHealthApi().catch(() => null),
      ]);
      setStats(statsData);
      if (healthData) setSystemHealth(healthData);
      setOverviewRefreshKey((k) => k + 1);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : isVi
          ? "Không thể tải dữ liệu quản trị từ cơ sở dữ liệu."
          : "Failed to load admin data.";
      setLoadError(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isVi]);

  const refreshStatsOnly = useCallback(() => {
    void getAdminStatsApi()
      .then((statsData) => setStats(statsData))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isAuthenticated || currentRole !== "admin") return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) {
        return loadShellData();
      }
      return undefined;
    });
    return () => {
      active = false;
    };
  }, [isAuthenticated, currentRole, loadShellData]);

  const handleNavigateFromOverview = useCallback(
    (tab: AdminTab, options?: { jobStatus?: string }) => {
      if (tab === "jobs") {
        setJobsStatusShortcut(options?.jobStatus || "ALL");
        setJobsCompanyShortcut(null);
      }
      setActiveTab(tab);
    },
    []
  );

  const handleViewCompanyJobs = useCallback((company: { id: string; name: string }) => {
    setJobsStatusShortcut("ALL");
    setJobsCompanyShortcut(company);
    setActiveTab("jobs");
  }, []);

  const clearJobsExternalFilters = useCallback(() => {
    setJobsStatusShortcut(undefined);
    setJobsCompanyShortcut(null);
  }, []);

  const navItems: NavItemConfig[] = useMemo(
    () => [
      {
        id: "overview",
        group: "overview",
        labelVi: "Tổng quan Hệ thống",
        labelEn: "System Overview",
        descVi: "Chỉ số vận hành, tài chính, phễu ứng tuyển & nhật ký",
        descEn: "Operational KPIs, financial pulse, funnel & activity",
        icon: Activity,
        badge: null,
        badgeColor: "",
      },
      {
        id: "revenue",
        group: "finance",
        labelVi: "Quản lý Doanh thu",
        labelEn: "Revenue Analytics",
        descVi: "Doanh thu PayOS, biên lợi nhuận & cơ cấu gói",
        descEn: "PayOS revenue, net margin & plans",
        icon: Wallet,
        badge: null,
        badgeColor: "",
      },
      {
        id: "ai-cost",
        group: "finance",
        labelVi: "Chi phí AI & Token",
        labelEn: "AI Cost & Tokens",
        descVi: "Token Gemini, Live S2S & cảnh báo lỗ biên",
        descEn: "Gemini tokens, S2S & burn alerts",
        icon: Coins,
        badge: null,
        badgeColor: "",
      },
      {
        id: "transactions",
        group: "finance",
        labelVi: "Giao dịch & Webhook",
        labelEn: "Transactions & Logs",
        descVi: "Đơn hàng, đối soát & log PayOS",
        descEn: "Orders, reconcile & PayOS logs",
        icon: Receipt,
        badge: null,
        badgeColor: "",
      },
      {
        id: "users",
        group: "operations",
        labelVi: "Quản lý Người dùng",
        labelEn: "Users Management",
        descVi: "Phân quyền, khóa tài khoản & hồ sơ/gói",
        descEn: "Roles, account lock & profile/plan",
        icon: Users,
        badge: stats ? stats.totalUsers : null,
        badgeColor: "bg-slate-100 text-slate-700",
      },
      {
        id: "jobs",
        group: "operations",
        labelVi: "Kiểm duyệt Việc làm",
        labelEn: "Jobs Moderation",
        descVi: "Xem JD, duyệt xuất bản & đóng tin tuyển dụng",
        descEn: "Inspect JD & moderate job postings",
        icon: Briefcase,
        badge: stats ? stats.totalJobs : null,
        badgeColor:
          (stats?.draftJobs ?? 0) > 0
            ? "bg-amber-100 text-amber-800"
            : "bg-slate-100 text-slate-700",
      },
      {
        id: "companies",
        group: "operations",
        labelVi: "Doanh nghiệp & Đối tác",
        labelEn: "Companies & Partners",
        descVi: "Quản lý tổ chức tuyển dụng & tin liên kết",
        descEn: "Partner organizations & listings",
        icon: Building2,
        badge: stats ? stats.totalCompanies : null,
        badgeColor: "bg-slate-100 text-slate-700",
      },
      {
        id: "system",
        group: "system",
        labelVi: "Hạ tầng Dịch vụ",
        labelEn: "Infrastructure Health",
        descVi: "Kiểm tra sức khỏe 6 dịch vụ & hạ tầng",
        descEn: "Live health of 6 services & infra",
        icon: Server,
        badge: systemHealth
          ? `${systemHealth.services.filter((s) => s.status === "UP").length}/${systemHealth.services.length}`
          : "...",
        badgeColor:
          systemHealth && systemHealth.services.every((s) => s.status === "UP")
            ? "bg-emerald-100 text-emerald-800"
            : "bg-rose-100 text-rose-800",
      },
    ],
    [stats, systemHealth]
  );

  const navGroups: Array<{
    key: NavItemConfig["group"];
    labelVi: string;
    labelEn: string;
  }> = [
    { key: "overview", labelVi: "Tổng quan", labelEn: "Overview" },
    { key: "finance", labelVi: "Tài chính & AI", labelEn: "Finance & AI" },
    { key: "operations", labelVi: "Vận hành & Kiểm duyệt", labelEn: "Operations" },
    { key: "system", labelVi: "Hệ thống", labelEn: "System" },
  ];

  const currentNav = navItems.find((n) => n.id === activeTab) || navItems[0];
  const pgService = systemHealth?.services.find((s) => s.key === "postgres");
  const pgIsUp = pgService ? pgService.status === "UP" : true;
  const pgPortLabel = pgService?.port ? `Port ${pgService.port}` : "PostgreSQL";

  // Guard: User is not authenticated or not an admin
  if (!isAuthenticated || currentRole !== "admin") {
    return (
      <div className="flex-1 bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-slate-200/90 shadow-xl text-center">
          <div className="w-16 h-16 rounded-3xl bg-emerald-50 text-[#00875a] border border-emerald-200 flex items-center justify-center mx-auto mb-5">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight mb-2">
            {isVi ? "Yêu cầu quyền Quản trị viên" : "Admin Authentication Required"}
          </h2>
          <p className="text-xs text-slate-600 mb-6 leading-relaxed">
            {isVi
              ? "Khu vực này chỉ dành cho tài khoản có quyền Quản trị viên (ADMIN). Vui lòng đăng nhập bằng tài khoản quản trị được cấp phép."
              : "This console is restricted to authorized System Administrator (ADMIN) accounts. Please sign in with an administrator account."}
          </p>

          <div className="space-y-3">
            <button
              type="button"
              onClick={() => openAuthModal("login")}
              className="w-full py-3 px-4 rounded-2xl bg-[#00875a] hover:bg-[#00704a] text-white font-bold text-xs shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{isVi ? "Đăng nhập tài khoản Quản trị viên" : "Sign in as Administrator"}</span>
            </button>

            <Link
              href="/jobs"
              className="block py-2 text-xs text-slate-500 hover:text-slate-800 transition"
            >
              {isVi ? "← Quay về trang Việc làm" : "← Back to Jobs"}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (loading && !stats) {
    return (
      <div className="flex-1 bg-slate-50 flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-3 border-[#00875a] border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-slate-600">
            {isVi ? "Đang tải dữ liệu thực từ hệ thống..." : "Loading real system data..."}
          </p>
        </div>
      </div>
    );
  }

  const renderNavList = (onSelectExtra?: () => void) => (
    <div className="space-y-4">
      {navGroups.map((grp) => {
        const items = navItems.filter((item) => item.group === grp.key);
        return (
          <div key={grp.key}>
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-2.5 mb-1.5">
              {isVi ? grp.labelVi : grp.labelEn}
            </div>
            <nav className="space-y-1">
              {items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      onSelectExtra?.();
                    }}
                    title={isVi ? item.descVi : item.descEn}
                    className={`relative w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left transition cursor-pointer group ${
                      isActive
                        ? "bg-emerald-50/90 text-emerald-950 font-semibold border border-emerald-200/90 shadow-2xs"
                        : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 font-medium border border-transparent"
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#00875a]"
                      />
                    )}
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`p-1.5 rounded-lg transition shrink-0 ${
                          isActive
                            ? "bg-[#00875a] text-white shadow-2xs"
                            : "bg-slate-100 text-slate-500 group-hover:bg-slate-200/80 group-hover:text-slate-800"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-[13px] truncate">
                        {isVi ? item.labelVi : item.labelEn}
                      </span>
                    </div>
                    {item.badge !== null && (
                      <span
                        className={`text-[10px] font-bold font-mono tabular-nums px-1.5 py-0.5 rounded-full shrink-0 ml-1.5 ${
                          isActive ? "bg-emerald-100 text-emerald-800" : item.badgeColor
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="flex-1 flex flex-col bg-slate-50/80 text-slate-900">
      {/* Toast Notification */}
      {actionMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-2xl shadow-xl border flex items-center gap-3 animate-in fade-in slide-in-from-bottom-3 duration-200 ${
            actionMessage.type === "success"
              ? "bg-emerald-950 text-emerald-100 border-emerald-800"
              : "bg-rose-950 text-rose-100 border-rose-800"
          }`}
        >
          {actionMessage.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
          )}
          <span className="text-sm font-medium">{actionMessage.text}</span>
        </div>
      )}

      {/* Mobile Sub-Header (< lg) */}
      <div className="flex lg:!hidden bg-white border-b border-slate-200/90 px-4 py-2.5 items-center justify-between sticky top-16 z-30">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            className="p-2 -ml-1 rounded-xl text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            aria-label="Open Admin Menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#00875a] to-teal-700 text-white flex items-center justify-center font-bold text-xs shadow-2xs">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[10px] font-bold text-[#00875a] uppercase tracking-wider">
                Admin Console
              </div>
              <div className="text-xs font-bold text-slate-900 truncate max-w-[160px] sm:max-w-xs">
                {isVi ? currentNav.labelVi : currentNav.labelEn}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
              pgIsUp
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-rose-50 text-rose-700 border-rose-200"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${pgIsUp ? "bg-emerald-500 animate-pulse" : "bg-rose-500"}`}
            />
            {pgPortLabel}
          </span>
          <button
            type="button"
            onClick={() => void loadShellData()}
            disabled={refreshing}
            title={isVi ? "Đồng bộ Database" : "Sync Database"}
            className="p-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-[#00875a]" : ""}`} />
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-2xl flex flex-col justify-between z-50 animate-in slide-in-from-left duration-200">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#00875a] to-teal-700 text-white flex items-center justify-center shadow-xs">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[10px] font-bold text-[#00875a] uppercase tracking-wider leading-none">
                    JobMatch Admin
                  </div>
                  <div className="text-xs font-black text-slate-900 tracking-tight leading-none mt-1">
                    Control Console
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5">
              <div className="mb-3">
                <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px]">
                  <span className="font-semibold text-slate-600 flex items-center gap-1.5">
                    <Database className={`w-3.5 h-3.5 ${pgIsUp ? "text-emerald-600" : "text-rose-600"}`} />
                    PostgreSQL
                  </span>
                  <span
                    className={`font-bold font-mono text-[10px] ${
                      pgIsUp ? "text-emerald-700" : "text-rose-600"
                    }`}
                  >
                    {pgPortLabel}
                  </span>
                </div>
              </div>

              {renderNavList(() => setMobileSidebarOpen(false))}
            </div>

            <div className="p-3.5 border-t border-slate-200/80 bg-slate-50/70 space-y-2.5">
              <Link
                href="/jobs"
                onClick={() => setMobileSidebarOpen(false)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition"
              >
                <span>{isVi ? "Xem trang việc làm" : "Public Portal"}</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-75" />
              </Link>

              <div className="px-2.5 py-2 rounded-xl bg-white border border-slate-200/80 flex items-center justify-between gap-2 shadow-2xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <AdminUserAvatar
                    src={admin?.avatar}
                    name={admin?.name || "System Administrator"}
                    role="admin"
                    isActive
                    showStatusDot
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate leading-tight">
                      {admin?.name || "System Administrator"}
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono truncate leading-tight mt-0.5">
                      {admin?.email || "admin@jobmatch.ai"}
                    </div>
                  </div>
                </div>
                <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono shrink-0">
                  ADMIN
                </span>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Responsive App-Shell Layout (Locked full-height sidebar on desktop) */}
      <div className="flex-1 flex flex-col lg:flex-row lg:h-[calc(100vh-64px)] lg:overflow-hidden">
        {/* Desktop Vertical Sidebar */}
        <aside className="hidden lg:flex w-64 xl:w-[272px] shrink-0 h-full border-r border-slate-200/90 bg-white flex-col justify-between z-20 select-none">
          {/* Top Console Bar */}
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#00875a]" />
              <span className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wider">
                Admin Console
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full border ${
                  pgIsUp
                    ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                    : "text-rose-700 bg-rose-50 border-rose-200"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    pgIsUp ? "bg-emerald-500 animate-pulse" : "bg-rose-500"
                  }`}
                />
                {pgPortLabel}
              </span>
              <button
                type="button"
                onClick={() => void loadShellData()}
                disabled={refreshing}
                title={isVi ? "Đồng bộ chỉ số từ Database" : "Sync metrics from database"}
                className="p-1.5 rounded-lg text-slate-400 hover:text-[#00875a] hover:bg-emerald-50 transition cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-[#00875a]" : ""}`} />
              </button>
            </div>
          </div>

          {/* Scrollable Nav Items */}
          <div className="flex-1 overflow-y-auto px-3.5 py-4">
            {renderNavList()}
          </div>

          {/* Anchored Bottom Profile & Portal Link */}
          <div className="shrink-0 p-3.5 border-t border-slate-200/80 bg-slate-50/70 space-y-2">
            <Link
              href="/jobs"
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white border border-slate-200/80 text-xs font-semibold text-slate-700 hover:text-slate-950 hover:border-slate-300 transition shadow-2xs"
            >
              <span className="flex items-center gap-2">
                <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                {isVi ? "Xem trang việc làm" : "Public Portal"}
              </span>
              <span className="text-[10px] text-slate-400 font-mono">/jobs</span>
            </Link>

            <div className="px-2.5 py-2 rounded-xl bg-white border border-slate-200/80 flex items-center justify-between gap-2 shadow-2xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <AdminUserAvatar
                  src={admin?.avatar}
                  name={admin?.name || "System Administrator"}
                  role="admin"
                  isActive
                  showStatusDot
                  size="sm"
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate leading-tight">
                    {admin?.name || "System Administrator"}
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono truncate leading-tight mt-0.5">
                    {admin?.email || "admin@jobmatch.ai"}
                  </div>
                </div>
              </div>
              <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono shrink-0">
                ADMIN
              </span>
            </div>
          </div>
        </aside>

        {/* Main Content Area (Independent vertical scroll on desktop) */}
        <section
          aria-label="Admin workspace"
          className="flex-1 min-w-0 lg:h-full lg:overflow-y-auto px-4 py-5 sm:px-6 lg:px-8 lg:py-6 pb-14"
        >
          <div className="max-w-[1440px] mx-auto">
            <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/90">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 mb-1">
                  <span>Admin</span>
                  <span>/</span>
                  <span className="text-[#00875a] font-bold">
                    {isVi ? currentNav.labelVi : currentNav.labelEn}
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                  {isVi ? currentNav.labelVi : currentNav.labelEn}
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isVi ? currentNav.descVi : currentNav.descEn} • Live PostgreSQL Data
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void loadShellData()}
                  disabled={refreshing}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition shadow-2xs cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-[#00875a]" : ""}`} />
                  <span>{isVi ? "Làm mới chỉ số" : "Refresh KPIs"}</span>
                </button>
              </div>
            </div>

            {loadError && (
              <div className="mb-6 p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-between text-xs text-rose-800">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{loadError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void loadShellData()}
                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold cursor-pointer transition whitespace-nowrap"
                >
                  {isVi ? "Thử lại" : "Retry"}
                </button>
              </div>
            )}

            {activeTab === "overview" && (
              <AdminOverviewTab
                isVi={isVi}
                stats={stats}
                systemHealth={systemHealth}
                checkingHealth={checkingHealth}
                refreshKey={overviewRefreshKey}
                onRefreshHealth={() => void refreshSystemHealth()}
                onNavigateTab={handleNavigateFromOverview}
              />
            )}

            {activeTab === "revenue" && (
              <AdminRevenueTab isVi={isVi} onNotify={setActionMessage} />
            )}

            {activeTab === "ai-cost" && (
              <AdminAiCostTab isVi={isVi} onNotify={setActionMessage} />
            )}

            {activeTab === "transactions" && (
              <AdminTransactionsTab isVi={isVi} onNotify={setActionMessage} />
            )}

            {activeTab === "users" && (
              <AdminUsersTab
                isVi={isVi}
                currentAdminId={admin?.id}
                onNotify={setActionMessage}
                onDataMutated={refreshStatsOnly}
              />
            )}

            {activeTab === "jobs" && (
              <AdminJobsTab
                key={`${jobsStatusShortcut ?? "ALL"}-${jobsCompanyShortcut?.id ?? "none"}`}
                isVi={isVi}
                initialStatusFilter={jobsStatusShortcut}
                initialCompanyFilter={jobsCompanyShortcut}
                onClearExternalFilters={clearJobsExternalFilters}
                onNotify={setActionMessage}
                onDataMutated={refreshStatsOnly}
              />
            )}

            {activeTab === "companies" && (
              <AdminCompaniesTab
                isVi={isVi}
                onNotify={setActionMessage}
                onDataMutated={refreshStatsOnly}
                onViewCompanyJobs={handleViewCompanyJobs}
              />
            )}

            {activeTab === "system" && (
              <AdminSystemHealthTab
                isVi={isVi}
                systemHealth={systemHealth}
                stats={stats}
                adminEmail={admin?.email}
                checkingHealth={checkingHealth}
                onRefreshHealth={() => void refreshSystemHealth()}
              />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
