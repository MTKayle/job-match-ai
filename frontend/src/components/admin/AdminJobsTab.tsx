"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Eye,
  MapPin,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { AdminJob, AdminJobDetail } from "@/types";
import {
  deleteAdminJobApi,
  getAdminJobDetailApi,
  getAdminJobsApi,
  SpringPage,
  updateAdminJobStatusApi,
} from "@/lib/api/admin";
import { useDialogLightDismiss } from "@/lib/hooks/useDialogLightDismiss";
import { AdminCompanyLogo } from "./AdminAvatar";

interface AdminJobsTabProps {
  isVi: boolean;
  initialStatusFilter?: string;
  initialCompanyFilter?: { id: string; name: string } | null;
  onClearExternalFilters?: () => void;
  onNotify: (msg: { type: "success" | "error"; text: string }) => void;
  onDataMutated?: () => void;
}

const PAGE_SIZE = 15;

export default function AdminJobsTab({
  isVi,
  initialStatusFilter,
  initialCompanyFilter,
  onClearExternalFilters,
  onNotify,
  onDataMutated,
}: AdminJobsTabProps) {
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>(initialStatusFilter || "ALL");
  const [companyFilter, setCompanyFilter] = useState<{ id: string; name: string } | null>(
    initialCompanyFilter || null
  );
  const [page, setPage] = useState(0);

  const [jobsPage, setJobsPage] = useState<SpringPage<AdminJob> | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Job Detail <dialog>
  const detailDialogRef = useRef<HTMLDialogElement | null>(null);
  const detailTitleId = useId();
  const [inspectJob, setInspectJob] = useState<AdminJob | null>(null);
  const [jobDetail, setJobDetail] = useState<AdminJobDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Delete <dialog>
  const deleteDialogRef = useRef<HTMLDialogElement | null>(null);
  const deleteTitleId = useId();
  const [deletingJob, setDeletingJob] = useState<AdminJob | null>(null);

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

  const loadJobs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminJobsApi({
        status: statusFilter !== "ALL" ? statusFilter : undefined,
        companyId: companyFilter?.id,
        search: appliedSearch || undefined,
        page,
        size: PAGE_SIZE,
      });
      setJobsPage(res);
    } catch (err: unknown) {
      const text = err instanceof Error ? err.message : isVi ? "Không thể tải danh sách việc làm." : "Failed to load jobs.";
      onNotifyRef.current({ type: "error", text });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, companyFilter, appliedSearch, page, isVi]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) {
        return loadJobs();
      }
      return undefined;
    });
    return () => {
      active = false;
    };
  }, [loadJobs]);

  const closeDetailModal = useCallback(() => {
    detailDialogRef.current?.close();
    setInspectJob(null);
    setJobDetail(null);
  }, []);

  const closeDeleteModal = useCallback(() => {
    deleteDialogRef.current?.close();
    setDeletingJob(null);
  }, []);

  useDialogLightDismiss(detailDialogRef, closeDetailModal);
  useDialogLightDismiss(deleteDialogRef, closeDeleteModal);

  useEffect(() => {
    if (inspectJob && detailDialogRef.current && !detailDialogRef.current.open) {
      detailDialogRef.current.showModal();
    }
  }, [inspectJob]);

  useEffect(() => {
    if (deletingJob && deleteDialogRef.current && !deleteDialogRef.current.open) {
      deleteDialogRef.current.showModal();
    }
  }, [deletingJob]);

  const handleOpenDetail = async (job: AdminJob) => {
    setInspectJob(job);
    setJobDetail(null);
    setLoadingDetail(true);
    try {
      const detail = await getAdminJobDetailApi(job.id);
      setJobDetail(detail);
    } catch (err: unknown) {
      const text = err instanceof Error ? err.message : isVi ? "Không thể tải chi tiết tin tuyển dụng." : "Failed to load job details.";
      onNotify({ type: "error", text });
      closeDetailModal();
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleUpdateJobStatus = async (
    jobId: string,
    status: "DRAFT" | "PUBLISHED" | "CLOSED" | "ARCHIVED"
  ) => {
    setSubmitting(true);
    try {
      const updated = await updateAdminJobStatusApi(jobId, status);
      setJobsPage((prev) =>
        prev
          ? {
              ...prev,
              content: prev.content.map((j) =>
                j.id === jobId
                  ? {
                      ...j,
                      status: updated.status,
                      isActive: updated.isActive,
                      aiProcessingStatus: updated.aiProcessingStatus,
                    }
                  : j
              ),
            }
          : prev
      );
      if (jobDetail && jobDetail.id === jobId) {
        setJobDetail({
          ...jobDetail,
          status: updated.status,
          isActive: updated.isActive,
          aiProcessingStatus: updated.aiProcessingStatus,
        });
      }
      onNotify({
        type: "success",
        text: isVi ? `Đã cập nhật trạng thái tin thành [${status}].` : `Job status updated to [${status}].`,
      });
      onDataMutated?.();
    } catch (err: unknown) {
      const text = err instanceof Error ? err.message : isVi ? "Không thể cập nhật trạng thái tin." : "Failed to update job status.";
      onNotify({ type: "error", text });
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingJob || submitting) return;
    setSubmitting(true);
    try {
      await deleteAdminJobApi(deletingJob.id);
      onNotify({
        type: "success",
        text: isVi ? "Đã xóa tin tuyển dụng khỏi hệ thống." : "Job posting deleted.",
      });
      closeDeleteModal();
      onDataMutated?.();
      void loadJobs();
    } catch (err: unknown) {
      const text = err instanceof Error ? err.message : isVi ? "Không thể xóa tin tuyển dụng." : "Failed to delete job.";
      onNotify({ type: "error", text });
    } finally {
      setSubmitting(false);
    }
  };

  const jobs = jobsPage?.content ?? [];
  const totalElements = jobsPage?.totalElements ?? 0;
  const totalPages = Math.max(1, jobsPage?.totalPages ?? 1);
  const startIndex = totalElements === 0 ? 0 : page * PAGE_SIZE + 1;
  const endIndex = Math.min(totalElements, (page + 1) * PAGE_SIZE);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
      {/* Filters Bar */}
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder={
                isVi ? "Tìm theo tiêu đề, tên công ty hoặc địa điểm..." : "Search title, company or location..."
              }
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#00875a] focus:ring-1 focus:ring-[#00875a] outline-hidden transition"
            />
          </div>

          {companyFilter && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold">
              <Building2 className="w-3.5 h-3.5" />
              <span>{companyFilter.name}</span>
              <button
                type="button"
                onClick={() => {
                  setCompanyFilter(null);
                  setPage(0);
                  onClearExternalFilters?.();
                }}
                className="p-0.5 rounded hover:bg-emerald-100 cursor-pointer"
                title={isVi ? "Xóa lọc công ty" : "Clear company filter"}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">{isVi ? "Trạng thái:" : "Status:"}</span>
          <select
            value={statusFilter}
            onChange={(e) => {
              setPage(0);
              setStatusFilter(e.target.value);
            }}
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-hidden focus:border-[#00875a]"
          >
            <option value="ALL">{isVi ? "Tất cả trạng thái" : "All statuses"}</option>
            <option value="PUBLISHED">{isVi ? "Đang tuyển (PUBLISHED)" : "Published"}</option>
            <option value="DRAFT">{isVi ? "Bản nháp (DRAFT)" : "Draft"}</option>
            <option value="CLOSED">{isVi ? "Đã đóng (CLOSED)" : "Closed"}</option>
            <option value="ARCHIVED">{isVi ? "Lưu trữ (ARCHIVED)" : "Archived"}</option>
          </select>
        </div>
      </div>

      {/* Jobs Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50/90 border-b border-slate-200/80 text-slate-500 text-[11px] uppercase tracking-wider font-bold">
            <tr>
              <th className="py-3.5 px-4">{isVi ? "Việc làm" : "Job"}</th>
              <th className="py-3.5 px-4">{isVi ? "Doanh nghiệp" : "Company"}</th>
              <th className="py-3.5 px-4">{isVi ? "Địa điểm & Cấp bậc" : "Location & Level"}</th>
              <th className="py-3.5 px-4 whitespace-nowrap">{isVi ? "Lượt nộp" : "Applicants"}</th>
              <th className="py-3.5 px-4 whitespace-nowrap">{isVi ? "Trạng thái" : "Status"}</th>
              <th className="py-3.5 px-4 text-right whitespace-nowrap">{isVi ? "Kiểm duyệt" : "Moderation"}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-400">
                  {isVi ? "Đang tải danh sách việc làm..." : "Loading job postings..."}
                </td>
              </tr>
            ) : jobs.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-500">
                  {isVi ? "Không tìm thấy tin tuyển dụng nào phù hợp." : "No matching job postings found."}
                </td>
              </tr>
            ) : (
              jobs.map((j) => {
                const statusBadge =
                  j.status === "PUBLISHED"
                    ? {
                        label: isVi ? "Đang tuyển" : "Published",
                        cls: "bg-emerald-50 text-emerald-800 border-emerald-200",
                        dot: "bg-emerald-500",
                      }
                    : j.status === "DRAFT"
                    ? {
                        label: isVi ? "Chờ duyệt" : "Draft",
                        cls: "bg-amber-50 text-amber-800 border-amber-200",
                        dot: "bg-amber-500",
                      }
                    : j.status === "CLOSED"
                    ? {
                        label: isVi ? "Đã đóng" : "Closed",
                        cls: "bg-slate-100 text-slate-700 border-slate-200",
                        dot: "bg-slate-400",
                      }
                    : {
                        label: isVi ? "Lưu trữ" : "Archived",
                        cls: "bg-slate-100 text-slate-500 border-slate-200",
                        dot: "bg-slate-400",
                      };

                return (
                  <tr key={j.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3.5 px-4 max-w-xs">
                      <button
                        type="button"
                        onClick={() => handleOpenDetail(j)}
                        className="font-bold text-slate-900 text-[13px] hover:text-[#00875a] transition line-clamp-1 text-left cursor-pointer"
                      >
                        {j.title}
                      </button>
                      <div className="text-[11px] text-slate-600 font-mono tabular-nums mt-0.5">
                        {j.salaryMin && j.salaryMax
                          ? `${j.salaryMin.toLocaleString("vi-VN")} – ${j.salaryMax.toLocaleString("vi-VN")} ${j.salaryCurrency}`
                          : isVi
                          ? "Thương lượng"
                          : "Negotiable"}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AdminCompanyLogo name={j.companyName} size="sm" />
                        <span className="font-semibold text-slate-800 truncate max-w-[200px]">{j.companyName}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">
                      <div className="font-medium truncate max-w-[180px]">{j.location || "Remote"}</div>
                      <div className="text-[10px] text-slate-400 font-semibold uppercase tracking-wide mt-0.5">
                        {j.jobType} • {j.jobLevel}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap tabular-nums">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold text-[11px]">
                        {j.applicantCount} {isVi ? "hồ sơ" : "apps"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border whitespace-nowrap ${statusBadge.cls}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`} />
                        {statusBadge.label}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenDetail(j)}
                          title={isVi ? "Xem chi tiết JD" : "Inspect job description"}
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 transition cursor-pointer shrink-0"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#00875a]" />
                        </button>

                        {j.status !== "PUBLISHED" && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleUpdateJobStatus(j.id, "PUBLISHED")}
                            className="px-2.5 py-1.5 rounded-lg bg-[#00875a] hover:bg-[#00704a] text-white font-bold text-[11px] transition shadow-2xs cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                          >
                            {isVi ? "Duyệt đăng" : "Publish"}
                          </button>
                        )}
                        {j.status === "PUBLISHED" && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleUpdateJobStatus(j.id, "CLOSED")}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-[11px] transition cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                          >
                            {isVi ? "Đóng tin" : "Close"}
                          </button>
                        )}
                        {j.status !== "ARCHIVED" && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleUpdateJobStatus(j.id, "ARCHIVED")}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 font-semibold text-[11px] transition cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                          >
                            {isVi ? "Lưu trữ" : "Archive"}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setDeletingJob(j)}
                          title={isVi ? "Xóa tin vĩnh viễn" : "Delete permanently"}
                          className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 transition cursor-pointer shrink-0"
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
      <div className="px-5 py-3.5 border-t border-zinc-100 bg-zinc-50/40 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500">
        <span>
          {isVi
            ? `Hiển thị ${startIndex}–${endIndex} trên tổng ${totalElements} tin tuyển dụng`
            : `Showing ${startIndex}–${endIndex} of ${totalElements} jobs`}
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

      {/* Native <dialog>: Job Detail Inspection */}
      <dialog
        ref={detailDialogRef}
        aria-labelledby={detailTitleId}
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={closeDetailModal}
        className="m-auto w-[min(94vw,720px)] max-h-[86vh] rounded-3xl border border-zinc-200 bg-white p-0 shadow-2xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white border-b border-slate-100 rounded-t-3xl">
          <div className="flex items-center gap-3 min-w-0">
            <AdminCompanyLogo name={jobDetail?.companyName || inspectJob?.companyName || "Company"} size="lg" />
            <div className="min-w-0">
              <h2 id={detailTitleId} className="font-bold text-slate-900 text-base truncate">
                {jobDetail?.title || inspectJob?.title}
              </h2>
              <p className="text-xs text-zinc-500 truncate">
                {jobDetail?.companyName || inspectJob?.companyName} •{" "}
                {jobDetail?.createdByEmail || inspectJob?.createdByEmail || "—"}
              </p>
            </div>
          </div>
          <button
            type="button"
            autoFocus
            onClick={closeDetailModal}
            aria-label={isVi ? "Đóng hộp thoại" : "Close dialog"}
            className="p-2 rounded-xl hover:bg-zinc-100 text-zinc-400 hover:text-zinc-600 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto text-xs text-zinc-700 space-y-5">
          {loadingDetail || !jobDetail ? (
            <div className="py-12 flex flex-col items-center gap-2 text-zinc-500">
              <div className="w-6 h-6 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
              <span>{isVi ? "Đang tải nội dung tin tuyển dụng..." : "Loading job details..."}</span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-2xl bg-zinc-50 border border-zinc-100">
                  <div className="text-[10px] font-semibold text-zinc-400 uppercase">
                    {isVi ? "Trạng thái" : "Status"}
                  </div>
                  <div className="font-bold text-zinc-900 mt-0.5">{jobDetail.status}</div>
                </div>
                <div className="p-3 rounded-2xl bg-zinc-50 border border-zinc-100">
                  <div className="text-[10px] font-semibold text-zinc-400 uppercase">
                    {isVi ? "Địa điểm" : "Location"}
                  </div>
                  <div className="font-bold text-zinc-900 mt-0.5 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-zinc-400" />
                    <span className="truncate">{jobDetail.location || "Remote"}</span>
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-zinc-50 border border-zinc-100">
                  <div className="text-[10px] font-semibold text-zinc-400 uppercase">
                    {isVi ? "Kinh nghiệm" : "Experience"}
                  </div>
                  <div className="font-bold text-zinc-900 mt-0.5">
                    {jobDetail.experienceMin ?? 0}
                    {jobDetail.experienceMax ? `–${jobDetail.experienceMax}` : "+"} {isVi ? "năm" : "yrs"}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-zinc-50 border border-zinc-100">
                  <div className="text-[10px] font-semibold text-zinc-400 uppercase">AI Index</div>
                  <div className="font-mono font-bold text-zinc-900 mt-0.5">
                    {jobDetail.aiProcessingStatus || "PENDING"}
                  </div>
                </div>
              </div>

              {jobDetail.requirements && jobDetail.requirements.length > 0 && (
                <div>
                  <h4 className="font-bold text-zinc-900 mb-2">
                    {isVi ? "Kỹ năng & Yêu cầu" : "Requirements"} ({jobDetail.requirements.length})
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {jobDetail.requirements.map((req, idx) => (
                      <span
                        key={idx}
                        className={`px-2.5 py-1 rounded-xl font-semibold border ${
                          req.isRequired
                            ? "bg-blue-50 text-blue-800 border-blue-200"
                            : "bg-zinc-50 text-zinc-700 border-zinc-200"
                        }`}
                      >
                        {req.name}
                        {req.minimumYears ? ` (${req.minimumYears}y)` : ""}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <h4 className="font-bold text-zinc-900 mb-2">
                  {isVi ? "Mô tả công việc (JD)" : "Job Description"}
                </h4>
                <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200/80 leading-relaxed text-zinc-700 max-h-64 overflow-y-auto space-y-1.5">
                  {(jobDetail.description || "").split("\n").map((rawLine, idx) => {
                    const line = rawLine.trim();
                    if (!line) return <div key={idx} className="h-1" />;
                    if (line.startsWith("### ")) {
                      return (
                        <h5 key={idx} className="font-bold text-zinc-900 text-xs pt-2 first:pt-0">
                          {line.replace(/^###\s*/, "")}
                        </h5>
                      );
                    }
                    if (line.startsWith("- ") || line.startsWith("• ")) {
                      return (
                        <div key={idx} className="flex items-start gap-2 pl-1">
                          <span className="text-zinc-400">•</span>
                          <span>{line.replace(/^[-•]\s*/, "")}</span>
                        </div>
                      );
                    }
                    return <p key={idx}>{line}</p>;
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-zinc-500">
                  {isVi ? "Người đăng:" : "Created by:"}{" "}
                  <strong className="text-zinc-800">{jobDetail.createdByName || "—"}</strong>
                  {jobDetail.closesOn && (
                    <>
                      {" "}
                      • {isVi ? "Hạn nộp:" : "Closes:"} {jobDetail.closesOn}
                    </>
                  )}
                </span>
                <div className="flex items-center gap-2">
                  {jobDetail.status !== "PUBLISHED" && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleUpdateJobStatus(jobDetail.id, "PUBLISHED")}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition cursor-pointer"
                    >
                      {isVi ? "Duyệt đăng" : "Publish"}
                    </button>
                  )}
                  {jobDetail.status === "PUBLISHED" && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleUpdateJobStatus(jobDetail.id, "CLOSED")}
                      className="px-3 py-1.5 rounded-xl border border-zinc-200 hover:bg-zinc-100 text-zinc-700 font-semibold transition cursor-pointer"
                    >
                      {isVi ? "Đóng tin" : "Close"}
                    </button>
                  )}
                  {jobDetail.status !== "ARCHIVED" && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleUpdateJobStatus(jobDetail.id, "ARCHIVED")}
                      className="px-3 py-1.5 rounded-xl border border-zinc-200 hover:bg-zinc-100 text-zinc-600 font-semibold transition cursor-pointer"
                    >
                      {isVi ? "Lưu trữ" : "Archive"}
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </dialog>

      {/* Native <dialog>: Delete Job Confirmation */}
      <dialog
        ref={deleteDialogRef}
        aria-labelledby={deleteTitleId}
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={closeDeleteModal}
        className="m-auto w-[min(92vw,400px)] rounded-3xl border border-zinc-200 bg-white p-6 text-center shadow-2xl"
      >
        {deletingJob && (
          <div>
            <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-3.5">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 id={deleteTitleId} className="font-bold text-zinc-900 text-base mb-1.5">
              {isVi ? "Xác nhận xóa vĩnh viễn?" : "Confirm Permanent Deletion"}
            </h3>
            <p className="text-xs text-zinc-500 mb-5 leading-relaxed">
              {isVi
                ? `Bạn có chắc chắn muốn xóa tin "${deletingJob.title}"? Hành động này không thể hoàn tác.`
                : `Are you sure you want to delete "${deletingJob.title}"? This action cannot be undone.`}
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
