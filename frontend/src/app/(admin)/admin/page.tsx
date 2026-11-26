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
  Trash2,
  Plus,
  Edit3,
  Eye,
  FileCheck,
  Layers,
  BarChart3,
  GraduationCap,
  Award,
  Mail,
  MapPin,
  Calendar,
  X,
  Menu,
  Target,
  Wallet,
  Coins,
  Receipt,
} from "lucide-react";
import AdminRevenueTab from "@/components/admin/AdminRevenueTab";
import AdminAiCostTab from "@/components/admin/AdminAiCostTab";
import AdminTransactionsTab from "@/components/admin/AdminTransactionsTab";
import { useAppStore } from "@/store/useAppStore";
import {
  AdminApplication,
  AdminCompany,
  AdminJob,
  AdminSkillMarket,
  AdminStats,
  AdminUser,
  AdminUserProfile,
  UserRole,
} from "@/types";
import {
  getAdminStatsApi,
  getAdminUsersApi,
  getAdminUserDetailApi,
  toggleUserStatusApi,
  updateUserRoleApi,
  getAdminJobsApi,
  updateAdminJobStatusApi,
  deleteAdminJobApi,
  getAdminApplicationsApi,
  updateAdminApplicationStatusApi,
  deleteAdminApplicationApi,
  getAdminCompaniesApi,
  createAdminCompanyApi,
  updateAdminCompanyApi,
  deleteAdminCompanyApi,
  getAdminSkillMarketApi,
  getAdminSystemHealthApi,
  AdminSystemHealthResponse,
} from "@/lib/api/admin";

type AdminTab =
  | "overview"
  | "revenue"
  | "ai-cost"
  | "transactions"
  | "users"
  | "jobs"
  | "applications"
  | "companies"
  | "skills"
  | "system";

