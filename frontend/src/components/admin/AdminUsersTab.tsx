"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Coins,
  Eye,
  FileText,
  GraduationCap,
  Lock,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Unlock,
  UserCheck,
  X,
} from "lucide-react";
import { AdminUser, AdminUserProfile, UserRole } from "@/types";
import {
  getAdminUserDetailApi,
  getAdminUsersApi,
  SpringPage,
  toggleUserStatusApi,
  updateUserRoleApi,
} from "@/lib/api/admin";
import { useDialogLightDismiss } from "@/lib/hooks/useDialogLightDismiss";
import { AdminUserAvatar } from "./AdminAvatar";

interface AdminUsersTabProps {
  isVi: boolean;
  currentAdminId?: string;
  onNotify: (msg: { type: "success" | "error"; text: string }) => void;
  onDataMutated?: () => void;
}

const PAGE_SIZE = 15;

export default function AdminUsersTab({
  isVi,
  currentAdminId,
  onNotify,
  onDataMutated,
}: AdminUsersTabProps) {
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "LOCKED">("ALL");
  const [page, setPage] = useState(0);

  const [usersPage, setUsersPage] = useState<SpringPage<AdminUser> | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Inspect Profile <dialog>
  const profileDialogRef = useRef<HTMLDialogElement | null>(null);
  const profileTitleId = useId();
  const [inspectTarget, setInspectTarget] = useState<AdminUser | null>(null);
  const [inspectingProfile, setInspectingProfile] = useState<AdminUserProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  // Change Role <dialog>
  const roleDialogRef = useRef<HTMLDialogElement | null>(null);
  const roleTitleId = useId();
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [newSelectedRole, setNewSelectedRole] = useState<UserRole>("candidate");

  // Lock/Unlock Confirmation <dialog>
  const lockDialogRef = useRef<HTMLDialogElement | null>(null);
  const lockTitleId = useId();
  const [lockingUser, setLockingUser] = useState<AdminUser | null>(null);

  const onNotifyRef = useRef(onNotify);
  useEffect(() => {
    onNotifyRef.current = onNotify;
  }, [onNotify]);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(0);
      setAppliedSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminUsersApi({
        role: roleFilter !== "ALL" ? roleFilter : undefined,
        active: statusFilter === "ALL" ? undefined : statusFilter === "ACTIVE",
        search: appliedSearch || undefined,
        page,
        size: PAGE_SIZE,
      });
      setUsersPage(res);
    } catch (err: unknown) {
      const text = err instanceof Error ? err.message : isVi ? "Không thể tải danh sách người dùng." : "Failed to load users.";
      onNotifyRef.current({ type: "error", text });
    } finally {
      setLoading(false);
    }
  }, [roleFilter, statusFilter, appliedSearch, page, isVi]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) {
        return loadUsers();
      }
      return undefined;
    });
    return () => {
      active = false;
    };
  }, [loadUsers]);

  const closeProfileModal = useCallback(() => {
    profileDialogRef.current?.close();
    setInspectTarget(null);
    setInspectingProfile(null);
  }, []);

  const closeRoleModal = useCallback(() => {
    roleDialogRef.current?.close();
    setEditingUser(null);
  }, []);

  const closeLockModal = useCallback(() => {
    lockDialogRef.current?.close();
    setLockingUser(null);
  }, []);

  useDialogLightDismiss(profileDialogRef, closeProfileModal);
  useDialogLightDismiss(roleDialogRef, closeRoleModal);
  useDialogLightDismiss(lockDialogRef, closeLockModal);

  useEffect(() => {
    if (inspectTarget && profileDialogRef.current && !profileDialogRef.current.open) {
      profileDialogRef.current.showModal();
    }
  }, [inspectTarget]);

  useEffect(() => {
    if (editingUser && roleDialogRef.current && !roleDialogRef.current.open) {
      roleDialogRef.current.showModal();
    }
  }, [editingUser]);

  useEffect(() => {
    if (lockingUser && lockDialogRef.current && !lockDialogRef.current.open) {
      lockDialogRef.current.showModal();
    }
  }, [lockingUser]);

  const handleInspectUser = async (user: AdminUser) => {
    setInspectTarget(user);
    setInspectingProfile(null);
    setLoadingProfile(true);
    try {
      const detail = await getAdminUserDetailApi(user.id);
      setInspectingProfile(detail);
    } catch (err: unknown) {
      const text = err instanceof Error ? err.message : isVi ? "Không thể tải hồ sơ chi tiết." : "Failed to load user profile.";
      onNotify({ type: "error", text });
      closeProfileModal();
    } finally {
      setLoadingProfile(false);
    }
  };

  const handleSaveUserRole = async () => {
    if (!editingUser || submitting) return;
    setSubmitting(true);
    try {
      const updated = await updateUserRoleApi(editingUser.id, newSelectedRole);
      setUsersPage((prev) =>
        prev
          ? {
              ...prev,
              content: prev.content.map((u) => (u.id === editingUser.id ? { ...u, role: updated.role } : u)),
            }
          : prev
      );
      onNotify({
        type: "success",
        text: isVi
          ? `Đã chuyển đổi quyền của ${editingUser.fullName} sang [${newSelectedRole.toUpperCase()}].`
          : `Role for ${editingUser.fullName} updated to [${newSelectedRole.toUpperCase()}].`,
      });
      closeRoleModal();
      onDataMutated?.();
    } catch (err: unknown) {
      const text = err instanceof Error ? err.message : isVi ? "Không thể cập nhật quyền người dùng." : "Failed to update user role.";
      onNotify({ type: "error", text });
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmToggleStatus = async () => {
    if (!lockingUser || submitting) return;
    const nextStatus = !lockingUser.isActive;
    setSubmitting(true);
    try {
      const updated = await toggleUserStatusApi(lockingUser.id, nextStatus);
      setUsersPage((prev) =>
        prev
          ? {
              ...prev,
              content: prev.content.map((u) =>
                u.id === lockingUser.id ? { ...u, isActive: updated.isActive } : u
              ),
            }
          : prev
      );
      onNotify({
        type: "success",
        text: isVi
          ? `Đã ${nextStatus ? "mở khóa" : "khóa"} tài khoản ${lockingUser.fullName} thành công.`
          : `Account ${lockingUser.fullName} is now ${nextStatus ? "active" : "locked"}.`,
      });
      closeLockModal();
      onDataMutated?.();
    } catch (err: unknown) {
      const text = err instanceof Error ? err.message : isVi ? "Không thể cập nhật trạng thái người dùng." : "Failed to update user status.";
      onNotify({ type: "error", text });
    } finally {
      setSubmitting(false);
    }
  };

  const users = usersPage?.content ?? [];
  const totalElements = usersPage?.totalElements ?? 0;
  const totalPages = Math.max(1, usersPage?.totalPages ?? 1);
  const startIndex = totalElements === 0 ? 0 : page * PAGE_SIZE + 1;
  const endIndex = Math.min(totalElements, (page + 1) * PAGE_SIZE);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
      {/* Filters Bar */}
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder={isVi ? "Tìm theo tên hoặc email người dùng..." : "Search user by name or email..."}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#00875a] focus:ring-1 focus:ring-[#00875a] outline-hidden transition"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">{isVi ? "Vai trò:" : "Role:"}</span>
            <select
              value={roleFilter}
              onChange={(e) => {
                setPage(0);
                setRoleFilter(e.target.value);
              }}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-hidden focus:border-[#00875a]"
            >
              <option value="ALL">{isVi ? "Tất cả vai trò" : "All roles"}</option>
              <option value="candidate">{isVi ? "Ứng viên" : "Candidate"}</option>
              <option value="recruiter">{isVi ? "Nhà tuyển dụng" : "Recruiter"}</option>
              <option value="admin">{isVi ? "Quản trị viên" : "Admin"}</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">{isVi ? "Trạng thái:" : "Status:"}</span>
            <select
              value={statusFilter}
              onChange={(e) => {
                setPage(0);
                setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "LOCKED");
              }}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-hidden focus:border-[#00875a]"
            >
              <option value="ALL">{isVi ? "Tất cả" : "All"}</option>
              <option value="ACTIVE">{isVi ? "Hoạt động" : "Active"}</option>
              <option value="LOCKED">{isVi ? "Đã khóa" : "Locked"}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Users Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50/90 border-b border-slate-200/80 text-slate-500 text-[11px] uppercase tracking-wider font-bold">
            <tr>
              <th className="py-3.5 px-4">{isVi ? "Người dùng" : "User"}</th>
              <th className="py-3.5 px-4">{isVi ? "Vai trò" : "Role"}</th>
              <th className="py-3.5 px-4">{isVi ? "Gói dịch vụ" : "Plan"}</th>
              <th className="py-3.5 px-4">{isVi ? "Trạng thái" : "Status"}</th>
              <th className="py-3.5 px-4">{isVi ? "Thông tin chi tiết" : "Detail"}</th>
              <th className="py-3.5 px-4">{isVi ? "Ngày tạo" : "Created"}</th>
              <th className="py-3.5 px-4 text-right">{isVi ? "Thao tác" : "Actions"}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-slate-400">
                  {isVi ? "Đang tải danh sách người dùng..." : "Loading users..."}
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-slate-500">
                  {isVi ? "Không tìm thấy người dùng nào phù hợp." : "No matching users found."}
                </td>
              </tr>
            ) : (
              users.map((u) => {
                const isSelf = Boolean(currentAdminId && u.id === currentAdminId);
                const hasPaidPlan = Boolean(u.planName && u.planTier && u.planTier !== "FREE");
                const roleLabel =
                  u.role === "admin"
                    ? isVi
                      ? "Quản trị"
                      : "Admin"
                    : u.role === "recruiter"
                    ? isVi
                      ? "Tuyển dụng"
                      : "Recruiter"
                    : isVi
                    ? "Ứng viên"
                    : "Candidate";
                return (
                  <tr key={u.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <AdminUserAvatar
                          src={u.avatarUrl}
                          name={u.fullName}
                          role={u.role}
                          isActive={u.isActive}
                          showStatusDot
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 text-[13px] flex items-center gap-1.5">
                            <span className="truncate max-w-[200px]">{u.fullName}</span>
                            {isSelf && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-black uppercase shrink-0">
                                {isVi ? "Bạn" : "You"}
                              </span>
                            )}
                          </div>
                          <div className="text-slate-500 font-mono text-[11px] truncate max-w-[220px]">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                          u.role === "admin"
                            ? "bg-amber-50 text-amber-800 border-amber-300"
                            : u.role === "recruiter"
                            ? "bg-sky-50 text-sky-800 border-sky-200"
                            : "bg-emerald-50 text-emerald-800 border-emerald-200"
                        }`}
                      >
                        {roleLabel}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {u.role === "admin" ? (
                        <span className="text-[11px] text-slate-400 font-mono">—</span>
                      ) : (
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            hasPaidPlan
                              ? "bg-violet-50 text-violet-800 border-violet-200"
                              : "bg-slate-100 text-slate-600 border-slate-200"
                          }`}
                        >
                          {u.planName || "FREE"}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          u.isActive ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${u.isActive ? "bg-emerald-500" : "bg-rose-500"}`}
                        />
                        {u.isActive ? (isVi ? "Hoạt động" : "Active") : isVi ? "Đã khóa" : "Locked"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 max-w-xs truncate">{u.detail || "—"}</td>
                    <td className="py-3.5 px-4 text-slate-500 font-mono text-[11px] tabular-nums whitespace-nowrap">
                      {u.createdAt ? u.createdAt.substring(0, 10) : "—"}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleInspectUser(u)}
                          title={isVi ? "Xem hồ sơ chi tiết" : "Inspect profile"}
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#00875a]" />
                        </button>

                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => {
                            setEditingUser(u);
                            setNewSelectedRole(u.role);
                          }}
                          title={
                            isSelf
                              ? isVi
                                ? "Không thể tự đổi vai trò chính mình"
                                : "Cannot change your own role"
                              : isVi
                              ? "Đổi vai trò"
                              : "Change role"
                          }
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                        >
                          <UserCheck className="w-3.5 h-3.5 text-sky-600" />
                        </button>

                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => setLockingUser(u)}
                          title={
                            isSelf
                              ? isVi
                                ? "Không thể tự khóa tài khoản đang đăng nhập"
                                : "Cannot lock your own account"
                              : u.isActive
                              ? isVi
                                ? "Khóa tài khoản"
                                : "Lock account"
                              : isVi
                              ? "Mở khóa tài khoản"
                              : "Unlock account"
                          }
                          className={`p-1.5 rounded-lg border transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                            u.isActive
                              ? "border-slate-200 hover:bg-rose-50 text-rose-600"
                              : "border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700"
                          }`}
                        >
                          {u.isActive ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Server-side Pagination Bar */}
      <div className="px-5 py-3.5 border-t border-zinc-100 bg-zinc-50/40 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500">
        <span>
          {isVi
            ? `Hiển thị ${startIndex}–${endIndex} trên tổng ${totalElements} người dùng`
            : `Showing ${startIndex}–${endIndex} of ${totalElements} users`}
        </span>
        <div className="inline-flex items-center gap-2">
          <span className="font-mono text-[11px]">
            {isVi ? "Trang" : "Page"} {page + 1} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page <= 0 || loading}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            aria-label={isVi ? "Trang trước" : "Previous page"}
            className="p-1.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={page + 1 >= totalPages || loading}
            onClick={() => setPage((p) => p + 1)}
            aria-label={isVi ? "Trang sau" : "Next page"}
            className="p-1.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Native <dialog>: User Profile & Quota Inspection */}
      <dialog
        ref={profileDialogRef}
        aria-labelledby={profileTitleId}
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={closeProfileModal}
        className="m-auto w-[min(94vw,680px)] max-h-[86vh] rounded-3xl border border-zinc-200 bg-white p-0 shadow-2xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white border-b border-slate-100 rounded-t-3xl">
          <div className="flex items-center gap-3 min-w-0">
            <AdminUserAvatar
              src={inspectingProfile?.avatarUrl || inspectTarget?.avatarUrl}
              name={inspectingProfile?.fullName || inspectTarget?.fullName || "User"}
              role={inspectingProfile?.role || inspectTarget?.role}
              isActive={inspectingProfile?.isActive ?? inspectTarget?.isActive}
              showStatusDot
              size="lg"
            />
            <div className="min-w-0">
              <h2 id={profileTitleId} className="font-bold text-slate-900 text-base truncate">
                {inspectingProfile?.fullName || inspectTarget?.fullName}
              </h2>
              <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
                <span>{inspectingProfile?.email || inspectTarget?.email}</span>
                <span>•</span>
                <span className="font-semibold text-[#00875a] uppercase">
                  [{(inspectingProfile?.role || inspectTarget?.role || "").toUpperCase()}]
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            autoFocus
            onClick={closeProfileModal}
            aria-label={isVi ? "Đóng hộp thoại" : "Close dialog"}
            className="p-2 rounded-xl hover:bg-zinc-100 text-zinc-400 hover:text-zinc-600 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto text-xs text-zinc-700 space-y-5">
          {loadingProfile || !inspectingProfile ? (
            <div className="py-12 flex flex-col items-center gap-2 text-zinc-500">
              <div className="w-6 h-6 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
              <span>{isVi ? "Đang tải hồ sơ chi tiết..." : "Loading user profile..."}</span>
            </div>
          ) : (
            <>
              {/* Role-specific Profile Content */}
              {inspectingProfile.role === "candidate" ? (
                <div className="space-y-5">
                  <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-100">
                    <div className="font-bold text-zinc-900 text-sm">
                      {inspectingProfile.headline || (isVi ? "Ứng viên" : "Candidate")}
                    </div>
                    <div className="text-zinc-500 mt-1 flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5" />
                      <span>{inspectingProfile.location || (isVi ? "Chưa cập nhật vị trí" : "Location not set")}</span>
                    </div>
                    {inspectingProfile.summary && (
                      <p className="mt-2.5 text-zinc-600 leading-relaxed border-t border-zinc-200/60 pt-2">
                        {inspectingProfile.summary}
                      </p>
                    )}
                  </div>

                  {/* Skills */}
                  <div>
                    <h4 className="font-bold text-zinc-900 mb-2 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-amber-600" />
                      <span>
                        {isVi ? "Kỹ năng năng lực" : "Skills"} ({inspectingProfile.skills?.length || 0})
                      </span>
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      {(inspectingProfile.skills || []).length === 0 ? (
                        <span className="text-zinc-400">
                          {isVi ? "Chưa khai báo kỹ năng" : "No skills listed"}
                        </span>
                      ) : (
                        inspectingProfile.skills?.map((s, i) => (
                          <span
                            key={i}
                            className="px-2.5 py-1 rounded-xl bg-blue-50 text-blue-700 font-semibold border border-blue-200"
                          >
                            {s}
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  {/* CVs */}
                  <div>
                    <h4 className="font-bold text-zinc-900 mb-2 flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-purple-600" />
                      <span>
                        {isVi ? "Tệp CV Đã Tải Lên" : "Uploaded CVs"} ({inspectingProfile.cvs?.length || 0})
                      </span>
                    </h4>
                    <div className="space-y-1.5">
                      {(inspectingProfile.cvs || []).length === 0 ? (
                        <div className="p-3 rounded-xl bg-zinc-50 text-zinc-400">
                          {isVi ? "Ứng viên chưa tải tệp CV nào lên hệ thống." : "No CVs uploaded."}
                        </div>
                      ) : (
                        inspectingProfile.cvs?.map((cv) => (
                          <div
                            key={cv.id}
                            className="p-2.5 rounded-xl border border-zinc-200 flex items-center justify-between gap-2 bg-zinc-50/50"
                          >
                            <span className="font-medium text-zinc-800 truncate">{cv.originalFilename}</span>
                            <div className="flex items-center gap-2 shrink-0">
                              {cv.aiProcessingStatus && (
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                    cv.aiProcessingStatus === "COMPLETED"
                                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                      : cv.aiProcessingStatus === "FAILED"
                                      ? "bg-rose-50 text-rose-700 border-rose-200"
                                      : "bg-amber-50 text-amber-700 border-amber-200"
                                  }`}
                                >
                                  AI: {cv.aiProcessingStatus}
                                </span>
                              )}
                              <span className="text-[10px] text-zinc-400 font-mono">
                                {cv.createdAt?.substring(0, 10)}
                              </span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Experiences */}
                  {inspectingProfile.experiences && inspectingProfile.experiences.length > 0 && (
                    <div>
                      <h4 className="font-bold text-zinc-900 mb-2 flex items-center gap-1.5">
                        <Briefcase className="w-4 h-4 text-emerald-600" />
                        <span>{isVi ? "Kinh nghiệm làm việc" : "Work Experience"}</span>
                      </h4>
                      <div className="space-y-2">
                        {inspectingProfile.experiences.map((exp, i) => (
                          <div key={i} className="p-3 rounded-xl border border-zinc-200 bg-white">
                            <div className="font-bold text-zinc-900">
                              {exp.title} • {exp.companyName}
                            </div>
                            <div className="text-[10px] text-zinc-400">
                              {exp.startedOn} - {exp.endedOn || (isVi ? "Hiện tại" : "Present")}
                            </div>
                            {exp.description && <p className="mt-1 text-zinc-600">{exp.description}</p>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Educations */}
                  {inspectingProfile.educations && inspectingProfile.educations.length > 0 && (
                    <div>
                      <h4 className="font-bold text-zinc-900 mb-2 flex items-center gap-1.5">
                        <GraduationCap className="w-4 h-4 text-blue-600" />
                        <span>{isVi ? "Học vấn" : "Education"}</span>
                      </h4>
                      <div className="space-y-2">
                        {inspectingProfile.educations.map((ed, i) => (
                          <div key={i} className="p-3 rounded-xl border border-zinc-200 bg-white">
                            <div className="font-bold text-zinc-900">{ed.institution}</div>
                            <div className="text-zinc-600">
                              {[ed.degree, ed.fieldOfStudy].filter(Boolean).join(" • ")}
                            </div>
                            {(ed.startedOn || ed.endedOn) && (
                              <div className="text-[10px] text-zinc-400">
                                {ed.startedOn || "?"} - {ed.endedOn || (isVi ? "Hiện tại" : "Present")}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : inspectingProfile.role === "recruiter" ? (
                <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-100 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-bold text-zinc-900 text-sm">
                      {inspectingProfile.companyName || (isVi ? "Chưa gán công ty" : "No company assigned")}
                    </h4>
                    {inspectingProfile.recruiterTitle && (
                      <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
                        {inspectingProfile.recruiterTitle}
                      </span>
                    )}
                  </div>
                  {inspectingProfile.companyWebsite && (
                    <a
                      href={inspectingProfile.companyWebsite}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-600 hover:underline block"
                    >
                      {inspectingProfile.companyWebsite}
                    </a>
                  )}
                  {inspectingProfile.companyDescription && (
                    <p className="text-zinc-600 leading-relaxed">{inspectingProfile.companyDescription}</p>
                  )}
                  <div className="pt-3 border-t border-zinc-200 flex items-center gap-2">
                    <span className="font-semibold text-zinc-800">
                      {isVi ? "Tổng tin đã đăng:" : "Total jobs posted:"}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">
                      {inspectingProfile.totalJobsPosted || 0} {isVi ? "tin tuyển dụng" : "jobs"}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-amber-950 text-sm">
                      {isVi ? "Tài khoản Quản trị viên Hệ thống" : "System Administrator Account"}
                    </div>
                    <p className="text-amber-900/80 mt-1 leading-relaxed">
                      {isVi
                        ? "Tài khoản có toàn quyền truy cập bảng điều khiển quản trị, kiểm duyệt nội dung và theo dõi hạ tầng."
                        : "This account has full access to the Admin Console, content moderation, and infrastructure monitoring."}
                    </p>
                  </div>
                </div>
              )}

              {/* Subscription & Quota Section */}
              {inspectingProfile.role !== "admin" && (
                <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-zinc-900 flex items-center gap-1.5">
                      <Coins className="w-4 h-4 text-amber-600" />
                      <span>{isVi ? "Gói dịch vụ & Quota AI" : "Subscription & AI Quota"}</span>
                    </h4>
                    <span className="px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-800 border border-purple-200 font-bold text-[10px]">
                      {inspectingProfile.planName || (isVi ? "Gói Miễn phí (FREE)" : "Free Plan")}
                    </span>
                  </div>

                  {inspectingProfile.planExpiresAt && (
                    <div className="text-[11px] text-zinc-500">
                      {isVi ? "Hết hạn:" : "Expires:"}{" "}
                      <span className="font-mono font-semibold text-zinc-700">
                        {new Date(inspectingProfile.planExpiresAt).toLocaleString(isVi ? "vi-VN" : "en-US")}
                      </span>
                    </div>
                  )}

                  {inspectingProfile.quotas && inspectingProfile.quotas.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {inspectingProfile.quotas.map((q) => {
                        const featureLabelMap: Record<string, { vi: string; en: string }> = {
                          DEEP_MATCH: { vi: "Deep Match AI", en: "Deep Match AI" },
                          INTERVIEW_S2S: { vi: "Phỏng vấn AI (S2S)", en: "AI Interview (S2S)" },
                          ACTIVE_JOBS: { vi: "Tin tuyển dụng Active", en: "Active Jobs" },
                          AI_RANKING: { vi: "Xếp hạng ứng viên AI", en: "AI Candidate Ranking" },
                          AI_SCREENING: { vi: "Sàng lọc CV AI", en: "AI CV Screening" },
                        };
                        const periodLabelMap: Record<string, { vi: string; en: string }> = {
                          DAILY: { vi: "Theo ngày", en: "Daily" },
                          MONTHLY: { vi: "Theo tháng", en: "Monthly" },
                          WEEKLY: { vi: "Theo tuần", en: "Weekly" },
                          LIFETIME: { vi: "Trọn đời", en: "Lifetime" },
                        };
                        const fLabel = featureLabelMap[q.featureKey]?.[isVi ? "vi" : "en"] || q.featureKey;
                        const pLabel = periodLabelMap[q.periodType]?.[isVi ? "vi" : "en"] || q.periodType;
                        return (
                          <div
                            key={q.featureKey}
                            className="p-2.5 rounded-xl bg-white border border-zinc-200 flex items-center justify-between"
                          >
                            <div>
                              <div className="font-semibold text-[11px] text-zinc-800">{fLabel}</div>
                              <div className="text-[10px] text-zinc-400">{pLabel}</div>
                            </div>
                            <div className="text-right font-mono font-bold text-zinc-900">
                              {q.periodRemaining === -1 ? "∞" : q.periodRemaining}
                              {q.addonRemaining > 0 && (
                                <span className="text-emerald-600 ml-1">(+{q.addonRemaining})</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-[11px] text-zinc-400">
                      {isVi ? "Chưa có dữ liệu tiêu thụ quota." : "No quota balances recorded yet."}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </dialog>

      {/* Native <dialog>: Change User Role */}
      <dialog
        ref={roleDialogRef}
        aria-labelledby={roleTitleId}
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={closeRoleModal}
        className="m-auto w-[min(92vw,440px)] rounded-3xl border border-zinc-200 bg-white p-6 shadow-2xl"
      >
        {editingUser && (
          <div>
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2.5 rounded-2xl bg-amber-100 text-amber-800">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 id={roleTitleId} className="font-bold text-zinc-900 text-base">
                  {isVi ? "Phân quyền người dùng" : "Change User Role"}
                </h3>
                <p className="text-xs text-zinc-500">
                  {editingUser.fullName} ({editingUser.email})
                </p>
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
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    newSelectedRole === r
                      ? "border-amber-500 bg-amber-50 text-amber-900 ring-1 ring-amber-500"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {r === "candidate"
                    ? isVi
                      ? "Ứng viên"
                      : "Candidate"
                    : r === "recruiter"
                    ? isVi
                      ? "Tuyển dụng"
                      : "Recruiter"
                    : "Admin"}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeRoleModal}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-600 hover:bg-zinc-100 transition cursor-pointer"
              >
                {isVi ? "Hủy" : "Cancel"}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSaveUserRole}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-sm transition cursor-pointer disabled:opacity-60"
              >
                {submitting ? (isVi ? "Đang lưu..." : "Saving...") : isVi ? "Lưu thay đổi" : "Save Changes"}
              </button>
            </div>
          </div>
        )}
      </dialog>

      {/* Native <dialog>: Lock / Unlock Account Confirmation */}
      <dialog
        ref={lockDialogRef}
        aria-labelledby={lockTitleId}
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={closeLockModal}
        className="m-auto w-[min(92vw,420px)] rounded-3xl border border-zinc-200 bg-white p-6 text-center shadow-2xl"
      >
        {lockingUser && (
          <div>
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center mx-auto mb-3.5 ${
                lockingUser.isActive ? "bg-red-100 text-red-600" : "bg-emerald-100 text-emerald-700"
              }`}
            >
              {lockingUser.isActive ? <Lock className="w-6 h-6" /> : <Unlock className="w-6 h-6" />}
            </div>
            <h3 id={lockTitleId} className="font-bold text-zinc-900 text-base mb-1.5">
              {lockingUser.isActive
                ? isVi
                  ? "Xác nhận khóa tài khoản?"
                  : "Confirm Account Lock?"
                : isVi
                ? "Xác nhận mở khóa tài khoản?"
                : "Confirm Account Unlock?"}
            </h3>
            <p className="text-xs text-zinc-500 mb-5 leading-relaxed">
              {lockingUser.isActive
                ? isVi
                  ? `Tài khoản "${lockingUser.fullName}" (${lockingUser.email}) sẽ bị vô hiệu hóa và thu hồi toàn bộ phiên đăng nhập đang hoạt động.`
                  : `Account "${lockingUser.fullName}" (${lockingUser.email}) will be deactivated and all active refresh tokens will be revoked.`
                : isVi
                ? `Cho phép tài khoản "${lockingUser.fullName}" (${lockingUser.email}) đăng nhập trở lại hệ thống.`
                : `Allow "${lockingUser.fullName}" (${lockingUser.email}) to sign in again.`}
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={closeLockModal}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-600 hover:bg-zinc-100 transition cursor-pointer"
              >
                {isVi ? "Hủy bỏ" : "Cancel"}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmToggleStatus}
                className={`px-4 py-2 rounded-xl text-xs font-bold text-white shadow-sm transition cursor-pointer disabled:opacity-60 ${
                  lockingUser.isActive ? "bg-red-600 hover:bg-red-700" : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                {submitting
                  ? isVi
                    ? "Đang xử lý..."
                    : "Processing..."
                  : lockingUser.isActive
                  ? isVi
                    ? "Khóa tài khoản"
                    : "Lock Account"
                  : isVi
                  ? "Mở khóa"
                  : "Unlock"}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
