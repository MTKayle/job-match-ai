"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Briefcase,
  Building2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { AdminCompany } from "@/types";
import {
  createAdminCompanyApi,
  deleteAdminCompanyApi,
  getAdminCompaniesApi,
  SpringPage,
  updateAdminCompanyApi,
} from "@/lib/api/admin";
import { useDialogLightDismiss } from "@/lib/hooks/useDialogLightDismiss";
import { AdminCompanyLogo } from "./AdminAvatar";

interface AdminCompaniesTabProps {
  isVi: boolean;
  onNotify: (msg: { type: "success" | "error"; text: string }) => void;
  onDataMutated?: () => void;
  onViewCompanyJobs?: (company: { id: string; name: string }) => void;
}

const PAGE_SIZE = 15;

type PartnerActivityFilter = "ALL" | "HIRING" | "IDLE";

function formatCompanyDesc(desc?: string, companyName?: string, isVi = true): string {
  if (!desc || !desc.trim()) {
    return isVi ? "Chưa có mô tả giới thiệu doanh nghiệp" : "No company description yet";
  }
  const trimmed = desc.trim();
  if (companyName) {
    const suffixDash = ` - ${companyName.trim()}`;
    if (trimmed.endsWith(suffixDash) && trimmed.length > suffixDash.length + 12) {
      return trimmed.slice(0, trimmed.length - suffixDash.length);
    }
  }
  return trimmed;
}