export default function AdminDashboardPage() {
  const { currentRole, admin, language, isAuthenticated, openAuthModal } = useAppStore();
  const isVi = language === "vi";

  // Tab state
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);

  // Data states
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [jobs, setJobs] = useState<AdminJob[]>([]);
  const [applications, setApplications] = useState<AdminApplication[]>([]);
  const [companies, setCompanies] = useState<AdminCompany[]>([]);
  const [skillMarket, setSkillMarket] = useState<AdminSkillMarket[]>([]);
  const [systemHealth, setSystemHealth] = useState<AdminSystemHealthResponse | null>(null);
  const [checkingHealth, setCheckingHealth] = useState<boolean>(false);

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
  const [appSearch, setAppSearch] = useState("");
  const [appStatusFilter, setAppStatusFilter] = useState<string>("ALL");
  const [companySearch, setCompanySearch] = useState("");

  // Modals & Inspection states
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [newSelectedRole, setNewSelectedRole] = useState<UserRole>("candidate");

  const [inspectingProfile, setInspectingProfile] = useState<AdminUserProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState<boolean>(false);

  const [editingApp, setEditingApp] = useState<AdminApplication | null>(null);
  const [newAppStatus, setNewAppStatus] = useState<AdminApplication["status"]>("APPLIED");

  const [companyModal, setCompanyModal] = useState<{ mode: "create" | "edit"; company?: AdminCompany } | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [companyDescription, setCompanyDescription] = useState("");

  const [deleteConfirm, setDeleteConfirm] = useState<{
    type: "job" | "application" | "company";
    id: string;
    title: string;
  } | null>(null);

  // Toast auto-clear
  useEffect(() => {
    if (actionMessage) {
      const timer = setTimeout(() => setActionMessage(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [actionMessage]);

  const refreshSystemHealth = async () => {
    try {
      setCheckingHealth(true);
      const health = await getAdminSystemHealthApi();
      setSystemHealth(health);
    } catch (err) {
      console.warn("Failed to probe system health:", err);
    } finally {
      setCheckingHealth(false);
    }
  };

  // Load all admin data directly from database via backend
  const loadAdminData = async () => {
    try {
      setRefreshing(true);
      setLoadError(null);
      const [statsData, usersData, jobsData, appsData, companiesData, skillsData, healthData] = await Promise.all([
        getAdminStatsApi(),
        getAdminUsersApi(),
        getAdminJobsApi(),
        getAdminApplicationsApi(),
        getAdminCompaniesApi(),
        getAdminSkillMarketApi(),
        getAdminSystemHealthApi().catch(() => null),
      ]);
      setStats(statsData);
      setUsers(usersData);
      setJobs(jobsData);
      setApplications(appsData);
      setCompanies(companiesData);
      setSkillMarket(skillsData);
      if (healthData) setSystemHealth(healthData);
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

  // Filtered Applications
  const filteredApplications = useMemo(() => {
    return applications.filter((a) => {
      const matchSearch =
        a.candidateName.toLowerCase().includes(appSearch.toLowerCase()) ||
        a.jobTitle.toLowerCase().includes(appSearch.toLowerCase()) ||
        a.companyName.toLowerCase().includes(appSearch.toLowerCase());
      const matchStatus = appStatusFilter === "ALL" || a.status === appStatusFilter;
      return matchSearch && matchStatus;
    });
  }, [applications, appSearch, appStatusFilter]);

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

  const handleInspectUserProfile = async (userId: string) => {
    try {
      setLoadingProfile(true);
      const detail = await getAdminUserDetailApi(userId);
      setInspectingProfile(detail);
    } catch (err: any) {
      setActionMessage({
        type: "error",
        text: isVi ? "Không thể tải hồ sơ chi tiết người dùng." : "Failed to load user profile.",
      });
    } finally {
      setLoadingProfile(false);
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

  // Application Actions
  const handleSaveAppStatus = async () => {
    if (!editingApp) return;
    try {
      const updated = await updateAdminApplicationStatusApi(editingApp.id, newAppStatus);
      setApplications((prev) =>
        prev.map((a) => (a.id === editingApp.id ? { ...a, status: updated.status } : a))
      );
      setActionMessage({
        type: "success",
        text: isVi
          ? `Đã chuyển hồ sơ ứng tuyển sang trạng thái [${newAppStatus}].`
          : `Application status updated to [${newAppStatus}].`,
      });
      setEditingApp(null);
    } catch {
      setActionMessage({
        type: "error",
        text: isVi ? "Không thể cập nhật hồ sơ ứng tuyển." : "Failed to update application status.",
      });
    }
  };

  // Company Actions
  const handleOpenCompanyModal = (mode: "create" | "edit", comp?: AdminCompany) => {
    setCompanyModal({ mode, company: comp });
    if (mode === "edit" && comp) {
      setCompanyName(comp.name);
      setCompanyWebsite(comp.website || "");
      setCompanyDescription(comp.description || "");
    } else {
      setCompanyName("");
      setCompanyWebsite("");
      setCompanyDescription("");
    }
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) return;

    try {
      if (companyModal?.mode === "create") {
        const created = await createAdminCompanyApi({
          name: companyName.trim(),
          website: companyWebsite.trim() || undefined,
          description: companyDescription.trim() || undefined,
        });
        setCompanies((prev) => [created, ...prev]);
        setActionMessage({
          type: "success",
          text: isVi ? `Đã tạo mới doanh nghiệp ${created.name} thành công.` : `Company ${created.name} created.`,
        });
      } else if (companyModal?.mode === "edit" && companyModal.company) {
        const updated = await updateAdminCompanyApi(companyModal.company.id, {
          name: companyName.trim(),
          website: companyWebsite.trim() || undefined,
          description: companyDescription.trim() || undefined,
        });
        setCompanies((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        setActionMessage({
          type: "success",
          text: isVi ? `Đã cập nhật doanh nghiệp ${updated.name}.` : `Company ${updated.name} updated.`,
        });
      }
      setCompanyModal(null);
    } catch {
      setActionMessage({
        type: "error",
        text: isVi ? "Không thể lưu thông tin doanh nghiệp." : "Failed to save company.",
      });
    }
  };

  // Delete Action Dispatcher
  const handleConfirmDelete = async () => {
    if (!deleteConfirm) return;
    try {
      if (deleteConfirm.type === "job") {
        await deleteAdminJobApi(deleteConfirm.id);
        setJobs((prev) => prev.filter((j) => j.id !== deleteConfirm.id));
        setActionMessage({
          type: "success",
          text: isVi ? "Đã xóa tin tuyển dụng khỏi hệ thống." : "Job posting deleted.",
        });
      } else if (deleteConfirm.type === "application") {
        await deleteAdminApplicationApi(deleteConfirm.id);
        setApplications((prev) => prev.filter((a) => a.id !== deleteConfirm.id));
        setActionMessage({
          type: "success",
          text: isVi ? "Đã xóa đơn ứng tuyển thành công." : "Application record deleted.",
        });
      } else if (deleteConfirm.type === "company") {
        await deleteAdminCompanyApi(deleteConfirm.id);
        setCompanies((prev) => prev.filter((c) => c.id !== deleteConfirm.id));
        setActionMessage({
          type: "success",
          text: isVi ? "Đã xóa doanh nghiệp khỏi hệ thống." : "Company deleted.",
        });
      }
      setDeleteConfirm(null);
    } catch (err: any) {
      setActionMessage({
        type: "error",
        text: isVi ? "Không thể xóa mục đã chọn (vui lòng kiểm tra ràng buộc dữ liệu)." : "Delete operation failed.",
      });
    }
  };

  const navItems = [
    {
      id: "overview" as AdminTab,
      labelVi: "Tổng quan Hệ thống",
      labelEn: "System Overview",
      descVi: "Chỉ số, tiến trình & luồng dữ liệu",
      descEn: "Metrics, pipeline & live stream",
      icon: Activity,
      badge: null,
      badgeColor: "",
    },
    {
      id: "revenue" as AdminTab,
      labelVi: "Quản lý Doanh thu",
      labelEn: "Revenue Analytics",
      descVi: "Doanh thu PayOS, biên lợi nhuận & gói",
      descEn: "PayOS revenue, margin & plans",
      icon: Wallet,
      badge: null,
      badgeColor: "",
    },
    {
      id: "ai-cost" as AdminTab,
      labelVi: "Chi phí AI & Token",
      labelEn: "AI Cost & Tokens",
      descVi: "Token Gemini, Live S2S & cảnh báo lỗ",
      descEn: "Gemini tokens, S2S & burn alerts",
      icon: Coins,
      badge: null,
      badgeColor: "",
    },
    {
      id: "transactions" as AdminTab,
      labelVi: "Giao dịch & Webhook",
      labelEn: "Transactions & Logs",
      descVi: "Đơn hàng, đối soát & log PayOS",
      descEn: "Orders, reconcile & PayOS logs",
      icon: Receipt,
      badge: null,
      badgeColor: "",
    },
    {
      id: "users" as AdminTab,
      labelVi: "Quản lý Người dùng",
      labelEn: "Users Management",
      descVi: "Phân quyền & xem hồ sơ CV",
      descEn: "Roles & profile inspection",
      icon: Users,
      badge: users.length,
      badgeColor: "bg-blue-100 text-blue-800",
    },
    {
      id: "jobs" as AdminTab,
      labelVi: "Kiểm duyệt Việc làm",
      labelEn: "Jobs Moderation",
      descVi: "Duyệt & đóng tin tuyển dụng",
      descEn: "Moderate job postings",
      icon: Briefcase,
      badge: jobs.length,
      badgeColor: "bg-amber-100 text-amber-800",
    },
    {
      id: "applications" as AdminTab,
      labelVi: "Hồ sơ Ứng tuyển (ATS)",
      labelEn: "Applications (ATS)",
      descVi: "Phễu tuyển dụng & Match Score",
      descEn: "ATS pipeline & AI Match %",
      icon: Layers,
      badge: applications.length,
      badgeColor: "bg-purple-100 text-purple-800",
    },
    {
      id: "companies" as AdminTab,
      labelVi: "Doanh nghiệp & Đối tác",
      labelEn: "Companies & Partners",
      descVi: "Quản lý doanh nghiệp đối tác",
      descEn: "Partner organizations",
      icon: Building2,
      badge: companies.length,
      badgeColor: "bg-zinc-200 text-zinc-800",
    },
    {
      id: "skills" as AdminTab,
      labelVi: "Thị trường Kỹ năng AI",
      labelEn: "AI & Skills Analytics",
      descVi: "Tương quan Cung vs Cầu",
      descEn: "Supply vs Demand gap",
      icon: BarChart3,
      badge: null,
      badgeColor: "",
    },
    {
      id: "system" as AdminTab,
      labelVi: "Hạ tầng Dịch vụ",
      labelEn: "Infrastructure Health",
      descVi: "Kiểm tra sức khỏe 5 dịch vụ & hạ tầng",
      descEn: "Live health of 5 services & infra",
      icon: Server,
      badge: systemHealth
        ? `${systemHealth.services.filter((s) => s.status === "UP").length}/${systemHealth.services.length}`
        : "...",
      badgeColor:
        systemHealth && systemHealth.services.every((s) => s.status === "UP")
          ? "bg-emerald-100 text-emerald-800"
          : "bg-amber-100 text-amber-800",
    },
  ];

  const currentNav = navItems.find((n) => n.id === activeTab) || navItems[0];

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

      {/* Candidate / Recruiter Profile Inspection Modal */}
      {inspectingProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-2xl max-h-[85vh] rounded-3xl p-6 shadow-2xl border border-zinc-200 overflow-y-auto animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-zinc-100 mb-5">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold text-lg">
                  {inspectingProfile.fullName.charAt(0)}
                </div>
                <div>
                  <h3 className="font-bold text-zinc-900 text-base">{inspectingProfile.fullName}</h3>
                  <div className="flex items-center gap-2 text-xs text-zinc-500">
                    <span>{inspectingProfile.email}</span>
                    <span>•</span>
                    <span className="font-semibold text-amber-700 uppercase">[{inspectingProfile.role}]</span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setInspectingProfile(null)}
                className="p-2 rounded-xl hover:bg-zinc-100 text-zinc-400 hover:text-zinc-600 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {inspectingProfile.role === "candidate" ? (
              <div className="space-y-5 text-xs text-zinc-700">
                {/* Headline & Summary */}
                <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-100">
                  <div className="font-bold text-zinc-900 text-sm">{inspectingProfile.headline || "Chuyên viên"}</div>
                  <div className="text-zinc-500 mt-1 flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{inspectingProfile.location || "Chưa cập nhật vị trí"}</span>
                  </div>
                  {inspectingProfile.summary && (
                    <p className="mt-2.5 text-zinc-600 leading-relaxed border-t border-zinc-200/60 pt-2">
                      {inspectingProfile.summary}
                    </p>
                  )}
                </div>

                {/* Candidate Skills */}
                <div>
                  <h4 className="font-bold text-zinc-900 mb-2 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    <span>Kỹ năng năng lực ({inspectingProfile.skills?.length || 0})</span>
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {(inspectingProfile.skills || []).length === 0 ? (
                      <span className="text-zinc-400">Chưa khai báo kỹ năng</span>
                    ) : (
                      inspectingProfile.skills?.map((s, i) => (
                        <span key={i} className="px-2.5 py-1 rounded-xl bg-blue-50 text-blue-700 font-semibold border border-blue-200">
                          {s}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                {/* Candidate CV Files */}
                <div>
                  <h4 className="font-bold text-zinc-900 mb-2 flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-purple-600" />
                    <span>Tệp CV Đã Tải Lên ({inspectingProfile.cvs?.length || 0})</span>
                  </h4>
                  <div className="space-y-1.5">
                    {(inspectingProfile.cvs || []).length === 0 ? (
                      <div className="p-3 rounded-xl bg-zinc-50 text-zinc-400">Ứng viên chưa tải tệp CV nào lên hệ thống.</div>
                    ) : (
                      inspectingProfile.cvs?.map((cv) => (
                        <div key={cv.id} className="p-2.5 rounded-xl border border-zinc-200 flex items-center justify-between bg-zinc-50/50">
                          <span className="font-medium text-zinc-800">{cv.originalFilename}</span>
                          <span className="text-[10px] text-zinc-400 font-mono">{cv.createdAt?.substring(0, 10)}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Candidate Experiences */}
                {inspectingProfile.experiences && inspectingProfile.experiences.length > 0 && (
                  <div>
                    <h4 className="font-bold text-zinc-900 mb-2 flex items-center gap-1.5">
                      <Briefcase className="w-4 h-4 text-emerald-600" />
                      <span>Kinh nghiệm làm việc</span>
                    </h4>
                    <div className="space-y-2">
                      {inspectingProfile.experiences.map((exp, i) => (
                        <div key={i} className="p-3 rounded-xl border border-zinc-200 bg-white">
                          <div className="font-bold text-zinc-900">{exp.title} • {exp.companyName}</div>
                          <div className="text-[10px] text-zinc-400">{exp.startedOn} - {exp.endedOn}</div>
                          {exp.description && <p className="mt-1 text-zinc-600">{exp.description}</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4 text-xs text-zinc-700">
                <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-100">
                  <h4 className="font-bold text-zinc-900 text-sm">{inspectingProfile.companyName || "Chưa gán công ty"}</h4>
                  {inspectingProfile.companyWebsite && (
                    <a href={inspectingProfile.companyWebsite} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline mt-1 block">
                      {inspectingProfile.companyWebsite}
                    </a>
                  )}
                  {inspectingProfile.companyDescription && (
                    <p className="mt-2 text-zinc-600 leading-relaxed">{inspectingProfile.companyDescription}</p>
                  )}
                  <div className="mt-3 pt-3 border-t border-zinc-200 flex items-center gap-2">
                    <span className="font-semibold text-zinc-800">Tổng tin đã đăng:</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">
                      {inspectingProfile.totalJobsPosted || 0} tin tuyển dụng
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Application Status Moderation Modal */}
      {editingApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-zinc-200 animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2.5 rounded-2xl bg-purple-100 text-purple-800">
                <FileCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-zinc-900 text-base">
                  {isVi ? "Kiểm duyệt Trạng thái Ứng tuyển" : "Moderate Application Status"}
                </h3>
                <p className="text-xs text-zinc-500">{editingApp.candidateName} ➔ {editingApp.jobTitle}</p>
              </div>
            </div>

            <label className="block text-xs font-semibold text-zinc-700 mb-2">
              {isVi ? "Chọn trạng thái tuyển dụng mới:" : "Select new recruitment status:"}
            </label>
            <div className="grid grid-cols-2 gap-2 mb-6">
              {[
                { key: "APPLIED", label: "Đã nộp đơn" },
                { key: "SCREENING", label: "Đang sàng lọc" },
                { key: "SHORTLISTED", label: "Vào vòng trong" },
                { key: "INTERVIEW", label: "Mời phỏng vấn" },
                { key: "ACCEPTED", label: "Đã trúng tuyển" },
                { key: "REJECTED", label: "Từ chối" },
              ].map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setNewAppStatus(s.key as any)}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition ${
                    newAppStatus === s.key
                      ? "border-purple-600 bg-purple-50 text-purple-900 ring-1 ring-purple-600"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingApp(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-600 hover:bg-zinc-100 transition"
              >
                {isVi ? "Hủy" : "Cancel"}
              </button>
              <button
                type="button"
                onClick={handleSaveAppStatus}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white shadow-sm transition"
              >
                {isVi ? "Cập nhật trạng thái" : "Update Status"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Company Create / Edit Modal */}
      {companyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs">
          <form onSubmit={handleSaveCompany} className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-zinc-200 animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2.5 rounded-2xl bg-blue-100 text-blue-800">
                <Building2 className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-zinc-900 text-base">
                {companyModal.mode === "create" ? (isVi ? "Thêm Doanh Nghiệp Mới" : "New Company") : (isVi ? "Chỉnh Sửa Doanh Nghiệp" : "Edit Company")}
              </h3>
            </div>

            <div className="space-y-3.5 mb-6 text-xs">
              <div>
                <label className="block font-semibold text-zinc-700 mb-1">
                  {isVi ? "Tên doanh nghiệp *" : "Company Name *"}
                </label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="VD: TechNova Corporation"
                  className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl focus:bg-white focus:border-blue-500 outline-hidden"
                />
              </div>

              <div>
                <label className="block font-semibold text-zinc-700 mb-1">
                  {isVi ? "Địa chỉ Website" : "Website URL"}
                </label>
                <input
                  type="url"
                  value={companyWebsite}
                  onChange={(e) => setCompanyWebsite(e.target.value)}
                  placeholder="https://company.vn"
                  className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl focus:bg-white focus:border-blue-500 outline-hidden"
                />
              </div>

              <div>
                <label className="block font-semibold text-zinc-700 mb-1">
                  {isVi ? "Mô tả lĩnh vực hoạt động" : "Description"}
                </label>
                <textarea
                  rows={3}
                  value={companyDescription}
                  onChange={(e) => setCompanyDescription(e.target.value)}
                  placeholder="Mô tả ngắn gọn về quy mô, sản phẩm..."
                  className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl focus:bg-white focus:border-blue-500 outline-hidden resize-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCompanyModal(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-600 hover:bg-zinc-100 transition"
              >
                {isVi ? "Hủy" : "Cancel"}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition"
              >
                {isVi ? "Lưu thông tin" : "Save"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-zinc-200 text-center animate-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-3.5">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="font-bold text-zinc-900 text-base mb-1.5">
              {isVi ? "Xác nhận xóa vĩnh viễn?" : "Confirm Permanent Deletion"}
            </h3>
            <p className="text-xs text-zinc-500 mb-5 leading-relaxed">
              Bạn có chắc chắn muốn xóa <span className="font-semibold text-zinc-800">"{deleteConfirm.title}"</span>? Hành động này sẽ cập nhật cơ sở dữ liệu và không thể hoàn tác.
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-600 hover:bg-zinc-100 transition"
              >
                {isVi ? "Hủy bỏ" : "Cancel"}
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-700 text-white shadow-sm transition"
              >
                {isVi ? "Đồng ý xóa" : "Delete"}
              </button>
            </div>
          </div>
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
          <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            PostgreSQL
          </span>
          <button
            onClick={loadAdminData}
            disabled={refreshing}
            title={isVi ? "Đồng bộ Database" : "Sync Database"}
            className="p-2 rounded-xl border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 transition cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-amber-600" : ""}`} />
          </button>
        </div>
      </div>

      {/* Mobile Drawer (Backdrop + Slide-over sidebar) */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-zinc-950/60 backdrop-blur-xs transition-opacity"
            onClick={() => setMobileSidebarOpen(false)}
          />
          {/* Drawer content */}
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-2xl flex flex-col justify-between p-3.5 z-50 overflow-y-auto animate-in slide-in-from-left duration-200">
            <div>
              {/* Header */}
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
                  onClick={() => setMobileSidebarOpen(false)}
                  className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Status pill */}
              <div className="mb-2 px-1">
                <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-zinc-50 border border-zinc-200/80 text-[10px]">
                  <span className="font-semibold text-zinc-600 flex items-center gap-1.5">
                    <Database className="w-3 h-3 text-emerald-600" />
                    PostgreSQL 16
                  </span>
                  <span className="font-bold text-emerald-600 font-mono text-[10px]">Port 5433</span>
                </div>
              </div>

              {/* Navigation Items */}
              <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider px-2 mb-1.5">
                {isVi ? "Danh mục Quản trị" : "Admin Modules"}
              </div>
              <nav className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileSidebarOpen(false);
                      }}
                      title={isVi ? item.descVi : item.descEn}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                        isActive
                          ? "bg-amber-500/10 text-amber-950 font-bold border border-amber-500/30 shadow-2xs"
                          : "text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100 font-medium"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`p-1.5 rounded-lg transition shrink-0 ${
                            isActive
                              ? "bg-amber-500 text-slate-950 shadow-2xs"
                              : "bg-zinc-100 text-zinc-600"
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <span className="text-xs truncate">{isVi ? item.labelVi : item.labelEn}</span>
                      </div>
                      {item.badge !== null && (
                        <span
                          className={`text-[10px] font-bold font-mono px-1.5 py-0.2 rounded-full shrink-0 ${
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

            {/* Drawer Footer */}
            <div className="pt-2 mt-2 border-t border-zinc-100 space-y-2">
              <button
                onClick={() => {
                  loadAdminData();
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

              {/* Admin User Mini Card (Mobile) */}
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

      {/* Main Responsive Layout: Sticky Sidebar (Desktop) + Content */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-[calc(100vh-64px)]">
        {/* Desktop Vertical Sidebar (thanh navbar đứng bên cạnh) - Perfectly Aligned with Main Content */}
        <aside className="hidden lg:flex w-60 xl:w-64 shrink-0 border-r border-zinc-200/80 bg-white sticky top-16 h-[calc(100vh-64px)] flex-col px-3.5 pt-7 pb-6 z-20 select-none overflow-y-auto">
          <div>
            {/* Navigation Header Row - Aligned horizontally with Main Breadcrumb (Admin / ...) */}
            <div className="flex items-center justify-between px-2 mb-2">
              <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                {isVi ? "Danh mục Quản trị" : "Management"}
              </span>
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[9px] font-mono text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Port 5433
                </span>
                <button
                  onClick={loadAdminData}
                  disabled={refreshing}
                  title={isVi ? "Đồng bộ dữ liệu thời gian thực từ Database" : "Sync Realtime Database"}
                  className="p-1 rounded-md text-zinc-400 hover:text-amber-700 hover:bg-amber-50 transition cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3 h-3 ${refreshing ? "animate-spin text-amber-600" : ""}`} />
                </button>
              </div>
            </div>

            {/* Nav list - Directly aligned horizontally with "Tổng quan Hệ thống" heading */}
            <nav className="space-y-0.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveTab(item.id)}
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

            {/* Desktop Sidebar Bottom: Public portal + Admin profile (Placed directly under nav items) */}
            <div className="pt-2.5 mt-3 border-t border-zinc-200/80 space-y-1.5">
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

              {/* Admin User Mini Card */}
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
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 p-4 sm:p-5 lg:p-6 overflow-y-auto">
          {/* Content Header Banner */}
          <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-200/80">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500 mb-1">
                <span>Admin</span>
                <span>/</span>
                <span className="text-amber-700 font-bold">{isVi ? currentNav.labelVi : currentNav.labelEn}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-zinc-900 tracking-tight">
                {isVi ? currentNav.labelVi : currentNav.labelEn}
              </h1>
              <p className="text-xs text-zinc-500 mt-0.5">
                {isVi ? currentNav.descVi : currentNav.descEn} • Live PostgreSQL Data
              </p>
            </div>

            <div className="flex items-center gap-2">
              {activeTab === "companies" && (
                <button
                  onClick={() => handleOpenCompanyModal("create")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isVi ? "Thêm doanh nghiệp" : "Add Company"}</span>
                </button>
              )}

              <button
                onClick={loadAdminData}
                disabled={refreshing}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50 transition shadow-2xs cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-amber-600" : ""}`} />
                <span>{isVi ? "Làm mới dữ liệu" : "Refresh"}</span>
              </button>
            </div>
          </div>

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
                  {stats?.totalApplications ?? applications.length}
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

              {/* Right Col: Quick Status & Services Health (LIVE PROBE) */}
              <div className="bg-white rounded-3xl p-6 border border-zinc-200/90 shadow-2xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-2">
                      <Server className="w-4 h-4 text-emerald-600" />
                      <h3 className="font-bold text-zinc-900 text-sm sm:text-base">
                        {isVi ? "Tình trạng Cụm Dịch vụ" : "Live Service Health"}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={refreshSystemHealth}
                      disabled={checkingHealth}
                      className="p-1.5 rounded-lg border border-zinc-200 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50 transition cursor-pointer disabled:opacity-50"
                      title={isVi ? "Kiểm tra lại kết nối" : "Re-probe services"}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${checkingHealth ? "animate-spin text-amber-600" : ""}`} />
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {(systemHealth?.services || []).length === 0 ? (
                      <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-100 text-xs text-zinc-500 text-center">
                        {isVi ? "Đang kiểm tra trạng thái dịch vụ..." : "Probing services..."}
                      </div>
                    ) : (
                      systemHealth!.services.map((svc) => {
                        const isUp = svc.status === "UP";
                        return (
                          <div
                            key={svc.key}
                            className="p-3 rounded-2xl bg-zinc-50 border border-zinc-100 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  isUp ? "bg-emerald-500" : "bg-rose-500"
                                }`}
                              />
                              <span className="text-xs font-bold text-zinc-800 truncate">{svc.name}</span>
                            </div>
                            <span
                              className={`text-[11px] font-mono px-2 py-0.5 rounded-full border shrink-0 ${
                                isUp
                                  ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                                  : "text-rose-700 bg-rose-50 border-rose-200"
                              }`}
                            >
                              :{svc.port} {svc.status} ({svc.latencyMs}ms)
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-zinc-100">
                  <div className="text-xs text-zinc-500 flex items-center justify-between">
                    <span>Admin Operator:</span>
                    <span className="font-bold text-zinc-900">{admin?.name || "Administrator"}</span>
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
                          <div className="font-bold text-zinc-900">{u.fullName}</div>
                          <div className="text-zinc-500 font-mono text-[11px]">{u.email}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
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
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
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
                            {u.isActive ? "Hoạt động" : "Đã khóa"}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-zinc-600 max-w-xs truncate">
                          {u.detail || "---"}
                        </td>
                        <td className="py-3.5 px-4 text-zinc-500 font-mono text-[11px]">
                          {u.createdAt ? u.createdAt.substring(0, 10) : "---"}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Inspect Profile Button */}
                            <button
                              onClick={() => handleInspectUserProfile(u.id)}
                              title="Xem hồ sơ chi tiết (CV, Kỹ năng, Học vấn)"
                              className="p-1.5 rounded-lg border border-zinc-200 hover:bg-zinc-100 text-zinc-600 transition"
                            >
                              <Eye className="w-3.5 h-3.5 text-blue-600" />
                            </button>

                            {/* Change Role Button */}
                            <button
                              onClick={() => {
                                setEditingUser(u);
                                setNewSelectedRole(u.role);
                              }}
                              title="Đổi vai trò"
                              className="p-1.5 rounded-lg border border-zinc-200 hover:bg-zinc-100 text-zinc-600 transition"
                            >
                              <UserCheck className="w-3.5 h-3.5 text-amber-600" />
                            </button>

                            {/* Lock / Unlock Toggle */}
                            <button
                              onClick={() => handleToggleUserStatus(u)}
                              title={u.isActive ? "Khóa tài khoản" : "Mở khóa tài khoản"}
                              className={`p-1.5 rounded-lg border transition ${
                                u.isActive
                                  ? "border-zinc-200 hover:bg-red-50 text-red-600"
                                  : "border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700"
                              }`}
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
                  placeholder={isVi ? "Tìm theo tiêu đề hoặc tên công ty..." : "Search job or company..."}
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
                  <option value="PUBLISHED">PUBLISHED (Đã duyệt)</option>
                  <option value="DRAFT">DRAFT (Bản nháp)</option>
                  <option value="CLOSED">CLOSED (Đã đóng)</option>
                  <option value="ARCHIVED">ARCHIVED (Lưu trữ)</option>
                </select>
              </div>
            </div>

            {/* Jobs Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50/70 border-b border-zinc-200/80 text-zinc-500 uppercase tracking-wider font-semibold">
                  <tr>
                    <th className="py-3 px-4">Việc làm</th>
                    <th className="py-3 px-4">Doanh nghiệp</th>
                    <th className="py-3 px-4">Địa điểm & Loại</th>
                    <th className="py-3 px-4">Lượt nộp</th>
                    <th className="py-3 px-4">Trạng thái</th>
                    <th className="py-3 px-4 text-right">Kiểm duyệt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredJobs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-zinc-500">
                        Không tìm thấy tin tuyển dụng nào phù hợp.
                      </td>
                    </tr>
                  ) : (
                    filteredJobs.map((j) => (
                      <tr key={j.id} className="hover:bg-zinc-50/60 transition">
                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="font-bold text-zinc-900 line-clamp-1">{j.title}</div>
                          <div className="text-[11px] text-zinc-500 font-mono mt-0.5">
                            {j.salaryMin && j.salaryMax ? `${j.salaryMin.toLocaleString()} - ${j.salaryMax.toLocaleString()} ${j.salaryCurrency}` : "Thương lượng"}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-medium text-zinc-800">
                          {j.companyName}
                        </td>
                        <td className="py-3.5 px-4 text-zinc-600">
                          <div>{j.location || "Remote"}</div>
                          <div className="text-[10px] text-zinc-400 font-bold uppercase">{j.jobType} • {j.jobLevel}</div>
                        </td>
                        <td className="py-3.5 px-4 font-bold text-purple-700">
                          {j.applicantCount} hồ sơ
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
                          <div className="flex items-center justify-end gap-1.5">
                            {j.status !== "PUBLISHED" && (
                              <button
                                onClick={() => handleUpdateJobStatus(j.id, "PUBLISHED")}
                                className="px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition shadow-2xs"
                              >
                                Duyệt đăng
                              </button>
                            )}
                            {j.status === "PUBLISHED" && (
                              <button
                                onClick={() => handleUpdateJobStatus(j.id, "CLOSED")}
                                className="px-2.5 py-1 rounded-xl border border-zinc-200 hover:bg-zinc-100 text-zinc-700 font-semibold text-[11px] transition"
                              >
                                Đóng tin
                              </button>
                            )}
                            <button
                              onClick={() => setDeleteConfirm({ type: "job", id: j.id, title: j.title })}
                              title="Xóa tin vĩnh viễn"
                              className="p-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-600 transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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

        {/* ================= TAB 4: APPLICATIONS & ATS MODERATION ================= */}
        {activeTab === "applications" && (
          <div className="bg-white rounded-3xl border border-zinc-200/90 shadow-2xs overflow-hidden">
            {/* Filters Bar */}
            <div className="p-5 border-b border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder={isVi ? "Tìm theo tên ứng viên, việc làm hoặc công ty..." : "Search applicant or job..."}
                  value={appSearch}
                  onChange={(e) => setAppSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs text-zinc-900 placeholder-zinc-400 focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-hidden transition"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-zinc-500">Trạng thái:</span>
                <select
                  value={appStatusFilter}
                  onChange={(e) => setAppStatusFilter(e.target.value)}
                  className="px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-700 focus:outline-hidden"
                >
                  <option value="ALL">Tất cả giai đoạn</option>
                  <option value="APPLIED">APPLIED (Mới nộp)</option>
                  <option value="SCREENING">SCREENING (Đang lọc)</option>
                  <option value="SHORTLISTED">SHORTLISTED (Vào vòng trong)</option>
                  <option value="INTERVIEW">INTERVIEW (Phỏng vấn)</option>
                  <option value="ACCEPTED">ACCEPTED (Trúng tuyển)</option>
                  <option value="REJECTED">REJECTED (Từ chối)</option>
                </select>
              </div>
            </div>

            {/* Applications Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50/70 border-b border-zinc-200/80 text-zinc-500 uppercase tracking-wider font-semibold">
                  <tr>
                    <th className="py-3 px-4">Ứng viên nộp</th>
                    <th className="py-3 px-4">Việc làm & Công ty</th>
                    <th className="py-3 px-4">Điểm AI Match</th>
                    <th className="py-3 px-4">Tệp CV ứng tuyển</th>
                    <th className="py-3 px-4">Trạng thái ATS</th>
                    <th className="py-3 px-4 text-right">Điều phối</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredApplications.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-zinc-500">
                        Chưa có đơn ứng tuyển nào trên hệ thống.
                      </td>
                    </tr>
                  ) : (
                    filteredApplications.map((a) => (
                      <tr key={a.id} className="hover:bg-zinc-50/60 transition">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-zinc-900">{a.candidateName}</div>
                          <div className="text-[11px] text-zinc-500 font-mono">{a.candidateEmail}</div>
                        </td>
                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="font-semibold text-zinc-900 line-clamp-1">{a.jobTitle}</div>
                          <div className="text-zinc-500 text-[11px]">{a.companyName}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-black text-amber-600 text-sm">
                              {a.matchScore > 0 ? `${a.matchScore.toFixed(0)}%` : "N/A"}
                            </span>
                            {a.matchScore > 0 && (
                              <div className="w-16 h-2 rounded-full bg-zinc-200 overflow-hidden">
                                <div
                                  className="h-full bg-gradient-to-r from-amber-500 to-emerald-500 rounded-full"
                                  style={{ width: `${Math.min(100, a.matchScore)}%` }}
                                />
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[11px] text-zinc-600">
                          {a.cvOriginalName || "CV Trực Tuyến"}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                              a.status === "ACCEPTED"
                                ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                                : a.status === "INTERVIEW"
                                ? "bg-purple-50 text-purple-800 border-purple-300"
                                : a.status === "REJECTED"
                                ? "bg-red-50 text-red-800 border-red-300"
                                : "bg-blue-50 text-blue-800 border-blue-200"
                            }`}
                          >
                            {a.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => {
                                setEditingApp(a);
                                setNewAppStatus(a.status);
                              }}
                              className="px-2.5 py-1 rounded-xl border border-zinc-200 hover:bg-zinc-100 text-zinc-700 font-semibold text-[11px] transition"
                            >
                              Đổi trạng thái
                            </button>
                            <button
                              onClick={() => setDeleteConfirm({ type: "application", id: a.id, title: `${a.candidateName} - ${a.jobTitle}` })}
                              title="Xóa đơn ứng tuyển"
                              className="p-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-600 transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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

        {/* ================= TAB 5: COMPANIES MANAGEMENT ================= */}
        {activeTab === "companies" && (
          <div className="bg-white rounded-3xl border border-zinc-200/90 shadow-2xs overflow-hidden">
            {/* Header & Add Button */}
            <div className="p-5 border-b border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder={isVi ? "Tìm kiếm doanh nghiệp..." : "Search company..."}
                  value={companySearch}
                  onChange={(e) => setCompanySearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs text-zinc-900 placeholder-zinc-400 focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-hidden transition"
                />
              </div>

              <button
                onClick={() => handleOpenCompanyModal("create")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm transition"
              >
                <Plus className="w-4 h-4" />
                <span>{isVi ? "Thêm Doanh nghiệp Mới" : "New Partner"}</span>
              </button>
            </div>

            {/* Companies Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50/70 border-b border-zinc-200/80 text-zinc-500 uppercase tracking-wider font-semibold">
                  <tr>
                    <th className="py-3 px-4">Tên Doanh nghiệp</th>
                    <th className="py-3 px-4">Website</th>
                    <th className="py-3 px-4">Tổng tin đăng</th>
                    <th className="py-3 px-4">Trạng thái</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredCompanies.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-zinc-500">
                        Không tìm thấy doanh nghiệp nào phù hợp.
                      </td>
                    </tr>
                  ) : (
                    filteredCompanies.map((c) => (
                      <tr key={c.id} className="hover:bg-zinc-50/60 transition">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-zinc-900 text-sm">{c.name}</div>
                          <div className="text-[11px] text-zinc-500 line-clamp-1">{c.description || "Chưa có mô tả"}</div>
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
                        <td className="py-3.5 px-4 font-bold text-zinc-900">{c.totalJobs} tin</td>
                        <td className="py-3.5 px-4">
                          <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                            Đối tác chính thức
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleOpenCompanyModal("edit", c)}
                              title="Chỉnh sửa thông tin"
                              className="p-1.5 rounded-lg border border-zinc-200 hover:bg-zinc-100 text-zinc-600 transition"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setDeleteConfirm({ type: "company", id: c.id, title: c.name })}
                              title="Xóa doanh nghiệp"
                              className="p-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-600 transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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

        {/* ================= TAB 6: AI SKILL ANALYTICS ================= */}
        {activeTab === "skills" && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-3xl border border-zinc-200/90 shadow-2xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-base font-black text-zinc-900 tracking-tight flex items-center gap-2">
                    <Target className="w-5 h-5 text-amber-600" />
                    <span>Cung - Cầu Kỹ Năng Công Nghệ (Recruiter Demand vs Candidate Supply)</span>
                  </h3>
                  <p className="text-xs text-zinc-500 mt-1">
                    Thống kê trực tiếp từ các yêu cầu tuyển dụng (Job Requirements) và hồ sơ năng lực Ứng viên trong PostgreSQL.
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-50/70 border-b border-zinc-200/80 text-zinc-500 uppercase tracking-wider font-semibold">
                    <tr>
                      <th className="py-3 px-4">Kỹ năng Công nghệ</th>
                      <th className="py-3 px-4">Nhu cầu Tuyển dụng (Tin đăng)</th>
                      <th className="py-3 px-4">Nguồn cung Ứng viên (Hồ sơ)</th>
                      <th className="py-3 px-4">Tỷ lệ Cung/Cầu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {skillMarket.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-zinc-500">
                          Đang tổng hợp dữ liệu kỹ năng từ cơ sở dữ liệu...
                        </td>
                      </tr>
                    ) : (
                      skillMarket.map((s, idx) => (
                        <tr key={idx} className="hover:bg-zinc-50/60 transition">
                          <td className="py-3 px-4 font-bold text-zinc-900 flex items-center gap-2">
                            <span className="w-5 h-5 rounded-md bg-zinc-100 text-zinc-600 font-mono text-[10px] flex items-center justify-center font-bold">
                              {idx + 1}
                            </span>
                            <span>{s.skillName}</span>
                          </td>
                          <td className="py-3 px-4 font-bold text-blue-700">
                            {s.demandJobCount} tin tuyển dụng yêu cầu
                          </td>
                          <td className="py-3 px-4 font-bold text-emerald-700">
                            {s.supplyCandidateCount} ứng viên thành thạo
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                s.demandJobCount > s.supplyCandidateCount
                                  ? "bg-amber-50 text-amber-800 border-amber-300"
                                  : "bg-emerald-50 text-emerald-800 border-emerald-300"
                              }`}
                            >
                              {s.demandJobCount > s.supplyCandidateCount ? "Đang khan hiếm nhân lực" : "Cung cầu cân bằng"}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 7: SYSTEM & INFRASTRUCTURE (LIVE HEALTH) ================= */}
        {activeTab === "system" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div className="text-xs text-zinc-500">
                {systemHealth?.checkedAt
                  ? `${isVi ? "Cập nhật lần cuối:" : "Last checked:"} ${new Date(systemHealth.checkedAt).toLocaleString("vi-VN")}`
                  : isVi
                  ? "Chưa có dữ liệu kiểm tra sức khỏe."
                  : "No health probe data yet."}
              </div>
              <button
                type="button"
                onClick={refreshSystemHealth}
                disabled={checkingHealth}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold transition cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingHealth ? "animate-spin" : ""}`} />
                <span>{isVi ? "Kiểm tra lại sức khỏe hệ thống" : "Re-run Health Checks"}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {(systemHealth?.services || []).map((svc) => {
                const isUp = svc.status === "UP";
                return (
                  <div
                    key={svc.key}
                    className={`bg-white p-5 rounded-3xl border shadow-2xs ${
                      isUp ? "border-zinc-200/90" : "border-rose-300 bg-rose-50/30"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-2">
                      <span className="truncate">{svc.name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                          isUp
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-rose-50 text-rose-700 border-rose-200"
                        }`}
                      >
                        {svc.status}
                      </span>
                    </div>
                    <div className={`text-xl font-black ${isUp ? "text-emerald-600" : "text-rose-600"}`}>
                      Port {svc.port}
                    </div>
                    <p className="text-[11px] text-zinc-500 mt-1 line-clamp-2">
                      {svc.detail} • {svc.latencyMs}ms
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Live Infrastructure Probe Log */}
            <div className="bg-zinc-950 rounded-3xl p-5 border border-zinc-800 text-zinc-300 font-mono text-xs shadow-xl">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-zinc-800 text-zinc-400">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-red-500 inline-block" />
                  <span className="w-3 h-3 rounded-full bg-yellow-500 inline-block" />
                  <span className="w-3 h-3 rounded-full bg-green-500 inline-block" />
                  <span className="ml-2 font-bold text-zinc-200">JobMatch AI - Live Infrastructure Health Probe</span>
                </div>
                <span className="text-[10px] text-zinc-500">
                  {stats?.totalJobs ?? 0} Jobs • {stats?.totalUsers ?? 0} Users ({stats?.activeUsers ?? 0} active)
                </span>
              </div>
              <div className="space-y-1.5 leading-relaxed">
                {(systemHealth?.services || []).map((svc) => (
                  <p
                    key={svc.key}
                    className={svc.status === "UP" ? "text-emerald-400" : "text-rose-400"}
                  >
                    [{svc.key.toUpperCase()}] {svc.name} (port {svc.port}): {svc.status} ({svc.latencyMs}ms) — {svc.detail}
                  </p>
                ))}
                <p className="text-zinc-400">
                  [SECURITY] Authenticated Admin Operator: {admin?.email || "—"} (Role: ADMIN)
                </p>
              </div>
            </div>
          </div>
        )}

        {activeTab === "revenue" && (
          <AdminRevenueTab isVi={isVi} onNotify={(msg) => setActionMessage(msg)} />
        )}

        {activeTab === "ai-cost" && (
          <AdminAiCostTab isVi={isVi} onNotify={(msg) => setActionMessage(msg)} />
        )}

        {activeTab === "transactions" && (
          <AdminTransactionsTab isVi={isVi} onNotify={(msg) => setActionMessage(msg)} />
        )}
        </main>
      </div>
    </div>
  );
}
