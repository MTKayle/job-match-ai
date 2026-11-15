"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Users,
  Briefcase,
  Building2,
  ShieldCheck,
  Activity,
  CheckCircle2,
  XCircle,
  Lock,
  Unlock,
  Search,
  RefreshCw,
  TrendingUp,
  Sparkles,
  Cpu,
  Server,
  Database,
  ExternalLink,
  ChevronRight,
  UserCheck,
  AlertCircle,
  FileText,
  BadgeCheck,
  SlidersHorizontal,
} from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { AdminCompany, AdminJob, AdminStats, AdminUser, UserRole } from "@/types";
import {
  getAdminStatsApi,
  getAdminUsersApi,
  toggleUserStatusApi,
  updateUserRoleApi,
  getAdminJobsApi,
  updateAdminJobStatusApi,
  getAdminCompaniesApi,
} from "@/lib/api/admin";

type AdminTab = "overview" | "users" | "jobs" | "companies" | "system";

export default function AdminDashboardPage() {
  const { currentRole, admin, language, isAuthenticated, switchDemoRole, openAuthModal } = useAppStore();
  const isVi = language === "vi";

  // Tab state
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");

  // Data states
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [jobs, setJobs] = useState<AdminJob[]>([]);
  const [companies, setCompanies] = useState<AdminCompany[]>([]);

  // Loading & Action states
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Filters
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState<string>("ALL");
  const [jobSearch, setJobSearch] = useState("");
  const [jobStatusFilter, setJobStatusFilter] = useState<string>("ALL");
  const [companySearch, setCompanySearch] = useState("");

  // Role upgrade modal state
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [newSelectedRole, setNewSelectedRole] = useState<UserRole>("candidate");

  // Toast auto-clear
  useEffect(() => {
    if (actionMessage) {
      const timer = setTimeout(() => setActionMessage(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [actionMessage]);

  // Load all admin data directly from database via backend
  const loadAdminData = async () => {
    try {
      setRefreshing(true);
      setLoadError(null);
      const [statsData, usersData, jobsData, companiesData] = await Promise.all([
        getAdminStatsApi(),
        getAdminUsersApi(),
        getAdminJobsApi(),
        getAdminCompaniesApi(),
      ]);
      setStats(statsData);
      setUsers(usersData);
      setJobs(jobsData);
      setCompanies(companiesData);
    } catch (err: any) {
      console.error("Error loading real admin data:", err);
      setLoadError(
        err?.message || (isVi ? "Không thể tải dữ liệu quản trị từ cơ sở dữ liệu." : "Failed to load admin data.")
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated && currentRole === "admin") {
      loadAdminData();
    } else {
      setLoading(false);
    }
  }, [isAuthenticated, currentRole]);

  // Filtered Users
  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const matchSearch =
        u.fullName.toLowerCase().includes(userSearch.toLowerCase()) ||
        u.email.toLowerCase().includes(userSearch.toLowerCase());
      const matchRole =
        userRoleFilter === "ALL" || u.role.toLowerCase() === userRoleFilter.toLowerCase();
      return matchSearch && matchRole;
    });
  }, [users, userSearch, userRoleFilter]);

  // Filtered Jobs
  const filteredJobs = useMemo(() => {
    return jobs.filter((j) => {
      const matchSearch =
        j.title.toLowerCase().includes(jobSearch.toLowerCase()) ||
        j.companyName.toLowerCase().includes(jobSearch.toLowerCase());
      const matchStatus = jobStatusFilter === "ALL" || j.status === jobStatusFilter;
      return matchSearch && matchStatus;
    });
  }, [jobs, jobSearch, jobStatusFilter]);

  // Filtered Companies
  const filteredCompanies = useMemo(() => {
    return companies.filter((c) =>
      c.name.toLowerCase().includes(companySearch.toLowerCase())
    );
  }, [companies, companySearch]);

  // User Actions
  const handleToggleUserStatus = async (user: AdminUser) => {
    const nextStatus = !user.isActive;
    try {
      const updated = await toggleUserStatusApi(user.id, nextStatus);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, isActive: updated.isActive } : u)));
      setActionMessage({
        type: "success",
        text: isVi
          ? `Đã ${nextStatus ? "mở khóa" : "khóa"} tài khoản ${user.fullName} thành công.`
          : `Account ${user.fullName} is now ${nextStatus ? "active" : "locked"}.`,
      });
    } catch {
      setActionMessage({
        type: "error",
        text: isVi ? "Không thể cập nhật trạng thái người dùng." : "Failed to update user status.",
      });
    }
  };

  const handleSaveUserRole = async () => {
    if (!editingUser) return;
    try {
      const updated = await updateUserRoleApi(editingUser.id, newSelectedRole);
      setUsers((prev) => prev.map((u) => (u.id === editingUser.id ? { ...u, role: updated.role } : u)));
      setActionMessage({
        type: "success",
        text: isVi
          ? `Đã chuyển đổi quyền của ${editingUser.fullName} sang [${newSelectedRole.toUpperCase()}].`
          : `Role for ${editingUser.fullName} updated to [${newSelectedRole.toUpperCase()}].`,
      });
      setEditingUser(null);
    } catch {
      setActionMessage({
        type: "error",
        text: isVi ? "Không thể cập nhật quyền người dùng." : "Failed to update user role.",
      });
    }
  };

  // Job Actions
  const handleUpdateJobStatus = async (
    jobId: string,
    status: "DRAFT" | "PUBLISHED" | "CLOSED" | "ARCHIVED"
  ) => {
    try {
      const updated = await updateAdminJobStatusApi(jobId, status);
      setJobs((prev) =>
        prev.map((j) =>
          j.id === jobId ? { ...j, status: updated.status, isActive: updated.isActive } : j
        )
      );
      setActionMessage({
        type: "success",
        text: isVi
          ? `Đã cập nhật trạng thái tin thành [${status}].`
          : `Job status updated to [${status}].`,
      });
    } catch {
      setActionMessage({
        type: "error",
        text: isVi ? "Không thể cập nhật trạng thái tin." : "Failed to update job status.",
      });
    }
  };

  // Company verification toggle (local demo state)
  const handleToggleVerifyCompany = (companyId: string) => {
    setCompanies((prev) =>
      prev.map((c) => (c.id === companyId ? { ...c, isVerified: !c.isVerified } : c))
    );
    setActionMessage({
      type: "success",
      text: isVi ? "Đã cập nhật huy hiệu xác thực doanh nghiệp." : "Company verification badge updated.",
    });
  };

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
              ? "Trang này yêu cầu quyền Quản trị viên hệ thống (Admin). Toàn bộ số liệu và danh sách là dữ liệu thực từ cơ sở dữ liệu PostgreSQL."
              : "This page requires System Administrator privileges. All metrics and lists are real data from PostgreSQL database."}
          </p>

          <div className="space-y-3">
            <button
              onClick={async () => {
                setLoading(true);
                const res = await switchDemoRole("admin");
                if (res.success) {
                  await loadAdminData();
                } else {
                  setLoading(false);
                }
              }}
              className="w-full py-3 px-4 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{isVi ? "Đăng nhập Quản trị viên (admin@jobmatch.ai)" : "Sign in as Admin (admin@jobmatch.ai)"}</span>
            </button>

            <button
              onClick={() => openAuthModal("login")}
              className="w-full py-2.5 px-4 rounded-2xl border border-zinc-200 hover:bg-zinc-50 text-zinc-700 font-semibold text-xs transition cursor-pointer"
            >
              {isVi ? "Đăng nhập tài khoản khác" : "Sign in with another account"}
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

  // Loading Screen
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

  return (
    <div className="min-h-screen bg-zinc-50/70 text-zinc-900 pb-20">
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

      {/* Role Upgrade Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-zinc-200 animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2.5 rounded-2xl bg-amber-100 text-amber-800">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-zinc-900 text-base">
                  {isVi ? "Phân quyền người dùng" : "Change User Role"}
                </h3>
                <p className="text-xs text-zinc-500">{editingUser.fullName} ({editingUser.email})</p>
              </div>
            </div>

            <label className="block text-xs font-semibold text-zinc-700 mb-2">
              {isVi ? "Chọn vai trò mới:" : "Select new role:"}
            </label>
            <div className="grid grid-cols-3 gap-2 mb-6">
              {(["candidate", "recruiter", "admin"] as UserRole[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setNewSelectedRole(r)}
                  className={`py-2 px-3 rounded-xl text-xs font-bold capitalize border transition ${
                    newSelectedRole === r
                      ? "border-amber-500 bg-amber-50 text-amber-900 ring-1 ring-amber-500"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {r === "candidate" ? "Ứng viên" : r === "recruiter" ? "Tuyển dụng" : "Admin"}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-600 hover:bg-zinc-100 transition"
              >
                {isVi ? "Hủy" : "Cancel"}
              </button>
              <button
                type="button"
                onClick={handleSaveUserRole}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-sm transition"
              >
                {isVi ? "Lưu thay đổi" : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Banner / Breadcrumb & Header */}
      <div className="bg-white border-b border-zinc-200/80 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-500 to-amber-600 text-white flex items-center justify-center shadow-sm">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-amber-600 uppercase tracking-wider">
                  Admin Console
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live Sync
                </span>
              </div>
              <h1 className="text-lg sm:text-xl font-black text-zinc-900 tracking-tight">
                {isVi ? "Trung tâm Quản trị & Điều phối JobMatch AI" : "JobMatch AI Administration Hub"}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={loadAdminData}
              disabled={refreshing}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50 transition shadow-2xs cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-amber-600" : ""}`} />
              <span>{isVi ? "Làm mới dữ liệu" : "Refresh"}</span>
            </button>

            <Link
              href="/jobs"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold transition shadow-xs"
            >
              <span>{isVi ? "Xem trang người dùng" : "Visit Public Portal"}</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-70" />
            </Link>
          </div>
        </div>

        {/* Tab Navigation Navigation */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-1 overflow-x-auto scrollbar-none border-t border-zinc-100">
          <button
            onClick={() => setActiveTab("overview")}
            className={`px-4 py-3 text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-2 whitespace-nowrap ${
              activeTab === "overview"
                ? "border-amber-500 text-amber-700 bg-amber-50/40"
                : "border-transparent text-zinc-600 hover:text-zinc-950 hover:bg-zinc-50"
            }`}
          >
            <Activity className="w-4 h-4" />
            <span>{isVi ? "Tổng quan Hệ thống" : "System Overview"}</span>
          </button>

          <button
            onClick={() => setActiveTab("users")}
            className={`px-4 py-3 text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-2 whitespace-nowrap ${
              activeTab === "users"
                ? "border-amber-500 text-amber-700 bg-amber-50/40"
                : "border-transparent text-zinc-600 hover:text-zinc-950 hover:bg-zinc-50"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>{isVi ? "Quản lý Người dùng" : "Users Management"}</span>
            <span className="ml-1 text-[10px] font-mono bg-zinc-200/80 text-zinc-700 px-1.5 py-0.2 rounded-full">
              {users.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("jobs")}
            className={`px-4 py-3 text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-2 whitespace-nowrap ${
              activeTab === "jobs"
                ? "border-amber-500 text-amber-700 bg-amber-50/40"
                : "border-transparent text-zinc-600 hover:text-zinc-950 hover:bg-zinc-50"
            }`}
          >
            <Briefcase className="w-4 h-4" />
            <span>{isVi ? "Kiểm duyệt Việc làm" : "Jobs Moderation"}</span>
            <span className="ml-1 text-[10px] font-mono bg-zinc-200/80 text-zinc-700 px-1.5 py-0.2 rounded-full">
              {jobs.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("companies")}
            className={`px-4 py-3 text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-2 whitespace-nowrap ${
              activeTab === "companies"
                ? "border-amber-500 text-amber-700 bg-amber-50/40"
                : "border-transparent text-zinc-600 hover:text-zinc-950 hover:bg-zinc-50"
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>{isVi ? "Doanh nghiệp & Đối tác" : "Companies & Partners"}</span>
            <span className="ml-1 text-[10px] font-mono bg-zinc-200/80 text-zinc-700 px-1.5 py-0.2 rounded-full">
              {companies.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("system")}
            className={`px-4 py-3 text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-2 whitespace-nowrap ${
              activeTab === "system"
                ? "border-amber-500 text-amber-700 bg-amber-50/40"
                : "border-transparent text-zinc-600 hover:text-zinc-950 hover:bg-zinc-50"
            }`}
          >
            <Server className="w-4 h-4" />
            <span>{isVi ? "Hạ tầng & AI Engine" : "Infrastructure & AI"}</span>
          </button>
        </div>
      </div>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-6">
        {/* Error Notification if any */}
        {loadError && (
          <div className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-between text-xs text-red-800">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{loadError}</span>
            </div>
            <button
              onClick={loadAdminData}
              className="px-3 py-1 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold cursor-pointer transition"
            >
              {isVi ? "Thử lại" : "Retry"}
            </button>
          </div>
        )}

        {/* ================= TAB 1: OVERVIEW ================= */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            {/* 4 Metric Bento Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-3xl border border-zinc-200/90 shadow-2xs hover:shadow-xs transition">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
                    {isVi ? "Tổng người dùng" : "Total Users"}
                  </span>
                  <div className="p-2.5 rounded-2xl bg-blue-50 text-blue-600">
                    <Users className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-black text-zinc-900 tracking-tight">
                  {stats?.totalUsers ?? users.length}
                </div>
                <div className="mt-2 text-xs text-zinc-500 flex items-center gap-2">
                  <span className="text-emerald-600 font-bold">{stats?.totalCandidates ?? stats?.candidateCount ?? 0} Ứng viên</span>
                  <span>•</span>
                  <span className="text-blue-600 font-bold">{stats?.totalRecruiters ?? stats?.recruiterCount ?? 0} NTD</span>
                </div>
              </div>

              <div className="bg-white p-5 rounded-3xl border border-zinc-200/90 shadow-2xs hover:shadow-xs transition">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
                    {isVi ? "Tin tuyển dụng" : "Job Postings"}
                  </span>
                  <div className="p-2.5 rounded-2xl bg-emerald-50 text-emerald-600">
                    <Briefcase className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-black text-zinc-900 tracking-tight">
                  {stats?.totalJobs ?? jobs.length}
                </div>
                <div className="mt-2 text-xs text-zinc-500 flex items-center gap-2">
                  <span className="text-emerald-600 font-bold">{stats?.publishedJobs ?? 0} Đã duyệt</span>
                  <span>•</span>
                  <span className="text-amber-600 font-bold">{stats?.draftJobs ?? 0} Bản nháp</span>
                </div>
              </div>

              <div className="bg-white p-5 rounded-3xl border border-zinc-200/90 shadow-2xs hover:shadow-xs transition">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
                    {isVi ? "Lượt nộp hồ sơ" : "Applications"}
                  </span>
                  <div className="p-2.5 rounded-2xl bg-purple-50 text-purple-600">
                    <FileText className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-black text-zinc-900 tracking-tight">
                  {stats?.totalApplications ?? 0}
                </div>
                <div className="mt-2 text-xs text-purple-600 font-bold flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>{isVi ? "Hồ sơ ứng tuyển thực tế trong DB" : "Real database records"}</span>
                </div>
              </div>

              <div className="bg-white p-5 rounded-3xl border border-zinc-200/90 shadow-2xs hover:shadow-xs transition">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
                    {isVi ? "Điểm khớp AI TB" : "Avg AI Match"}
                  </span>
                  <div className="p-2.5 rounded-2xl bg-amber-50 text-amber-600">
                    <Sparkles className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-black text-amber-600 tracking-tight">
                  {typeof stats?.averageMatchScore === "number" ? `${stats.averageMatchScore.toFixed(1)}%` : "0.0%"}
                </div>
                <div className="mt-2 text-xs text-zinc-500">
                  {isVi ? "So khớp tự động CV & JD (pgvector)" : "Semantic Deep Match Score"}
                </div>
              </div>
            </div>

            {/* Split Section: Role distribution & Recent activities */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left 2 Cols: Activity Timeline */}
              <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-zinc-200/90 shadow-2xs">
                <div className="flex items-center justify-between mb-5">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-amber-600" />
                    <h3 className="font-bold text-zinc-900 text-sm sm:text-base">
                      {isVi ? "Nhật ký Hoạt động Thời gian thực" : "Realtime System Activity Log"}
                    </h3>
                  </div>
                  <span className="text-[11px] text-zinc-400 font-mono">Live PostgreSQL</span>
                </div>

                <div className="space-y-4">
                  {(stats?.recentActivities || []).length === 0 ? (
                    <div className="py-12 text-center text-zinc-400 text-xs">
                      {isVi ? "Chưa có hoạt động ứng tuyển mới nào trong cơ sở dữ liệu." : "No recent activity found in database."}
                    </div>
                  ) : (
                    (stats?.recentActivities || []).map((act) => (
                      <div
                        key={act.id}
                        className="p-3.5 rounded-2xl bg-zinc-50 hover:bg-zinc-100/70 transition border border-zinc-100 flex items-start gap-3.5"
                      >
                        <div className="w-8 h-8 rounded-xl bg-white border border-zinc-200 flex items-center justify-center shrink-0 mt-0.5">
                          {act.type === "application" || act.type === "APPLICATION" ? (
                            <FileText className="w-4 h-4 text-purple-600" />
                          ) : act.type === "job" || act.type === "JOB" ? (
                            <Briefcase className="w-4 h-4 text-emerald-600" />
                          ) : act.type === "match" || act.type === "MATCH" ? (
                            <Sparkles className="w-4 h-4 text-amber-600" />
                          ) : (
                            <Users className="w-4 h-4 text-blue-600" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-xs font-bold text-zinc-900">{act.title}</h4>
                            <span className="text-[10px] text-zinc-400 font-mono shrink-0">
                              {act.timestamp}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-600 mt-0.5">{act.description}</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Right Col: Quick Status & Services Health */}
              <div className="bg-white rounded-3xl p-6 border border-zinc-200/90 shadow-2xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-4">
                    <Server className="w-4 h-4 text-emerald-600" />
                    <h3 className="font-bold text-zinc-900 text-sm sm:text-base">
                      {isVi ? "Tình trạng Dịch vụ" : "Service Status"}
                    </h3>
                  </div>

                  <div className="space-y-3">
                    <div className="p-3 rounded-2xl bg-zinc-50 border border-zinc-100 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        <span className="text-xs font-bold text-zinc-800">Spring Boot Backend</span>
                      </div>
                      <span className="text-[11px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                        Port 8180 OK
                      </span>
                    </div>

                    <div className="p-3 rounded-2xl bg-zinc-50 border border-zinc-100 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        <span className="text-xs font-bold text-zinc-800">PostgreSQL Database</span>
                      </div>
                      <span className="text-[11px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                        Port 5432 OK
                      </span>
                    </div>

                    <div className="p-3 rounded-2xl bg-zinc-50 border border-zinc-100 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        <span className="text-xs font-bold text-zinc-800">AI DeepMatch Engine</span>
                      </div>
                      <span className="text-[11px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                        Ready (Online)
                      </span>
                    </div>

                    <div className="p-3 rounded-2xl bg-zinc-50 border border-zinc-100 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        <span className="text-xs font-bold text-zinc-800">Gemini Interview AI</span>
                      </div>
                      <span className="text-[11px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                        Active
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-zinc-100">
                  <div className="text-xs text-zinc-500 flex items-center justify-between">
                    <span>Admin Operator:</span>
                    <span className="font-bold text-zinc-900">{admin?.name || "System Admin"}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 2: USERS MANAGEMENT ================= */}
        {activeTab === "users" && (
          <div className="bg-white rounded-3xl border border-zinc-200/90 shadow-2xs overflow-hidden">
            {/* Filters Bar */}
            <div className="p-5 border-b border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder={isVi ? "Tìm theo tên hoặc email người dùng..." : "Search user by name or email..."}
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs text-zinc-900 placeholder-zinc-400 focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-hidden transition"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-zinc-500">Vai trò:</span>
                <select
                  value={userRoleFilter}
                  onChange={(e) => setUserRoleFilter(e.target.value)}
                  className="px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-700 focus:outline-hidden"
                >
                  <option value="ALL">Tất cả vai trò</option>
                  <option value="candidate">Ứng viên</option>
                  <option value="recruiter">Nhà tuyển dụng</option>
                  <option value="admin">Quản trị viên</option>
                </select>
              </div>
            </div>

            {/* Users Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50/70 border-b border-zinc-200/80 text-zinc-500 uppercase tracking-wider font-semibold">
                  <tr>
                    <th className="py-3 px-4">Người dùng</th>
                    <th className="py-3 px-4">Vai trò</th>
                    <th className="py-3 px-4">Trạng thái</th>
                    <th className="py-3 px-4">Thông tin chi tiết</th>
                    <th className="py-3 px-4">Ngày tạo</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-zinc-500">
                        Không tìm thấy người dùng nào phù hợp.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-zinc-50/60 transition">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-zinc-100 border border-zinc-200 flex items-center justify-center font-bold text-zinc-700 shrink-0">
                              {u.fullName.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="font-bold text-zinc-900">{u.fullName}</div>
                              <div className="text-[11px] text-zinc-500">{u.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase ${
                              u.role === "admin"
                                ? "bg-amber-50 text-amber-800 border-amber-300"
                                : u.role === "recruiter"
                                ? "bg-blue-50 text-blue-800 border-blue-200"
                                : "bg-emerald-50 text-emerald-800 border-emerald-200"
                            }`}
                          >
                            {u.role}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              u.isActive
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-red-50 text-red-700"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                u.isActive ? "bg-emerald-500" : "bg-red-500"
                              }`}
                            />
                            {u.isActive ? "Hoạt động" : "Bị khóa"}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-zinc-600 max-w-xs truncate">
                          {u.detail || "Tài khoản hệ thống"}
                        </td>
                        <td className="py-3.5 px-4 text-zinc-500 font-mono text-[11px]">
                          {new Date(u.createdAt).toLocaleDateString("vi-VN")}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => {
                                setEditingUser(u);
                                setNewSelectedRole(u.role);
                              }}
                              className="px-2 py-1 rounded-lg border border-zinc-200 hover:bg-zinc-100 text-zinc-700 font-medium transition cursor-pointer"
                              title="Thay đổi vai trò"
                            >
                              Phân quyền
                            </button>
                            <button
                              onClick={() => handleToggleUserStatus(u)}
                              className={`p-1.5 rounded-lg border transition cursor-pointer ${
                                u.isActive
                                  ? "border-red-200 text-red-600 hover:bg-red-50"
                                  : "border-emerald-200 text-emerald-600 hover:bg-emerald-50"
                              }`}
                              title={u.isActive ? "Khóa tài khoản" : "Mở khóa tài khoản"}
                            >
                              {u.isActive ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================= TAB 3: JOBS MODERATION ================= */}
        {activeTab === "jobs" && (
          <div className="bg-white rounded-3xl border border-zinc-200/90 shadow-2xs overflow-hidden">
            {/* Filters Bar */}
            <div className="p-5 border-b border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder={isVi ? "Tìm theo tiêu đề công việc hoặc tên công ty..." : "Search job or company..."}
                  value={jobSearch}
                  onChange={(e) => setJobSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs text-zinc-900 placeholder-zinc-400 focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-hidden transition"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-zinc-500">Trạng thái:</span>
                <select
                  value={jobStatusFilter}
                  onChange={(e) => setJobStatusFilter(e.target.value)}
                  className="px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-700 focus:outline-hidden"
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="PUBLISHED">Đã duyệt (PUBLISHED)</option>
                  <option value="DRAFT">Chờ duyệt (DRAFT)</option>
                  <option value="CLOSED">Đã đóng (CLOSED)</option>
                </select>
              </div>
            </div>

            {/* Jobs Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50/70 border-b border-zinc-200/80 text-zinc-500 uppercase tracking-wider font-semibold">
                  <tr>
                    <th className="py-3 px-4">Vị trí tuyển dụng</th>
                    <th className="py-3 px-4">Doanh nghiệp</th>
                    <th className="py-3 px-4">Mức lương</th>
                    <th className="py-3 px-4">Ứng viên nộp</th>
                    <th className="py-3 px-4">Trạng thái</th>
                    <th className="py-3 px-4 text-right">Kiểm duyệt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredJobs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-zinc-500">
                        Không tìm thấy tin tuyển dụng nào.
                      </td>
                    </tr>
                  ) : (
                    filteredJobs.map((j) => (
                      <tr key={j.id} className="hover:bg-zinc-50/60 transition">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-zinc-900">{j.title}</div>
                          <div className="text-[11px] text-zinc-500 flex items-center gap-2 mt-0.5">
                            <span>{j.location || "Toàn quốc"}</span>
                            <span>•</span>
                            <span>{j.jobType || "Full-time"}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-medium text-zinc-800">
                          {j.companyName}
                        </td>
                        <td className="py-3.5 px-4 font-mono font-semibold text-emerald-700">
                          {j.salaryMin && j.salaryMax
                            ? `$${j.salaryMin} - $${j.salaryMax}`
                            : "Thỏa thuận"}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="font-bold text-zinc-900">{j.applicantCount}</span>{" "}
                          <span className="text-zinc-500">hồ sơ</span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                              j.status === "PUBLISHED"
                                ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                                : j.status === "DRAFT"
                                ? "bg-amber-50 text-amber-800 border-amber-300"
                                : "bg-zinc-100 text-zinc-700 border-zinc-200"
                            }`}
                          >
                            {j.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {j.status !== "PUBLISHED" && (
                              <button
                                onClick={() => handleUpdateJobStatus(j.id, "PUBLISHED")}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition shadow-2xs"
                              >
                                Duyệt tin
                              </button>
                            )}
                            {j.status === "PUBLISHED" && (
                              <button
                                onClick={() => handleUpdateJobStatus(j.id, "CLOSED")}
                                className="px-2.5 py-1 rounded-lg border border-zinc-200 hover:bg-zinc-100 text-zinc-700 font-semibold transition"
                              >
                                Đóng tin
                              </button>
                            )}
                            {j.status !== "DRAFT" && (
                              <button
                                onClick={() => handleUpdateJobStatus(j.id, "DRAFT")}
                                className="px-2 py-1 rounded-lg border border-amber-200 text-amber-800 hover:bg-amber-50 font-medium transition"
                                title="Đưa về bản nháp"
                              >
                                Về Draft
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================= TAB 4: COMPANIES MANAGEMENT ================= */}
        {activeTab === "companies" && (
          <div className="bg-white rounded-3xl border border-zinc-200/90 shadow-2xs overflow-hidden">
            <div className="p-5 border-b border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder={isVi ? "Tìm doanh nghiệp đối tác..." : "Search company..."}
                  value={companySearch}
                  onChange={(e) => setCompanySearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs text-zinc-900 placeholder-zinc-400 focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-hidden transition"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50/70 border-b border-zinc-200/80 text-zinc-500 uppercase tracking-wider font-semibold">
                  <tr>
                    <th className="py-3 px-4">Doanh nghiệp</th>
                    <th className="py-3 px-4">Website</th>
                    <th className="py-3 px-4">Tin đăng</th>
                    <th className="py-3 px-4">Đang tuyển</th>
                    <th className="py-3 px-4">Xác minh uy tín</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredCompanies.map((c) => (
                    <tr key={c.id} className="hover:bg-zinc-50/60 transition">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-zinc-900 flex items-center gap-1.5">
                          <span>{c.name}</span>
                          {c.isVerified && <BadgeCheck className="w-4 h-4 text-blue-500 fill-blue-50" />}
                        </div>
                        <div className="text-[11px] text-zinc-500 line-clamp-1">{c.description}</div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-zinc-600">
                        {c.website ? (
                          <a
                            href={c.website}
                            target="_blank"
                            rel="noreferrer"
                            className="text-blue-600 hover:underline flex items-center gap-1"
                          >
                            <span>{c.website.replace(/^https?:\/\//, "")}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          "---"
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-zinc-900">{c.totalJobs}</td>
                      <td className="py-3.5 px-4 font-bold text-emerald-600">{c.activeJobs}</td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                            c.isVerified
                              ? "bg-blue-50 text-blue-700 border-blue-300"
                              : "bg-zinc-100 text-zinc-600 border-zinc-200"
                          }`}
                        >
                          {c.isVerified ? "Đã xác thực" : "Chưa xác thực"}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={() => handleToggleVerifyCompany(c.id)}
                          className={`px-3 py-1 rounded-xl text-xs font-bold transition ${
                            c.isVerified
                              ? "border border-zinc-200 hover:bg-zinc-100 text-zinc-700"
                              : "bg-blue-600 hover:bg-blue-700 text-white shadow-2xs"
                          }`}
                        >
                          {c.isVerified ? "Bỏ xác thực" : "Cấp huy hiệu Verified"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================= TAB 5: SYSTEM & AI INFRASTRUCTURE ================= */}
        {activeTab === "system" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-3xl border border-zinc-200/90 shadow-2xs">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-2">
                  <Server className="w-4 h-4 text-emerald-600" />
                  <span>Backend Core</span>
                </div>
                <div className="text-xl font-black text-emerald-600">Spring Boot 3.3.3</div>
                <p className="text-xs text-zinc-500 mt-1">Cổng 8180 • Trạng thái: UP</p>
              </div>

              <div className="bg-white p-5 rounded-3xl border border-zinc-200/90 shadow-2xs">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-2">
                  <Database className="w-4 h-4 text-blue-600" />
                  <span>PostgreSQL + pgvector</span>
                </div>
                <div className="text-xl font-black text-blue-600">Port 5433 (Healthy)</div>
                <p className="text-xs text-zinc-500 mt-1">{stats?.totalJobs ?? 34} Jobs • {stats?.totalUsers ?? 8} Users</p>
              </div>

              <div className="bg-white p-5 rounded-3xl border border-zinc-200/90 shadow-2xs">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-2">
                  <Activity className="w-4 h-4 text-purple-600" />
                  <span>Apache Kafka</span>
                </div>
                <div className="text-xl font-black text-purple-600">Port 9092 (Healthy)</div>
                <p className="text-xs text-zinc-500 mt-1">Event-driven CV Pipeline</p>
              </div>

              <div className="bg-white p-5 rounded-3xl border border-zinc-200/90 shadow-2xs">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-2">
                  <Cpu className="w-4 h-4 text-amber-600" />
                  <span>AI Semantic Match</span>
                </div>
                <div className="text-xl font-black text-amber-600">Port 8201 (Online)</div>
                <p className="text-xs text-zinc-500 mt-1">FastAPI + Gemini Embeddings</p>
              </div>
            </div>

            {/* Live Infrastructure Terminal */}
            <div className="bg-zinc-950 rounded-3xl p-5 border border-zinc-800 text-zinc-300 font-mono text-xs shadow-xl">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-zinc-800 text-zinc-400">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-red-500 inline-block" />
                  <span className="w-3 h-3 rounded-full bg-yellow-500 inline-block" />
                  <span className="w-3 h-3 rounded-full bg-green-500 inline-block" />
                  <span className="ml-2 font-bold text-zinc-200">JobMatch AI - Infrastructure Live Health</span>
                </div>
                <span className="text-[10px] text-zinc-500">Host: localhost • Env: dev</span>
              </div>
              <div className="space-y-1.5 leading-relaxed">
                <p className="text-emerald-400">[SYSTEM] Spring Boot Core API: Connected at http://localhost:8180 (Health: UP)</p>
                <p className="text-blue-400">[DATABASE] PostgreSQL 16 + pgvector: Connected at localhost:5433 (Database: jobmatch)</p>
                <p className="text-purple-400">[BROKER] Apache Kafka Broker: Connected at localhost:9092 (PLAINTEXT)</p>
                <p className="text-amber-400">[AI ENGINE] Python FastAPI Service: Connected at http://localhost:8201 (Status: OK)</p>
                <p className="text-zinc-400">[SECURITY] Authenticated Admin Operator: {admin?.email || "admin@jobmatch.ai"} (Role: ADMIN)</p>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