export default function AdminCompaniesTab({
  isVi,
  onNotify,
  onDataMutated,
  onViewCompanyJobs,
}: AdminCompaniesTabProps) {
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [activityFilter, setActivityFilter] = useState<PartnerActivityFilter>("ALL");
  const [page, setPage] = useState(0);

  const [companiesPage, setCompaniesPage] = useState<SpringPage<AdminCompany> | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Inspect Company <dialog>
  const inspectDialogRef = useRef<HTMLDialogElement | null>(null);
  const inspectTitleId = useId();
  const [inspectingCompany, setInspectingCompany] = useState<AdminCompany | null>(null);

  // Create / Edit <dialog>
  const formDialogRef = useRef<HTMLDialogElement | null>(null);
  const formTitleId = useId();
  const [companyModal, setCompanyModal] = useState<{ mode: "create" | "edit"; company?: AdminCompany } | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [companyDescription, setCompanyDescription] = useState("");

  // Delete <dialog>
  const deleteDialogRef = useRef<HTMLDialogElement | null>(null);
  const deleteTitleId = useId();
  const [deletingCompany, setDeletingCompany] = useState<AdminCompany | null>(null);

  const onNotifyRef = useRef(onNotify);
  useEffect(() => {
    onNotifyRef.current = onNotify;
  }, [onNotify]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(0);
      setAppliedSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadCompanies = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminCompaniesApi({
        search: appliedSearch || undefined,
        page,
        size: PAGE_SIZE,
      });
      setCompaniesPage(res);
    } catch (err: unknown) {
      const text = err instanceof Error ? err.message : isVi ? "Không thể tải danh sách doanh nghiệp." : "Failed to load companies.";
      onNotifyRef.current({ type: "error", text });
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, page, isVi]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) {
        return loadCompanies();
      }
      return undefined;
    });
    return () => {
      active = false;
    };
  }, [loadCompanies]);

  const closeInspectModal = useCallback(() => {
    inspectDialogRef.current?.close();
    setInspectingCompany(null);
  }, []);

  const closeFormModal = useCallback(() => {
    formDialogRef.current?.close();
    setCompanyModal(null);
  }, []);

  const closeDeleteModal = useCallback(() => {
    deleteDialogRef.current?.close();
    setDeletingCompany(null);
  }, []);

  useDialogLightDismiss(inspectDialogRef, closeInspectModal);
  useDialogLightDismiss(formDialogRef, closeFormModal);
  useDialogLightDismiss(deleteDialogRef, closeDeleteModal);

  useEffect(() => {
    if (inspectingCompany && inspectDialogRef.current && !inspectDialogRef.current.open) {
      inspectDialogRef.current.showModal();
    }
  }, [inspectingCompany]);

  useEffect(() => {
    if (companyModal && formDialogRef.current && !formDialogRef.current.open) {
      formDialogRef.current.showModal();
    }
  }, [companyModal]);

  useEffect(() => {
    if (deletingCompany && deleteDialogRef.current && !deleteDialogRef.current.open) {
      deleteDialogRef.current.showModal();
    }
  }, [deletingCompany]);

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
    if (!companyName.trim() || submitting) return;

    setSubmitting(true);
    try {
      if (companyModal?.mode === "create") {
        const created = await createAdminCompanyApi({
          name: companyName.trim(),
          website: companyWebsite.trim() || undefined,
          description: companyDescription.trim() || undefined,
        });
        onNotify({
          type: "success",
          text: isVi ? `Đã tạo mới doanh nghiệp ${created.name} thành công.` : `Company ${created.name} created.`,
        });
        closeFormModal();
        onDataMutated?.();
        void loadCompanies();
      } else if (companyModal?.mode === "edit" && companyModal.company) {
        const updated = await updateAdminCompanyApi(companyModal.company.id, {
          name: companyName.trim(),
          website: companyWebsite.trim() || undefined,
          description: companyDescription.trim() || undefined,
        });
        setCompaniesPage((prev) =>
          prev
            ? {
                ...prev,
                content: prev.content.map((c) => (c.id === updated.id ? updated : c)),
              }
            : prev
        );
        onNotify({
          type: "success",
          text: isVi ? `Đã cập nhật doanh nghiệp ${updated.name}.` : `Company ${updated.name} updated.`,
        });
        closeFormModal();
      }
    } catch (err: unknown) {
      const text = err instanceof Error ? err.message : isVi ? "Không thể lưu thông tin doanh nghiệp." : "Failed to save company.";
      onNotify({ type: "error", text });
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingCompany || submitting) return;
    setSubmitting(true);
    try {
      await deleteAdminCompanyApi(deletingCompany.id);
      onNotify({
        type: "success",
        text: isVi ? "Đã xóa doanh nghiệp khỏi hệ thống." : "Company deleted.",
      });
      closeDeleteModal();
      onDataMutated?.();
      void loadCompanies();
    } catch (err: unknown) {
      const text =
        err instanceof Error
          ? err.message
          : isVi
          ? "Không thể xóa doanh nghiệp (vui lòng kiểm tra ràng buộc dữ liệu)."
          : "Delete operation failed.";
      onNotify({ type: "error", text });
      closeDeleteModal();
    } finally {
      setSubmitting(false);
    }
  };

  const rawCompanies = useMemo(() => companiesPage?.content ?? [], [companiesPage]);
  const companies = useMemo(() => {
    if (activityFilter === "HIRING") {
      return rawCompanies.filter((c) => c.activeJobs > 0 || c.totalJobs > 0);
    }
    if (activityFilter === "IDLE") {
      return rawCompanies.filter((c) => c.totalJobs === 0);
    }
    return rawCompanies;
  }, [rawCompanies, activityFilter]);

  const pageStats = useMemo(() => {
    const hiringCount = rawCompanies.filter((c) => c.activeJobs > 0).length;
    const totalActiveJobs = rawCompanies.reduce((sum, c) => sum + c.activeJobs, 0);
    const totalRecruiters = rawCompanies.reduce((sum, c) => sum + c.recruiterCount, 0);
    return { hiringCount, totalActiveJobs, totalRecruiters };
  }, [rawCompanies]);

  const totalElements = companiesPage?.totalElements ?? 0;
  const totalPages = Math.max(1, companiesPage?.totalPages ?? 1);
  const startIndex = totalElements === 0 ? 0 : page * PAGE_SIZE + 1;
  const endIndex = Math.min(totalElements, (page + 1) * PAGE_SIZE);

  return (
    <div className="space-y-5">
      {/* Mini Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              {isVi ? "Tổng đối tác" : "Total Partners"}
            </div>
            <div className="text-xl font-black text-slate-900 mt-1 tabular-nums">{totalElements}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-emerald-50 text-[#00875a]">
            <Building2 className="w-4 h-4" />
          </div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              {isVi ? "Đang tuyển (trang)" : "Active Hiring (page)"}
            </div>
            <div className="text-xl font-black text-emerald-700 mt-1 tabular-nums">
              {pageStats.hiringCount}
              <span className="text-xs font-semibold text-slate-400 ml-1">/ {rawCompanies.length}</span>
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
            <Briefcase className="w-4 h-4" />
          </div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              {isVi ? "Tin đang mở (trang)" : "Live Jobs (page)"}
            </div>
            <div className="text-xl font-black text-slate-900 mt-1 tabular-nums">{pageStats.totalActiveJobs}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-sky-50 text-sky-600">
            <FileText className="w-4 h-4" />
          </div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              {isVi ? "NTD liên kết (trang)" : "Linked Recruiters"}
            </div>
            <div className="text-xl font-black text-slate-900 mt-1 tabular-nums">{pageStats.totalRecruiters}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
            <Users className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Main Partner Directory Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {/* Filter & Search Toolbar */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder={isVi ? "Tìm kiếm doanh nghiệp theo tên..." : "Search company by name..."}
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#00875a] focus:ring-1 focus:ring-[#00875a] outline-hidden transition"
              />
            </div>

            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200/70">
              {[
                { id: "ALL" as const, label: isVi ? "Tất cả" : "All" },
                { id: "HIRING" as const, label: isVi ? "Đang có tin" : "With Jobs" },
                { id: "IDLE" as const, label: isVi ? "Chưa có tin" : "No Jobs" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setActivityFilter(opt.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                    activityFilter === opt.id
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleOpenCompanyModal("create")}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#00875a] hover:bg-[#00704a] text-white font-bold text-xs shadow-2xs transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{isVi ? "Thêm Doanh nghiệp Mới" : "New Company"}</span>
          </button>
        </div>

        {/* Companies Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/90 border-b border-slate-200/80 text-slate-500 text-[11px] uppercase tracking-wider font-bold">
              <tr>
                <th className="py-3.5 px-4">{isVi ? "Doanh nghiệp & Mô tả" : "Partner Company"}</th>
                <th className="py-3.5 px-4">Website</th>
                <th className="py-3.5 px-4">{isVi ? "Tin tuyển dụng & Hồ sơ" : "Jobs & Applications"}</th>
                <th className="py-3.5 px-4">{isVi ? "NTD liên kết" : "Recruiters"}</th>
                <th className="py-3.5 px-4 text-right">{isVi ? "Thao tác" : "Actions"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    {isVi ? "Đang tải danh sách doanh nghiệp..." : "Loading companies..."}
                  </td>
                </tr>
              ) : companies.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500">
                    {isVi ? "Không tìm thấy doanh nghiệp nào phù hợp." : "No matching companies found."}
                  </td>
                </tr>
              ) : (
                companies.map((c) => {
                  const hasWebsite = Boolean(c.website && c.website.trim());
                  const cleanDomain = hasWebsite ? c.website!.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "") : "";
                  const hasJobs = c.totalJobs > 0;

                  return (
                    <tr key={c.id} className="hover:bg-slate-50/80 transition group">
                      <td className="py-3.5 px-4 max-w-md">
                        <div className="flex items-start gap-3">
                          <AdminCompanyLogo name={c.name} size="md" className="mt-0.5" />
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => setInspectingCompany(c)}
                              className="font-bold text-slate-900 text-[13px] hover:text-[#00875a] transition text-left cursor-pointer leading-snug"
                            >
                              {c.name}
                            </button>
                            <p
                              className={`text-[11px] mt-0.5 line-clamp-1 ${
                                c.description?.trim() ? "text-slate-500" : "text-slate-400 italic"
                              }`}
                            >
                              {formatCompanyDesc(c.description, c.name, isVi)}
                            </p>
                            {c.createdAt && (
                              <div className="text-[10px] text-slate-400 font-mono mt-1">
                                ID: {c.id.slice(0, 8)} • {c.createdAt.substring(0, 10)}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {hasWebsite ? (
                          <a
                            href={c.website}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-200 text-slate-700 hover:text-sky-700 font-mono text-[11px] transition max-w-[190px]"
                          >
                            <span className="truncate">{cleanDomain}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100/80 text-slate-400 text-[11px] font-medium">
                            {isVi ? "Chưa cập nhật" : "Not set"}
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <button
                            type="button"
                            onClick={() => onViewCompanyJobs?.({ id: c.id, name: c.name })}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition cursor-pointer tabular-nums ${
                              hasJobs
                                ? "bg-emerald-50/70 hover:bg-emerald-100/80 border-emerald-200 text-emerald-900"
                                : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-500"
                            }`}
                            title={isVi ? "Xem các tin tuyển dụng của công ty này" : "View jobs of this company"}
                          >
                            <span className={c.activeJobs > 0 ? "text-[#00875a] font-bold" : "text-slate-500 font-bold"}>
                              {c.activeJobs}
                            </span>
                            <span className="text-slate-400">/</span>
                            <span>
                              {c.totalJobs} {isVi ? "tin" : "jobs"}
                            </span>
                            {(c.draftJobs ?? 0) > 0 && (
                              <span className="ml-1 px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                +{c.draftJobs} {isVi ? "nháp" : "draft"}
                              </span>
                            )}
                          </button>
                          {(c.totalApplications ?? 0) > 0 && (
                            <span className="text-[11px] text-slate-500 font-medium tabular-nums pl-0.5">
                              {c.totalApplications} {isVi ? "hồ sơ ứng tuyển" : "applications"}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border tabular-nums ${
                            c.recruiterCount > 0
                              ? "bg-sky-50 text-sky-700 border-sky-200"
                              : "bg-slate-50 text-slate-500 border-slate-200"
                          }`}
                        >
                          <Users className="w-3 h-3" />
                          <span>
                            {c.recruiterCount} {isVi ? "NTD" : "rec"}
                          </span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspectingCompany(c)}
                            title={isVi ? "Xem chi tiết doanh nghiệp" : "Inspect company"}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 transition cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#00875a]" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenCompanyModal("edit", c)}
                            title={isVi ? "Chỉnh sửa thông tin" : "Edit company"}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 transition cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingCompany(c)}
                            title={isVi ? "Xóa doanh nghiệp" : "Delete company"}
                            className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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

        {/* Pagination Bar */}
        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span className="tabular-nums">
            {isVi
              ? `Hiển thị ${startIndex}–${endIndex} trên tổng ${totalElements} doanh nghiệp`
              : `Showing ${startIndex}–${endIndex} of ${totalElements} companies`}
          </span>
          <div className="inline-flex items-center gap-2">
            <span className="font-mono text-[11px] tabular-nums">
              {isVi ? "Trang" : "Page"} {page + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page <= 0 || loading}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              aria-label={isVi ? "Trang trước" : "Previous page"}
              className="p-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={page + 1 >= totalPages || loading}
              onClick={() => setPage((p) => p + 1)}
              aria-label={isVi ? "Trang sau" : "Next page"}
              className="p-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Native <dialog>: Inspect Company Detail */}
      <dialog
        ref={inspectDialogRef}
        aria-labelledby={inspectTitleId}
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={closeInspectModal}
        className="m-auto w-[min(94vw,580px)] rounded-3xl border border-slate-200 bg-white p-0 shadow-2xl"
      >
        {inspectingCompany && (
          <div>
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div className="flex items-center gap-3 min-w-0">
                <AdminCompanyLogo name={inspectingCompany.name} size="lg" />
                <div className="min-w-0">
                  <h3 id={inspectTitleId} className="font-bold text-slate-900 text-base truncate">
                    {inspectingCompany.name}
                  </h3>
                  <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
                    {inspectingCompany.website ? (
                      <a
                        href={inspectingCompany.website}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sky-600 hover:underline inline-flex items-center gap-1 font-mono"
                      >
                        <span>{inspectingCompany.website.replace(/^https?:\/\//, "")}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <span>{isVi ? "Chưa có website" : "No website"}</span>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                autoFocus
                onClick={closeInspectModal}
                aria-label={isVi ? "Đóng hộp thoại" : "Close dialog"}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">
                    {isVi ? "Tin đang mở" : "Live Jobs"}
                  </div>
                  <div className="text-lg font-black text-[#00875a] mt-0.5 tabular-nums">
                    {inspectingCompany.activeJobs}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">
                    {isVi ? "Tổng số tin" : "Total Jobs"}
                  </div>
                  <div className="text-lg font-black text-slate-900 mt-0.5 tabular-nums">
                    {inspectingCompany.totalJobs}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">
                    {isVi ? "Lượt ứng tuyển" : "Applications"}
                  </div>
                  <div className="text-lg font-black text-violet-700 mt-0.5 tabular-nums">
                    {inspectingCompany.totalApplications ?? 0}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">
                    {isVi ? "NTD liên kết" : "Recruiters"}
                  </div>
                  <div className="text-lg font-black text-sky-700 mt-0.5 tabular-nums">
                    {inspectingCompany.recruiterCount}
                  </div>
                </div>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 mb-1.5">
                  {isVi ? "Giới thiệu doanh nghiệp" : "Company Description"}
                </h4>
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-slate-700 leading-relaxed">
                  {inspectingCompany.description?.trim() || (
                    <span className="text-slate-400 italic">
                      {isVi ? "Chưa cập nhật mô tả doanh nghiệp." : "No description provided."}
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-slate-400">
                  {isVi ? "Tạo ngày:" : "Created:"} {inspectingCompany.createdAt?.substring(0, 10) || "—"}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const comp = inspectingCompany;
                      closeInspectModal();
                      handleOpenCompanyModal("edit", comp);
                    }}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold transition cursor-pointer"
                  >
                    {isVi ? "Chỉnh sửa" : "Edit"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const comp = inspectingCompany;
                      closeInspectModal();
                      onViewCompanyJobs?.({ id: comp.id, name: comp.name });
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#00875a] hover:bg-[#00704a] text-white font-bold transition cursor-pointer"
                  >
                    {isVi ? "Xem tin tuyển dụng" : "View Company Jobs"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </dialog>

      {/* Native <dialog>: Create / Edit Company */}
      <dialog
        ref={formDialogRef}
        aria-labelledby={formTitleId}
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={closeFormModal}
        className="m-auto w-[min(92vw,460px)] rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        {companyModal && (
          <form onSubmit={handleSaveCompany}>
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2.5 rounded-2xl bg-emerald-50 text-[#00875a] border border-emerald-200">
                <Building2 className="w-5 h-5" />
              </div>
              <h3 id={formTitleId} className="font-bold text-slate-900 text-base">
                {companyModal.mode === "create"
                  ? isVi
                    ? "Thêm Doanh Nghiệp Mới"
                    : "New Company"
                  : isVi
                  ? "Chỉnh Sửa Doanh Nghiệp"
                  : "Edit Company"}
              </h3>
            </div>

            <div className="space-y-3.5 mb-6 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {isVi ? "Tên doanh nghiệp *" : "Company Name *"}
                </label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="VD: TechNova Corporation"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-[#00875a] focus:ring-1 focus:ring-[#00875a] outline-hidden"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {isVi ? "Địa chỉ Website" : "Website URL"}
                </label>
                <input
                  type="url"
                  value={companyWebsite}
                  onChange={(e) => setCompanyWebsite(e.target.value)}
                  placeholder="https://company.vn"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-[#00875a] focus:ring-1 focus:ring-[#00875a] outline-hidden"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {isVi ? "Mô tả lĩnh vực hoạt động" : "Description"}
                </label>
                <textarea
                  rows={3}
                  value={companyDescription}
                  onChange={(e) => setCompanyDescription(e.target.value)}
                  placeholder={isVi ? "Mô tả ngắn gọn về quy mô, sản phẩm..." : "Brief company description..."}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-[#00875a] focus:ring-1 focus:ring-[#00875a] outline-hidden resize-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeFormModal}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                {isVi ? "Hủy" : "Cancel"}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#00875a] hover:bg-[#00704a] text-white shadow-sm transition cursor-pointer disabled:opacity-60"
              >
                {submitting ? (isVi ? "Đang lưu..." : "Saving...") : isVi ? "Lưu thông tin" : "Save"}
              </button>
            </div>
          </form>
        )}
      </dialog>

      {/* Native <dialog>: Delete Company Confirmation */}
      <dialog
        ref={deleteDialogRef}
        aria-labelledby={deleteTitleId}
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={closeDeleteModal}
        className="m-auto w-[min(92vw,400px)] rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-2xl"
      >
        {deletingCompany && (
          <div>
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-3.5">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 id={deleteTitleId} className="font-bold text-slate-900 text-base mb-1.5">
              {isVi ? "Xác nhận xóa doanh nghiệp?" : "Confirm Company Deletion"}
            </h3>
            <p className="text-xs text-slate-500 mb-5 leading-relaxed">
              {isVi
                ? `Bạn có chắc chắn muốn xóa "${deletingCompany.name}"? Chỉ có thể xóa khi doanh nghiệp không còn nhà tuyển dụng hoặc tin tuyển dụng liên kết.`
                : `Are you sure you want to delete "${deletingCompany.name}"? Deletion is only allowed when no recruiters or jobs remain linked.`}
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={closeDeleteModal}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                {isVi ? "Hủy bỏ" : "Cancel"}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-sm transition cursor-pointer disabled:opacity-60"
              >
                {submitting ? (isVi ? "Đang xóa..." : "Deleting...") : isVi ? "Đồng ý xóa" : "Delete"}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
