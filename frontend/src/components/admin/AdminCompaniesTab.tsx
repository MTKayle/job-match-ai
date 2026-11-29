"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  ExternalLink,
  Plus,
  Search,
  Trash2,
  Users,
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

interface AdminCompaniesTabProps {
  isVi: boolean;
  onNotify: (msg: { type: "success" | "error"; text: string }) => void;
  onDataMutated?: () => void;
  onViewCompanyJobs?: (company: { id: string; name: string }) => void;
}

const PAGE_SIZE = 15;

export default function AdminCompaniesTab({
  isVi,
  onNotify,
  onDataMutated,
  onViewCompanyJobs,
}: AdminCompaniesTabProps) {
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(0);

  const [companiesPage, setCompaniesPage] = useState<SpringPage<AdminCompany> | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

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

  const closeFormModal = useCallback(() => {
    formDialogRef.current?.close();
    setCompanyModal(null);
  }, []);

  const closeDeleteModal = useCallback(() => {
    deleteDialogRef.current?.close();
    setDeletingCompany(null);
  }, []);

  useDialogLightDismiss(formDialogRef, closeFormModal);
  useDialogLightDismiss(deleteDialogRef, closeDeleteModal);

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

  const companies = companiesPage?.content ?? [];
  const totalElements = companiesPage?.totalElements ?? 0;
  const totalPages = Math.max(1, companiesPage?.totalPages ?? 1);
  const startIndex = totalElements === 0 ? 0 : page * PAGE_SIZE + 1;
  const endIndex = Math.min(totalElements, (page + 1) * PAGE_SIZE);

  return (
    <div className="bg-white rounded-3xl border border-zinc-200/90 shadow-2xs overflow-hidden">
      {/* Header & Single Add Button */}
      <div className="p-5 border-b border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder={isVi ? "Tìm kiếm doanh nghiệp theo tên..." : "Search company by name..."}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs text-zinc-900 placeholder-zinc-400 focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-hidden transition"
          />
        </div>

        <button
          type="button"
          onClick={() => handleOpenCompanyModal("create")}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{isVi ? "Thêm Doanh nghiệp Mới" : "New Company"}</span>
        </button>
      </div>

      {/* Companies Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-zinc-50/70 border-b border-zinc-200/80 text-zinc-500 uppercase tracking-wider font-semibold">
            <tr>
              <th className="py-3 px-4">{isVi ? "Tên Doanh nghiệp" : "Company Name"}</th>
              <th className="py-3 px-4">Website</th>
              <th className="py-3 px-4">{isVi ? "Tin tuyển dụng" : "Jobs (Active / Total)"}</th>
              <th className="py-3 px-4">{isVi ? "NTD liên kết" : "Recruiters"}</th>
              <th className="py-3 px-4 text-right">{isVi ? "Thao tác" : "Actions"}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="py-10 text-center text-zinc-400">
                  {isVi ? "Đang tải danh sách doanh nghiệp..." : "Loading companies..."}
                </td>
              </tr>
            ) : companies.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-10 text-center text-zinc-500">
                  {isVi ? "Không tìm thấy doanh nghiệp nào phù hợp." : "No matching companies found."}
                </td>
              </tr>
            ) : (
              companies.map((c) => (
                <tr key={c.id} className="hover:bg-zinc-50/60 transition">
                  <td className="py-3.5 px-4 max-w-sm">
                    <div className="font-bold text-zinc-900 text-sm">{c.name}</div>
                    <div className="text-[11px] text-zinc-500 line-clamp-1">
                      {c.description || (isVi ? "Chưa có mô tả" : "No description")}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-zinc-600">
                    {c.website ? (
                      <a
                        href={c.website}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-600 hover:underline inline-flex items-center gap-1"
                      >
                        <span>{c.website.replace(/^https?:\/\//, "")}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      "---"
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <button
                      type="button"
                      onClick={() => onViewCompanyJobs?.({ id: c.id, name: c.name })}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-zinc-50 hover:bg-blue-50 border border-zinc-200 hover:border-blue-200 text-zinc-800 hover:text-blue-800 font-semibold transition cursor-pointer"
                      title={isVi ? "Xem các tin tuyển dụng của công ty này" : "View jobs of this company"}
                    >
                      <span className="text-emerald-700 font-bold">{c.activeJobs}</span>
                      <span className="text-zinc-400">/</span>
                      <span>
                        {c.totalJobs} {isVi ? "tin" : "jobs"}
                      </span>
                    </button>
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                      <Users className="w-3 h-3" />
                      <span>{c.recruiterCount}</span>
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenCompanyModal("edit", c)}
                        title={isVi ? "Chỉnh sửa thông tin" : "Edit company"}
                        className="p-1.5 rounded-lg border border-zinc-200 hover:bg-zinc-100 text-zinc-600 transition cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingCompany(c)}
                        title={isVi ? "Xóa doanh nghiệp" : "Delete company"}
                        className="p-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-600 transition cursor-pointer"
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

      {/* Pagination Bar */}
      <div className="px-5 py-3.5 border-t border-zinc-100 bg-zinc-50/40 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500">
        <span>
          {isVi
            ? `Hiển thị ${startIndex}–${endIndex} trên tổng ${totalElements} doanh nghiệp`
            : `Showing ${startIndex}–${endIndex} of ${totalElements} companies`}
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

      {/* Native <dialog>: Create / Edit Company */}
      <dialog
        ref={formDialogRef}
        aria-labelledby={formTitleId}
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={closeFormModal}
        className="m-auto w-[min(92vw,460px)] rounded-3xl border border-zinc-200 bg-white p-6 shadow-2xl"
      >
        {companyModal && (
          <form onSubmit={handleSaveCompany}>
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2.5 rounded-2xl bg-blue-100 text-blue-800">
                <Building2 className="w-5 h-5" />
              </div>
              <h3 id={formTitleId} className="font-bold text-zinc-900 text-base">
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
                  placeholder={isVi ? "Mô tả ngắn gọn về quy mô, sản phẩm..." : "Brief company description..."}
                  className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl focus:bg-white focus:border-blue-500 outline-hidden resize-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeFormModal}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-600 hover:bg-zinc-100 transition cursor-pointer"
              >
                {isVi ? "Hủy" : "Cancel"}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition cursor-pointer disabled:opacity-60"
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
        className="m-auto w-[min(92vw,400px)] rounded-3xl border border-zinc-200 bg-white p-6 text-center shadow-2xl"
      >
        {deletingCompany && (
          <div>
            <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-3.5">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 id={deleteTitleId} className="font-bold text-zinc-900 text-base mb-1.5">
              {isVi ? "Xác nhận xóa doanh nghiệp?" : "Confirm Company Deletion"}
            </h3>
            <p className="text-xs text-zinc-500 mb-5 leading-relaxed">
              {isVi
                ? `Bạn có chắc chắn muốn xóa "${deletingCompany.name}"? Chỉ có thể xóa khi doanh nghiệp không còn nhà tuyển dụng hoặc tin tuyển dụng liên kết.`
                : `Are you sure you want to delete "${deletingCompany.name}"? Deletion is only allowed when no recruiters or jobs remain linked.`}
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={closeDeleteModal}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-600 hover:bg-zinc-100 transition cursor-pointer"
              >
                {isVi ? "Hủy bỏ" : "Cancel"}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-700 text-white shadow-sm transition cursor-pointer disabled:opacity-60"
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
