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
import { useAppStore } from "@/store/useAppStore";
import { AdminStats } from "@/types";
import {
  AdminSystemHealthResponse,
  getAdminStatsApi,
  getAdminSystemHealthApi,
} from "@/lib/api/admin";

type AdminTab =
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
    (tab: "users" | "jobs" | "companies" | "system", options?: { jobStatus?: string }) => {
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
        descVi: "Chỉ số vận hành & nhật ký hoạt động",
        descEn: "Operational KPIs & live activity",
        icon: Activity,
        badge: null,
        badgeColor: "",
      },
      {
        id: "revenue",
        group: "finance",
        labelVi: "Quản lý Doanh thu",
        labelEn: "Revenue Analytics",
        descVi: "Doanh thu PayOS, biên lợi nhuận & gói",
        descEn: "PayOS revenue, margin & plans",
        icon: Wallet,
        badge: null,
        badgeColor: "",
      },
      {
        id: "ai-cost",
        group: "finance",
        labelVi: "Chi phí AI & Token",
        labelEn: "AI Cost & Tokens",
        descVi: "Token Gemini, Live S2S & cảnh báo lỗ",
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
        descVi: "Phân quyền, khóa tài khoản & gói/CV",
        descEn: "Roles, account lock & profile/plan",
        icon: Users,
        badge: stats ? stats.totalUsers : null,
        badgeColor: "bg-blue-100 text-blue-800",
      },
      {
        id: "jobs",
        group: "operations",
        labelVi: "Kiểm duyệt Việc làm",
        labelEn: "Jobs Moderation",
        descVi: "Xem JD, duyệt & đóng tin tuyển dụng",
        descEn: "Inspect JD & moderate job postings",
        icon: Briefcase,
        badge: stats ? stats.totalJobs : null,
        badgeColor: "bg-amber-100 text-amber-800",
      },
      {
        id: "companies",
        group: "operations",
        labelVi: "Doanh nghiệp & Đối tác",
        labelEn: "Companies & Partners",
        descVi: "Quản lý tổ chức tuyển dụng",
        descEn: "Partner organizations",
        icon: Building2,
        badge: stats ? stats.totalCompanies : null,
        badgeColor: "bg-zinc-200 text-zinc-800",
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
            : "bg-amber-100 text-amber-800",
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
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-zinc-200/90 shadow-xl text-center">
          <div className="w-16 h-16 rounded-3xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto mb-5 shadow-inner">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black text-zinc-900 tracking-tight mb-2">
            {isVi ? "Yêu cầu quyền Quản trị viên" : "Admin Authentication Required"}
          </h2>
          <p className="text-xs text-zinc-600 mb-6 leading-relaxed">
            {isVi
              ? "Khu vực này chỉ dành cho tài khoản có quyền Quản trị viên (ADMIN). Vui lòng đăng nhập bằng tài khoản quản trị được cấp phép."
              : "This console is restricted to authorized System Administrator (ADMIN) accounts. Please sign in with an administrator account."}
          </p>

          <div className="space-y-3">
            <button
              type="button"
              onClick={() => openAuthModal("login")}
              className="w-full py-3 px-4 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{isVi ? "Đăng nhập tài khoản Quản trị viên" : "Sign in as Administrator"}</span>
            </button>

            <Link
              href="/jobs"
              className="block py-2 text-xs text-zinc-500 hover:text-zinc-800 transition"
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
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-3 border-amber-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-zinc-600">
            {isVi ? "Đang tải dữ liệu thực từ hệ thống..." : "Loading real system data..."}
          </p>
        </div>
      </div>
    );
  }

  const renderNavList = (onSelectExtra?: () => void) => (
    <div className="space-y-3">
      {navGroups.map((grp) => {
        const items = navItems.filter((item) => item.group === grp.key);
        return (
          <div key={grp.key}>
            <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider px-2 mb-1">
              {isVi ? grp.labelVi : grp.labelEn}
            </div>
            <nav className="space-y-0.5">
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
                    className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-left transition cursor-pointer group ${
                      isActive
                        ? "bg-amber-500/10 text-amber-950 font-bold border border-amber-500/30 shadow-2xs"
                        : "text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100/80 font-medium"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`p-1 rounded-md transition shrink-0 ${
                          isActive
                            ? "bg-amber-500 text-slate-950 shadow-2xs"
                            : "bg-zinc-100 text-zinc-600 group-hover:bg-zinc-200 group-hover:text-zinc-900"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs truncate font-medium group-hover:text-zinc-950">
                        {isVi ? item.labelVi : item.labelEn}
                      </span>
                    </div>
                    {item.badge !== null && (
                      <span
                        className={`text-[9px] font-bold font-mono px-1.5 py-0.2 rounded-full shrink-0 ml-1.5 ${
                          isActive ? "bg-amber-500/20 text-amber-900" : item.badgeColor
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
    <div className="min-h-screen bg-zinc-50/70 text-zinc-900 flex flex-col">
      {/* Toast Notification */}
      {actionMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-2xl shadow-xl border flex items-center gap-3 animate-in fade-in slide-in-from-bottom-3 duration-200 ${
            actionMessage.type === "success"
              ? "bg-emerald-950 text-emerald-100 border-emerald-800"
              : "bg-red-950 text-red-100 border-red-800"
          }`}
        >
          {actionMessage.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-400 shrink-0" />
          )}
          <span className="text-sm font-medium">{actionMessage.text}</span>
        </div>
      )}

      {/* Mobile Sticky Sub-Header (< lg) */}
      <div className="flex lg:!hidden bg-white/95 backdrop-blur-md border-b border-zinc-200/80 sticky top-16 z-30 px-4 py-2.5 items-center justify-between shadow-2xs">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            className="p-2 -ml-1 rounded-xl text-zinc-700 hover:bg-zinc-100 transition cursor-pointer"
            aria-label="Open Admin Menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-500 to-amber-600 text-white flex items-center justify-center font-bold text-xs shadow-2xs">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[10px] font-bold text-amber-600 uppercase tracking-wider">
                Admin Console
              </div>
              <div className="text-xs font-bold text-zinc-900 truncate max-w-[150px] sm:max-w-xs">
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
            PostgreSQL
          </span>
          <button
            type="button"
            onClick={() => void loadShellData()}
            disabled={refreshing}
            title={isVi ? "Đồng bộ Database" : "Sync Database"}
            className="p-2 rounded-xl border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 transition cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-amber-600" : ""}`} />
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-zinc-950/60 backdrop-blur-xs transition-opacity"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-2xl flex flex-col justify-between p-3.5 z-50 overflow-y-auto animate-in slide-in-from-left duration-200">
            <div>
              <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-zinc-100">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-amber-500 to-amber-600 text-white flex items-center justify-center shadow-xs">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-amber-600 uppercase tracking-wider leading-none">
                      JobMatch Admin
                    </div>
                    <div className="text-xs font-black text-zinc-900 tracking-tight leading-none mt-0.5">
                      Console
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen(false)}
                  className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mb-3 px-1">
                <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-zinc-50 border border-zinc-200/80 text-[10px]">
                  <span className="font-semibold text-zinc-600 flex items-center gap-1.5">
                    <Database className={`w-3 h-3 ${pgIsUp ? "text-emerald-600" : "text-rose-600"}`} />
                    PostgreSQL
                  </span>
                  <span
                    className={`font-bold font-mono text-[10px] ${
                      pgIsUp ? "text-emerald-600" : "text-rose-600"
                    }`}
                  >
                    {pgPortLabel}
                  </span>
                </div>
              </div>

              {renderNavList(() => setMobileSidebarOpen(false))}
            </div>

            <div className="pt-3 mt-3 border-t border-zinc-100 space-y-2">
              <button
                type="button"
                onClick={() => {
                  void loadShellData();
                  setMobileSidebarOpen(false);
                }}
                disabled={refreshing}
                className="w-full flex items-center justify-center gap-2 py-1.5 px-3 rounded-xl border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-semibold text-zinc-700 transition cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-amber-600" : ""}`} />
                <span>{isVi ? "Đồng bộ Database" : "Sync Database"}</span>
              </button>

              <Link
                href="/jobs"
                onClick={() => setMobileSidebarOpen(false)}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold transition"
              >
                <span>{isVi ? "Xem trang việc làm" : "Public Portal"}</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-70" />
              </Link>

              <div className="px-2.5 py-2 rounded-xl bg-zinc-50 border border-zinc-200/80 flex items-center justify-between shadow-2xs">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="relative shrink-0">
                    <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-amber-500 to-amber-600 text-slate-950 font-black text-xs flex items-center justify-center shadow-2xs">
                      AD
                    </div>
                    <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 border border-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-zinc-900 truncate leading-none">
                      {admin?.name || "System Administrator"}
                    </div>
                    <div className="text-[10px] text-zinc-500 font-mono truncate mt-1 leading-none">
                      {admin?.email || "admin@jobmatch.ai"}
                    </div>
                  </div>
                </div>
                <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-mono shrink-0 ml-1">
                  ADMIN
                </span>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Responsive Layout */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-[calc(100vh-64px)]">
        {/* Desktop Vertical Sidebar */}
        <aside className="hidden lg:flex w-60 xl:w-64 shrink-0 border-r border-zinc-200/80 bg-white sticky top-16 h-[calc(100vh-64px)] flex-col justify-between px-3.5 pt-6 pb-5 z-20 select-none overflow-y-auto">
          <div>
            <div className="flex items-center justify-between px-2 mb-3">
              <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                Admin Console
              </span>
              <div className="flex items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 text-[9px] font-mono px-1.5 py-0.5 rounded-full border ${
                    pgIsUp
                      ? "text-emerald-600 bg-emerald-50 border-emerald-200"
                      : "text-rose-600 bg-rose-50 border-rose-200"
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
                  className="p-1 rounded-md text-zinc-400 hover:text-amber-700 hover:bg-amber-50 transition cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3 h-3 ${refreshing ? "animate-spin text-amber-600" : ""}`} />
                </button>
              </div>
            </div>

            {renderNavList()}
          </div>

          <div className="pt-3 mt-4 border-t border-zinc-200/80 space-y-1.5">
            <Link
              href="/jobs"
              className="w-full flex items-center justify-between px-2 py-1 rounded-md text-xs font-semibold text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100 transition"
            >
              <span className="flex items-center gap-2">
                <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
                {isVi ? "Xem trang việc làm" : "Public Portal"}
              </span>
              <span className="text-[10px] text-zinc-400 font-mono">/jobs</span>
            </Link>

            <div className="px-2.5 py-1.5 rounded-lg bg-zinc-50 border border-zinc-200/80 flex items-center justify-between shadow-2xs">
              <div className="flex items-center gap-2 min-w-0">
                <div className="relative shrink-0">
                  <div className="w-6 h-6 rounded-md bg-gradient-to-br from-amber-500 to-amber-600 text-slate-950 font-black text-[10px] flex items-center justify-center shadow-2xs">
                    AD
                  </div>
                  <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 border border-white" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-zinc-900 truncate leading-none">
                    {admin?.name || "System Administrator"}
                  </div>
                  <div className="text-[10px] text-zinc-500 font-mono truncate mt-0.5 leading-none">
                    {admin?.email || "admin@jobmatch.ai"}
                  </div>
                </div>
              </div>
              <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-mono shrink-0 ml-1">
                ADMIN
              </span>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 p-4 sm:p-5 lg:p-6 overflow-y-auto">
          <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-200/80">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500 mb-1">
                <span>Admin</span>
                <span>/</span>
                <span className="text-amber-700 font-bold">
                  {isVi ? currentNav.labelVi : currentNav.labelEn}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-zinc-900 tracking-tight">
                {isVi ? currentNav.labelVi : currentNav.labelEn}
              </h1>
              <p className="text-xs text-zinc-500 mt-0.5">
                {isVi ? currentNav.descVi : currentNav.descEn} • Live PostgreSQL Data
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadShellData()}
                disabled={refreshing}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50 transition shadow-2xs cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-amber-600" : ""}`} />
                <span>{isVi ? "Làm mới chỉ số" : "Refresh KPIs"}</span>
              </button>
            </div>
          </div>

          {loadError && (
            <div className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-between text-xs text-red-800">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{loadError}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadShellData()}
                className="px-3 py-1 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold cursor-pointer transition"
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
              adminName={admin?.name}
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
        </main>
      </div>
    </div>
  );
}
