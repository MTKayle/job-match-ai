"use client";

import React, { useState, useEffect, useRef, useMemo, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { archiveCvApi } from "@/lib/api/candidate";
import { CV } from "@/types";
import { formatDate } from "@/lib/utils";
import { normalizeVi } from "@/lib/data/cvSuggestions";
import { CVRenderView, CVTemplateId } from "@/components/candidate/CVTemplates";
import { getStoredAccessToken, API_BASE_URL } from "@/lib/api-client";
import {
  FileText,
  UploadCloud,
  Star,
  Trash2,
  Sparkles,
  Award,
  GraduationCap,
  Briefcase,
  Layers,
  ArrowRight,
  ExternalLink,
  Plus,
  Edit3,
  Eye,
  Download,
  FileCheck,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  FolderOpen,
  Archive,
  Search,
  Palette,
  Pencil,
  Check,
  X,
  Loader2,
  AlertTriangle,
} from "lucide-react";

const TEMPLATE_LABEL_MAP: Record<string, string> = {
  "simple-dung": "Tiêu chuẩn (Kinh doanh)",
  "simple-trang": "Tiêu chuẩn (Ít KN)",
  "professional-nhu": "Chuyên nghiệp (Quản lý)",
  "it-modern": "Hiện đại IT & Tech",
  "executive": "Executive Cấp Cao",
  "creative": "Sáng tạo Minimalist",
  "harvard-ats": "Harvard Chuẩn ATS",
  "novoresume-compact": "Novoresume Chuyên nghiệp",
  "zety-cascade": "Zety Cascade 2 Cột",
  "vietnamworks-senior": "Senior Quản lý",
  "cakeresume-product": "Product & Tech",
  "canva-editorial": "Editorial Sáng tạo",
  "topcv-dynamic": "Năng động (Fresher)",
  "stanford-classic": "Stanford Ivy League",
  "enhancv-impact": "Enhancv Điểm nhấn",
};

type CvFilterType = "all" | "builder" | "upload" | "archived";

function CVManagementContent() {
  const searchParams = useSearchParams();
  const actionParam = searchParams.get("action");
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const {
    cvs,
    candidate,
    uploadCvFile,
    deleteCvBackend,
    activateCvBackend,
    renameCvBackend,
    fetchBackendCvs,
  } = useAppStore();

  const [selectedCvId, setSelectedCvId] = useState<string | null>(cvs[0]?.id || null);
  const [activeTab, setActiveTab] = useState<"preview" | "extracted">("preview");
  const [previewOverrides, setPreviewOverrides] = useState<Record<string, "studio" | "pdf">>({});
  const [zoomScale, setZoomScale] = useState<number>(100);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [pdfBlobState, setPdfBlobState] = useState<{ key: string; url: string | null; error?: boolean } | null>(null);
  const [showUploadPrompt, setShowUploadPrompt] = useState(actionParam === "upload");
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Filter & Search
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<CvFilterType>("all");

  // Inline Rename
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [isRenaming, setIsRenaming] = useState(false);

  const selectedCv = useMemo(() => {
    if (cvs.length === 0) return null;
    return cvs.find((c) => c.id === selectedCvId) || cvs[0];
  }, [cvs, selectedCvId]);

  const previewMode: "studio" | "pdf" = selectedCv
    ? previewOverrides[selectedCv.id] ?? (selectedCv.source === "builder" ? "studio" : "pdf")
    : "studio";

  const setPreviewMode = (mode: "studio" | "pdf") => {
    if (!selectedCv) return;
    setPreviewOverrides((prev) => ({ ...prev, [selectedCv.id]: mode }));
  };

  const currentPdfKey = selectedCv ? `${selectedCv.id}:${selectedCv.version || 1}` : "";
  const pdfBlobUrl = selectedCv?.pdfUrl?.startsWith("blob:")
    ? selectedCv.pdfUrl
    : pdfBlobState?.key === currentPdfKey
    ? pdfBlobState.url
    : null;
  const pdfLoadError = Boolean(
    selectedCv &&
      !selectedCv.pdfUrl?.startsWith("blob:") &&
      pdfBlobState?.key === currentPdfKey &&
      pdfBlobState.error
  );

  const filteredCvs = useMemo(() => {
    const q = normalizeVi(searchQuery);
    return cvs.filter((cv) => {
      if (filterType === "archived") {
        if (cv.status !== "ARCHIVED") return false;
      } else {
        if (cv.status === "ARCHIVED") return false;
        if (filterType === "builder" && cv.source !== "builder") return false;
        if (filterType === "upload" && cv.source === "builder") return false;
      }

      if (!q) return true;
      const haystack = [
        cv.title,
        cv.fileName,
        cv.extractedData.title,
        cv.extractedData.fullName,
        ...(cv.extractedData.skills || []),
      ]
        .filter(Boolean)
        .join(" ");
      return normalizeVi(haystack).includes(q);
    });
  }, [cvs, filterType, searchQuery]);

  const primaryCv = useMemo(() => cvs.find((c) => c.isPrimary) || cvs[0] || null, [cvs]);
  const studioCount = useMemo(() => cvs.filter((c) => c.source === "builder" && c.status !== "ARCHIVED").length, [cvs]);
  const uploadCount = useMemo(() => cvs.filter((c) => c.source !== "builder" && c.status !== "ARCHIVED").length, [cvs]);
  const archivedCount = useMemo(() => cvs.filter((c) => c.status === "ARCHIVED").length, [cvs]);

  const showToast = (msg: string, ms = 3200) => {
    setActionMsg(msg);
    setTimeout(() => setActionMsg(null), ms);
  };

  // Sync default preview mode when switching CVs
  const selectCv = (cv: CV) => {
    setSelectedCvId(cv.id);
    setZoomScale(100);
  };

  useEffect(() => {
    fetchBackendCvs();
  }, [fetchBackendCvs]);

  const hasAnyExtracting = useMemo(
    () =>
      cvs.some(
        (c) =>
          c.source !== "builder" &&
          (c.aiProcessingStatus === "PENDING" || c.aiProcessingStatus === "PROCESSING")
      ),
    [cvs]
  );

  // Auto-poll uploaded CVs while AI extraction is still PENDING or PROCESSING
  useEffect(() => {
    if (!hasAnyExtracting) return;
    const pollTimer = setTimeout(() => {
      fetchBackendCvs();
    }, 3000);
    return () => clearTimeout(pollTimer);
  }, [hasAnyExtracting, cvs, fetchBackendCvs]);

  const isSelectedExtracting = Boolean(
    selectedCv &&
      selectedCv.source !== "builder" &&
      (selectedCv.aiProcessingStatus === "PENDING" ||
        selectedCv.aiProcessingStatus === "PROCESSING")
  );
  const isSelectedExtractFailed = Boolean(
    selectedCv &&
      selectedCv.source !== "builder" &&
      selectedCv.aiProcessingStatus === "FAILED"
  );

  // Load PDF as blob URL for authentic in-browser preview
  const selectedCvIdVal = selectedCv?.id;
  const selectedCvPdfUrl = selectedCv?.pdfUrl;
  const selectedCvVersion = selectedCv?.version || 1;
  useEffect(() => {
    if (!selectedCvIdVal || selectedCvPdfUrl?.startsWith("blob:")) {
      return;
    }

    const requestKey = `${selectedCvIdVal}:${selectedCvVersion}`;
    let active = true;
    let createdUrl: string | null = null;
    async function loadPdf() {
      try {
        const token = getStoredAccessToken();
        const targetUrl = selectedCvPdfUrl || `/api/v1/candidates/me/cvs/${selectedCvIdVal}/file`;
        const fullUrl = targetUrl.startsWith("http") ? targetUrl : `${API_BASE_URL}${targetUrl}`;
        const res = await fetch(fullUrl, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const blob = await res.blob();
          if (active) {
            createdUrl = URL.createObjectURL(blob);
            setPdfBlobState({ key: requestKey, url: createdUrl, error: false });
          }
        } else if (active) {
          setPdfBlobState({ key: requestKey, url: null, error: true });
        }
      } catch {
        if (active) setPdfBlobState({ key: requestKey, url: null, error: true });
      }
    }

    loadPdf();

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [selectedCvIdVal, selectedCvPdfUrl, selectedCvVersion]);

  const handleArchiveCv = async (cvId: string) => {
    try {
      await archiveCvApi(cvId);
      await fetchBackendCvs();
      showToast("Đã lưu trữ (Archive) CV thành công.");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Không thể lưu trữ CV này.";
      showToast(msg, 3500);
    }
  };

  const handleStartRename = (cv: CV) => {
    setRenamingId(cv.id);
    setRenameDraft(cv.title);
  };

  const handleSubmitRename = async (cvId: string) => {
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      setRenamingId(null);
      return;
    }
    setIsRenaming(true);
    const res = await renameCvBackend(cvId, trimmed);
    setIsRenaming(false);
    setRenamingId(null);
    if (res.success) {
      showToast(`Đã đổi tên CV thành "${trimmed}"`);
    } else {
      showToast(res.error || "Không thể đổi tên CV.");
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadProgress(25);

    const progressTimer = setInterval(() => {
      setUploadProgress((prev) => (prev < 85 ? prev + 15 : prev));
    }, 150);

    try {
      const result = await uploadCvFile(file);
      clearInterval(progressTimer);
      setUploadProgress(100);

      if (result.cv) {
        setSelectedCvId(result.cv.id);
        setActiveTab("preview");
        setPreviewOverrides((prev) => ({ ...prev, [result.cv!.id]: "pdf" }));
        setZoomScale(100);
        showToast("Đã tải lên CV (PDF)! AI đang trích xuất dữ liệu...");
      } else if (result.error) {
        showToast(result.error, 4000);
      }
    } catch (err) {
      console.error("Upload error:", err);
    } finally {
      setTimeout(() => {
        setIsUploading(false);
        setUploadProgress(0);
      }, 500);
      e.target.value = "";
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1">
      {/* Top Header */}
      <div className="mb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-gradient-to-br from-[#009951] to-teal-600 text-white rounded-xl shadow-xs">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              Quản lý Hồ sơ &amp; CV
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Phân loại rõ từng bản CV theo mẫu Studio hoặc PDF tải lên, xem trước trực quan và đồng bộ ứng tuyển
            </p>
          </div>
        </div>

        {/* Action CTAs */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <Link
            href="/cv/builder"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#009951] hover:bg-[#008043] text-white rounded-xl text-xs font-bold shadow-md cursor-pointer transition hover:-translate-y-0.5"
          >
            <Sparkles className="w-4 h-4 text-emerald-100" />
            <span>Kho Mẫu &amp; Tạo CV mới</span>
          </Link>

          <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-emerald-50/70 text-slate-700 hover:text-[#00875a] border border-slate-200 hover:border-emerald-200 rounded-xl text-xs font-semibold shadow-2xs cursor-pointer transition">
            <UploadCloud className="w-4 h-4 text-[#00875a]" />
            <span>Tải lên CV (PDF)</span>
            <input
              ref={uploadInputRef}
              type="file"
              accept=".pdf"
              onChange={(e) => {
                setShowUploadPrompt(false);
                handleFileUpload(e);
              }}
              className="hidden"
              disabled={isUploading}
            />
          </label>
        </div>
      </div>

      {/* Prompt banner when navigated via /cv?action=upload */}
      {showUploadPrompt && (
        <div className="mb-5 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-emerald-950">
            <UploadCloud className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>
              <strong>Tải lên CV (PDF) của bạn:</strong> Chọn tệp PDF từ máy để AI tự động trích xuất kỹ năng và mở khóa so khớp việc làm / phỏng vấn theo CV.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer transition"
            >
              Chọn file PDF ngay
            </button>
            <button
              type="button"
              onClick={() => setShowUploadPrompt(false)}
              className="px-2.5 py-2 text-emerald-700 hover:bg-emerald-100 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      {actionMsg && (
        <div className="mb-5 p-3 rounded-xl bg-emerald-950 text-white text-xs font-semibold flex items-center justify-between shadow-md border border-emerald-700/60">
          <span>{actionMsg}</span>
          <button
            type="button"
            onClick={() => setActionMsg(null)}
            aria-label="Đóng thông báo"
            className="text-emerald-300 hover:text-white cursor-pointer p-0.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Compact Summary Strip (3 cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        <div className="p-3.5 bg-white rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-zinc-100 text-zinc-900 flex items-center justify-center shrink-0">
            <FolderOpen className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Tổng CV lưu trữ</p>
            <p className="text-sm font-extrabold text-slate-900">
              {cvs.length} bản{" "}
              <span className="text-[11px] font-medium text-slate-500">
                ({studioCount} Studio • {uploadCount} PDF)
              </span>
            </p>
          </div>
        </div>

        <div className="p-3.5 bg-white rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Star className="w-5 h-5 fill-amber-500" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">CV chính đang ứng tuyển</p>
            <p className="text-xs font-bold text-slate-900 truncate">
              {primaryCv ? primaryCv.title : "Chưa chọn"}
            </p>
            {primaryCv && (
              <p className="text-[10.5px] text-slate-500 truncate">
                {primaryCv.extractedData.title} • {primaryCv.extractedData.skills.length} kỹ năng
              </p>
            )}
          </div>
        </div>

        <div className="p-3.5 bg-white rounded-2xl border border-slate-200/80 shadow-2xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Palette className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Hồ sơ ứng viên</p>
              <p className="text-xs font-bold text-slate-900 truncate">
                {candidate.name || "Cập nhật thông tin"}
              </p>
            </div>
          </div>
          <Link
            href="/profile"
            className="text-[11px] font-bold text-zinc-900 hover:underline shrink-0"
          >
            Sửa hồ sơ →
          </Link>
        </div>
      </div>

      {/* Uploading Progress Notification */}
      {isUploading && (
        <div className="mb-6 p-4 rounded-2xl bg-zinc-50 border border-zinc-200 animate-in fade-in shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-900 mb-2">
            <span className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#009951] animate-spin" />
              Đang tải lên và phân tích dữ liệu CV...
            </span>
            <span className="text-[#00875a] font-bold">{uploadProgress}%</span>
          </div>
          <div className="w-full h-2 bg-emerald-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#009951] transition-all duration-300 rounded-full"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Main Grid: Left List (4 cols) & Right Document Desk (8 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Search, Filter & Distinguishable CV Cards */}
        <div className="lg:col-span-4 space-y-3">
          {/* Search & Filter */}
          <div className="bg-white p-3 rounded-2xl border border-slate-200/80 shadow-2xs space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo tên CV, vị trí, kỹ năng..."
                aria-label="Tìm kiếm CV"
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-zinc-900"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
              {(
                [
                  { id: "all", label: `Tất cả (${cvs.filter((c) => c.status !== "ARCHIVED").length})` },
                  { id: "builder", label: `Studio CV (${studioCount})` },
                  { id: "upload", label: `PDF (${uploadCount})` },
                  ...(archivedCount > 0 ? [{ id: "archived" as const, label: `Lưu trữ (${archivedCount})` }] : []),
                ] as Array<{ id: CvFilterType; label: string }>
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilterType(pill.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                    filterType === pill.id
                      ? "bg-[#009951] text-white shadow-2xs"
                      : "bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-[#00875a]"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            {/* Quick Create Card */}
            <Link
              href="/cv/builder"
              className="p-3.5 rounded-2xl border-2 border-dashed border-emerald-300/80 bg-emerald-50/40 hover:border-[#009951] hover:bg-emerald-50/70 cursor-pointer transition-all flex items-center justify-between group shadow-2xs hover:shadow-xs"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white border border-emerald-200 text-[#00875a] flex items-center justify-center shadow-2xs group-hover:scale-105 transition shrink-0">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 group-hover:text-[#00875a] transition">
                    Tạo CV mới trực tuyến
                  </p>
                  <p className="text-[10.5px] text-slate-500">15 Mẫu chuẩn Doanh nghiệp &amp; ATS</p>
                </div>
              </div>
              <span className="text-[10px] font-bold text-[#00875a] bg-white border border-emerald-200 px-2.5 py-1 rounded-lg shrink-0 flex items-center gap-1 group-hover:bg-[#009951] group-hover:text-white transition">
                Tạo ngay <ArrowRight className="w-3 h-3" />
              </span>
            </Link>

            {filteredCvs.length === 0 && (
              <div className="p-6 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-500">
                Không tìm thấy bản CV nào phù hợp với bộ lọc hiện tại.
              </div>
            )}

            {/* List of Distinguishable CV Cards */}
            {filteredCvs.map((cv) => {
              const isSelected = selectedCv?.id === cv.id;
              const isStudio = cv.source === "builder";
              const accent = isStudio ? cv.accentColor || "#18181b" : "#475569";
              const tplName = cv.templateId ? TEMPLATE_LABEL_MAP[cv.templateId] || cv.templateId : null;
              const skills = cv.extractedData.skills || [];

              return (
                <div
                  key={cv.id}
                  onClick={() => selectCv(cv)}
                  className={`p-3.5 rounded-2xl border cursor-pointer transition-all relative overflow-hidden ${
                    isSelected
                      ? "bg-white border-zinc-900 shadow-md ring-2 ring-zinc-900/10"
                      : "bg-white border-slate-200/80 hover:border-zinc-300 hover:shadow-xs"
                  }`}
                >
                  {/* Color Accent Strip */}
                  <div
                    className="absolute left-0 top-0 bottom-0 w-1.5"
                    style={{ backgroundColor: isSelected || isStudio ? accent : "#e2e8f0" }}
                  />

                  <div className="flex items-start justify-between gap-2 pl-2">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 text-white shadow-2xs"
                        style={{ backgroundColor: isStudio ? accent : "#f1f5f9", color: isStudio ? "#ffffff" : "#475569" }}
                      >
                        {isStudio ? <Palette className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
                      </div>

                      <div className="min-w-0 flex-1">
                        {renamingId === cv.id ? (
                          <div
                            className="flex items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="text"
                              autoFocus
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") void handleSubmitRename(cv.id);
                                if (e.key === "Escape") setRenamingId(null);
                              }}
                              aria-label="Tên mới cho CV"
                              className="w-full text-xs font-bold px-2 py-1 border border-zinc-900 rounded-md focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={isRenaming}
                              onClick={() => void handleSubmitRename(cv.id)}
                              aria-label="Lưu tên CV"
                              className="p-1 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingId(null)}
                              aria-label="Hủy đổi tên"
                              className="p-1 text-slate-400 hover:bg-slate-100 rounded cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <h3 className="font-extrabold text-xs sm:text-sm text-slate-900 truncate">
                            {cv.title}
                          </h3>
                        )}

                        <p className="text-[11px] font-semibold text-slate-600 mt-0.5 truncate">
                          {cv.extractedData.title || "Chưa cập nhật chức danh"}
                        </p>

                        <div className="flex items-center flex-wrap gap-1.5 mt-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                              isStudio
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : "bg-slate-100 text-slate-700 border-slate-200"
                            }`}
                          >
                            {isStudio ? `Studio • ${tplName || "Mẫu"}` : "PDF tải lên"}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">
                            v{cv.version || 1} • {cv.fileSize}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {cv.source !== "builder" &&
                        (cv.aiProcessingStatus === "PENDING" ||
                          cv.aiProcessingStatus === "PROCESSING") && (
                          <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold rounded-md flex items-center gap-1 shadow-2xs">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            Đang trích xuất...
                          </span>
                        )}
                      {cv.source !== "builder" && cv.aiProcessingStatus === "FAILED" && (
                        <span className="px-2 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold rounded-md flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          Trích xuất lỗi
                        </span>
                      )}
                      {cv.isPrimary && (
                        <span className="px-2 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-bold rounded-md flex items-center gap-1 shadow-2xs">
                          <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                          Bản chính
                        </span>
                      )}
                      {cv.status === "ARCHIVED" && (
                        <span className="px-2 py-0.5 bg-zinc-100 text-zinc-600 text-[10px] font-bold rounded-md">
                          Lưu trữ
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Top 3 Distinguishing Skills */}
                  {skills.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2.5 pl-2">
                      {skills.slice(0, 3).map((sk) => (
                        <span
                          key={sk}
                          className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md text-[10px] font-medium truncate max-w-[110px]"
                        >
                          {sk}
                        </span>
                      ))}
                      {skills.length > 3 && (
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
                          +{skills.length - 3}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Footer metadata & actions */}
                  <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-100 text-xs pl-2">
                    <span className="text-[10.5px] text-slate-400">
                      Cập nhật: {formatDate(cv.uploadedAt)}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {!cv.isPrimary && cv.status !== "ARCHIVED" && (
                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            await activateCvBackend(cv.id);
                          }}
                          className="px-2.5 py-0.5 rounded-md bg-[#009951] hover:bg-[#008043] text-white text-[10.5px] font-bold cursor-pointer transition"
                        >
                          Đặt bản chính
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStartRename(cv);
                        }}
                        className="text-slate-400 hover:text-zinc-900 p-1 cursor-pointer transition"
                        title="Đổi tên CV"
                        aria-label="Đổi tên CV"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {!cv.isPrimary && cv.status !== "ARCHIVED" && (
                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            await handleArchiveCv(cv.id);
                          }}
                          className="text-slate-400 hover:text-amber-600 p-1 cursor-pointer transition"
                          title="Lưu trữ (Archive) CV"
                          aria-label="Lưu trữ CV"
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {cvs.length > 1 && (
                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            const ok = await deleteCvBackend(cv.id);
                            if (ok) {
                              showToast("Đã xóa CV.");
                              if (selectedCv?.id === cv.id) {
                                const remaining = cvs.filter((c) => c.id !== cv.id);
                                if (remaining[0]) selectCv(remaining[0]);
                              }
                            } else {
                              showToast("Không thể xóa CV đang gắn với đơn ứng tuyển. Hãy dùng Lưu trữ.");
                            }
                          }}
                          className="text-slate-400 hover:text-red-600 p-1 cursor-pointer transition"
                          title="Xóa CV"
                          aria-label="Xóa CV"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: High-End Document Desk */}
        <div className="lg:col-span-8">
          {selectedCv ? (
            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-md overflow-hidden">
              {/* Top Meta Bar */}
              <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50/70">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight truncate">
                      {selectedCv.title}
                    </h2>
                    <button
                      type="button"
                      onClick={() => handleStartRename(selectedCv)}
                      className="p-1 text-slate-400 hover:text-zinc-900 rounded-md hover:bg-slate-200/60 transition cursor-pointer"
                      title="Đổi tên CV"
                      aria-label="Đổi tên CV đang xem"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {selectedCv.isPrimary && (
                      <span className="px-2.5 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-bold rounded-md flex items-center gap-1 shadow-2xs">
                        <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                        Bản chính
                      </span>
                    )}
                    <span
                      className={`px-2.5 py-0.5 text-[10px] font-bold rounded-md border flex items-center gap-1.5 ${
                        selectedCv.source === "builder"
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : "bg-slate-100 text-slate-700 border-slate-200"
                      }`}
                    >
                      {selectedCv.source === "builder" && (
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: selectedCv.accentColor || "#18181b" }}
                        />
                      )}
                      {selectedCv.source === "builder"
                        ? `Studio • ${TEMPLATE_LABEL_MAP[selectedCv.templateId || ""] || selectedCv.templateId}`
                        : "PDF tải lên"}
                    </span>
                    <span className="px-2 py-0.5 bg-white text-slate-600 text-[10px] font-mono rounded-md border border-slate-200">
                      v{selectedCv.version || 1}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Chức danh: <span className="font-semibold text-slate-700">{selectedCv.extractedData.title}</span> • Tệp:{" "}
                    <span className="font-semibold text-slate-700">{selectedCv.fileName}</span> ({selectedCv.fileSize}) • Cập nhật:{" "}
                    {formatDate(selectedCv.uploadedAt)}
                  </p>
                </div>

                {/* Primary Action Buttons */}
                {(() => {
                  const effectivePdfUrl = pdfLoadError ? null : pdfBlobUrl || (selectedCv.pdfUrl?.startsWith("blob:") ? selectedCv.pdfUrl : null);
                  return (
                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      {effectivePdfUrl && (
                        <a
                          href={effectivePdfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-zinc-50 text-slate-700 text-xs font-semibold rounded-xl border border-slate-200 shadow-2xs transition"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                          <span>Mở PDF</span>
                        </a>
                      )}

                      <Link
                        href={`/cv/builder?id=${selectedCv.id}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#009951] hover:bg-[#008043] text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-sm"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{selectedCv.source === "builder" ? "Sửa trong Studio CV" : "Thiết kế lại trong Studio"}</span>
                      </Link>

                      {!selectedCv.isPrimary && selectedCv.status !== "ARCHIVED" && (
                        <button
                          type="button"
                          onClick={async () => {
                            await activateCvBackend(selectedCv.id);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold rounded-xl cursor-pointer transition"
                        >
                          <Star className="w-3.5 h-3.5 text-amber-600" />
                          <span>Đặt bản chính</span>
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* View Switcher Tabs & Desk Controls */}
              <div className="px-5 pt-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab("preview")}
                    className={`pb-3 px-3 text-xs sm:text-sm font-bold flex items-center gap-2 border-b-2 transition cursor-pointer ${
                      activeTab === "preview"
                        ? "border-zinc-900 text-zinc-950"
                        : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Eye className="w-4 h-4" />
                    <span>Xem trước CV</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab("extracted")}
                    className={`pb-3 px-3 text-xs sm:text-sm font-bold flex items-center gap-2 border-b-2 transition cursor-pointer ${
                      activeTab === "extracted"
                        ? "border-zinc-900 text-zinc-950"
                        : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {isSelectedExtracting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                        <span className="text-emerald-700">Đang trích xuất dữ liệu...</span>
                      </>
                    ) : isSelectedExtractFailed ? (
                      <>
                        <AlertTriangle className="w-4 h-4 text-rose-600" />
                        <span className="text-rose-700">Dữ liệu hồ sơ (Lỗi trích xuất)</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4 text-zinc-900" />
                        <span>Dữ liệu hồ sơ ({selectedCv.extractedData.skills.length} kỹ năng)</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Preview Mode Toggle (Studio vs Exported PDF) + Zoom */}
                {activeTab === "preview" && (
                  <div className="flex items-center gap-2 pb-2 flex-wrap">
                    {selectedCv.source === "builder" && (
                      <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[11px] font-bold">
                        <button
                          type="button"
                          onClick={() => setPreviewMode("studio")}
                          className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                            previewMode === "studio" ? "bg-white text-zinc-950 shadow-2xs" : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          Bản thiết kế Studio
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewMode("pdf")}
                          className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                            previewMode === "pdf" ? "bg-white text-zinc-950 shadow-2xs" : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          Tệp PDF đã xuất
                        </button>
                      </div>
                    )}

                    {previewMode === "studio" && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setZoomScale((prev) => Math.max(75, prev - 10))}
                          className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                          title="Thu nhỏ"
                          aria-label="Thu nhỏ"
                        >
                          <ZoomOut className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-xs font-bold text-slate-600 px-1.5 min-w-[44px] text-center">
                          {zoomScale}%
                        </span>
                        <button
                          type="button"
                          onClick={() => setZoomScale((prev) => Math.min(125, prev + 10))}
                          className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                          title="Phóng to"
                          aria-label="Phóng to"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setZoomScale(100)}
                          className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                          title="Đặt lại 100%"
                          aria-label="Đặt lại 100%"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Tab 1: Visual CV Preview Stage */}
              {activeTab === "preview" && (
                <div className="p-4 sm:p-8 bg-[#eef2f6] min-h-[650px] flex flex-col items-center justify-start overflow-x-auto">
                  {previewMode === "studio" ? (
                    <div className="w-full flex flex-col items-center space-y-3">
                      <div className="w-full max-w-[820px] flex items-center justify-between text-xs text-slate-600 bg-white px-4 py-2.5 rounded-xl border border-slate-200 shadow-2xs">
                        <span className="flex items-center gap-2 font-medium text-slate-700">
                          <Palette className="w-4 h-4 text-emerald-700" />
                          Hiển thị đúng mẫu Studio ({TEMPLATE_LABEL_MAP[selectedCv.templateId || ""] || selectedCv.templateId || "Tiêu chuẩn"})
                        </span>
                        <div className="flex items-center gap-3">
                          {(pdfBlobUrl || selectedCv.pdfUrl) && (
                            <a
                              href={pdfBlobUrl || selectedCv.pdfUrl}
                              download={selectedCv.fileName}
                              className="inline-flex items-center gap-1 text-slate-600 hover:text-zinc-900 font-semibold"
                            >
                              <Download className="w-3.5 h-3.5" /> Tải PDF
                            </a>
                          )}
                          <Link
                            href={`/cv/builder?id=${selectedCv.id}`}
                            className="inline-flex items-center gap-1 text-zinc-900 hover:underline font-bold"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Chỉnh sửa
                          </Link>
                        </div>
                      </div>

                      <div
                        className="w-full max-w-[820px] bg-white rounded-2xl shadow-2xl border border-slate-300/80 transition-transform duration-200 origin-top overflow-hidden"
                        style={{ transform: `scale(${zoomScale / 100})` }}
                      >
                        <CVRenderView
                          data={selectedCv.extractedData}
                          templateId={(selectedCv.templateId as CVTemplateId) || "simple-dung"}
                          accentColor={selectedCv.accentColor || "#18181b"}
                        />
                      </div>
                    </div>
                  ) : pdfLoadError ? (
                    <div className="w-full max-w-[760px] bg-white rounded-2xl border border-slate-200 shadow-xs p-8 sm:p-12 text-center space-y-4 my-6">
                      <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
                        <FileText className="w-7 h-7" />
                      </div>
                      <div className="max-w-md mx-auto space-y-1.5">
                        <h3 className="text-base font-bold text-slate-900">
                          Không tìm thấy tệp PDF gốc trên máy chủ lưu trữ
                        </h3>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          Tệp <span className="font-semibold text-slate-700">{selectedCv.fileName}</span> chưa có bản lưu vật lý trên đĩa cục bộ (hoặc đã được dọn dẹp). Dữ liệu phân tích vẫn được bảo toàn; bạn có thể tải lại tệp PDF mới hoặc chỉnh sửa ngay trong Studio CV.
                        </p>
                      </div>
                      <div className="flex items-center justify-center gap-2.5 pt-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setShowUploadPrompt(true)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 rounded-xl text-xs font-semibold cursor-pointer transition shadow-2xs"
                        >
                          <UploadCloud className="w-3.5 h-3.5" />
                          <span>Tải lên lại tệp PDF</span>
                        </button>
                        <Link
                          href={`/cv/builder?id=${selectedCv.id}`}
                          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#009951] hover:bg-[#008043] text-white rounded-xl text-xs font-bold transition shadow-xs"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Thiết kế lại trong Studio</span>
                        </Link>
                      </div>
                    </div>
                  ) : !pdfBlobUrl ? (
                    <div className="w-full h-[520px] flex flex-col items-center justify-center gap-3 text-slate-500 text-xs">
                      <Loader2 className="w-7 h-7 animate-spin text-[#009951]" />
                      <span>Đang tải bản xem trước PDF...</span>
                    </div>
                  ) : (
                    <div className="w-full flex flex-col items-center space-y-3">
                      <div className="w-full flex items-center justify-between text-xs text-slate-600 bg-white px-4 py-2.5 rounded-xl border border-slate-200 shadow-2xs">
                        <span className="flex items-center gap-2 font-medium text-slate-700">
                          <FileCheck className="w-4 h-4 text-zinc-900" />
                          Tệp PDF CV ({selectedCv.fileName})
                        </span>
                        <a
                          href={pdfBlobUrl}
                          download={selectedCv.fileName}
                          className="inline-flex items-center gap-1.5 text-zinc-900 hover:underline font-bold"
                        >
                          <Download className="w-3.5 h-3.5" /> Tải về máy
                        </a>
                      </div>
                      <iframe
                        src={pdfBlobUrl}
                        className="w-full h-[850px] rounded-2xl border border-slate-300/80 bg-white shadow-xl"
                        title={selectedCv.title}
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Tab 2: Extracted AI Parser / Studio Data */}
              {activeTab === "extracted" && (
                <div className="p-6 sm:p-8 space-y-6">
                  {isSelectedExtracting ? (
                    <div className="space-y-6">
                      <div className="rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50/70 via-white to-teal-50/40 p-8 sm:p-10 text-center space-y-4">
                        <div className="w-16 h-16 rounded-2xl bg-emerald-100 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto shadow-xs">
                          <Loader2 className="w-8 h-8 animate-spin" />
                        </div>
                        <div className="max-w-md mx-auto space-y-1.5">
                          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>AI CV Parser đang hoạt động</span>
                          </div>
                          <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                            Đang trích xuất &amp; phân tích dữ liệu CV...
                          </h3>
                          <p className="text-xs text-slate-600 leading-relaxed">
                            Hệ thống đang bóc tách thông tin cá nhân, kỹ năng, kinh nghiệm làm việc, học vấn và chứng chỉ từ tệp PDF của bạn. Kết quả sẽ tự động hiển thị ngay khi hoàn tất.
                          </p>
                        </div>
                      </div>

                      <div className="space-y-4 animate-pulse">
                        <div className="h-28 rounded-2xl bg-slate-100 border border-slate-200/70" />
                        <div className="flex flex-wrap gap-2">
                          <div className="h-8 w-24 rounded-xl bg-slate-100" />
                          <div className="h-8 w-32 rounded-xl bg-slate-100" />
                          <div className="h-8 w-20 rounded-xl bg-slate-100" />
                          <div className="h-8 w-28 rounded-xl bg-slate-100" />
                        </div>
                        <div className="h-24 rounded-2xl bg-slate-100 border border-slate-200/70" />
                      </div>
                    </div>
                  ) : isSelectedExtractFailed ? (
                    <div className="rounded-3xl border border-rose-200 bg-rose-50/60 p-8 text-center space-y-3">
                      <div className="w-14 h-14 rounded-2xl bg-rose-100 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
                        <AlertTriangle className="w-7 h-7" />
                      </div>
                      <h3 className="text-base font-extrabold text-rose-950">
                        Không thể bóc tách dữ liệu từ tệp CV này
                      </h3>
                      <p className="text-xs text-rose-800 max-w-md mx-auto leading-relaxed">
                        Tệp PDF có thể là bản scan dạng ảnh hoặc bị mã hóa nội dung. Bạn hãy thử tải lên lại bản PDF có thể chọn/sao chép văn bản, hoặc tạo CV trực tiếp bằng CV Studio.
                      </p>
                    </div>
                  ) : (
                    <>
                  {/* Summary Callout */}
                  <div className="bg-zinc-50 rounded-2xl p-4 sm:p-5 border border-zinc-200 flex items-start gap-3">
                    <Sparkles className="w-5 h-5 text-zinc-900 shrink-0 mt-0.5" />
                    <div className="text-xs text-zinc-950">
                      <p className="font-bold text-sm text-zinc-900">
                        {selectedCv.source === "builder"
                          ? "Dữ liệu chuẩn hóa từ CV Studio"
                          : "Mô hình AI đã trích xuất & chuẩn hóa dữ liệu"}
                      </p>
                      <p className="mt-1 leading-relaxed text-slate-700">
                        Dữ liệu dưới đây được dùng để so khớp tự động với tin tuyển dụng, xếp hạng ứng viên và đặt câu hỏi phỏng vấn giả lập sát thực tế.
                      </p>
                    </div>
                  </div>

                  {/* Personal Info Box */}
                  <div className="bg-slate-50/80 rounded-2xl p-5 border border-slate-200/80">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <div>
                        <span className="text-slate-400 font-medium">Họ và tên:</span>
                        <p className="font-bold text-slate-900 text-sm">{selectedCv.extractedData.fullName}</p>
                      </div>
                      <div>
                        <span className="text-slate-400 font-medium">Chức danh mục tiêu:</span>
                        <p className="font-semibold text-slate-800">{selectedCv.extractedData.title}</p>
                      </div>
                      <div>
                        <span className="text-slate-400 font-medium">Email:</span>
                        <p className="font-medium text-slate-700">{selectedCv.extractedData.email}</p>
                      </div>
                      <div>
                        <span className="text-slate-400 font-medium">Số điện thoại:</span>
                        <p className="font-medium text-slate-700">{selectedCv.extractedData.phone || candidate.phone || "Chưa cập nhật"}</p>
                      </div>
                      <div>
                        <span className="text-slate-400 font-medium">Địa điểm:</span>
                        <p className="font-medium text-slate-700">{selectedCv.extractedData.location}</p>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-200/60">
                      <span className="text-slate-400 font-medium text-xs">Tóm tắt năng lực (Summary):</span>
                      <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                        {selectedCv.extractedData.summary}
                      </p>
                    </div>
                  </div>

                  {/* Extracted Skills */}
                  <div>
                    <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2 mb-3">
                      <Layers className="w-4 h-4 text-zinc-900" />
                      <span>Kỹ năng chuyên môn ({selectedCv.extractedData.skills.length})</span>
                    </h3>
                    {selectedCv.extractedData.skills.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {selectedCv.extractedData.skills.map((skill) => (
                          <span
                            key={skill}
                            className="px-3.5 py-1.5 bg-zinc-100 text-zinc-900 text-xs font-semibold rounded-xl border border-zinc-200 shadow-2xs"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 italic p-3 bg-slate-50 rounded-lg">
                        Chưa có danh sách kỹ năng.
                      </p>
                    )}
                  </div>

                  {/* Experience & Personal Projects */}
                  <div>
                    <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2 mb-3">
                      <Briefcase className="w-4 h-4 text-zinc-900" />
                      <span>Kinh nghiệm làm việc &amp; Dự án</span>
                    </h3>
                    <div className="space-y-3">
                      {selectedCv.extractedData.experience && selectedCv.extractedData.experience.length > 0 && (
                        selectedCv.extractedData.experience.map((exp, idx) => (
                          <div key={`exp-${idx}`} className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50">
                            <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                              <span>{exp.role}</span>
                              <span className="text-slate-500 font-normal">{exp.duration}</span>
                            </div>
                            <p className="text-xs font-semibold text-zinc-900 mt-0.5">{exp.company}</p>
                            <ul className="mt-2.5 space-y-1 list-disc pl-4 text-xs text-slate-600 leading-relaxed">
                              {exp.description.map((d, i) => (
                                <li key={i}>{d}</li>
                              ))}
                            </ul>
                          </div>
                        ))
                      )}

                      {selectedCv.extractedData.projects && selectedCv.extractedData.projects.length > 0 && (
                        selectedCv.extractedData.projects.map((proj, idx) => {
                          const rawLink = proj.link?.trim() || "";
                          const href = rawLink
                            ? rawLink.startsWith("http://") || rawLink.startsWith("https://")
                              ? rawLink
                              : `https://${rawLink}`
                            : "";
                          const techVal = proj.technologies || proj.tech;
                          const descLines = (proj.description || "")
                            .split(/\r?\n/)
                            .map((line) => line.replace(/^[-•*]\s*/, "").trim())
                            .filter(Boolean);
                          return (
                            <div key={`proj-${idx}`} className="p-4 rounded-xl border border-indigo-100 bg-indigo-50/35">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-900">
                                <span>{proj.name}</span>
                                <div className="flex flex-wrap items-center gap-2">
                                  {proj.duration && (
                                    <span className="text-[11px] font-medium text-slate-500">{proj.duration}</span>
                                  )}
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-100 text-indigo-800">
                                    Dự án cá nhân{proj.role ? ` • ${proj.role}` : ""}
                                  </span>
                                </div>
                              </div>
                              {descLines.length > 1 ? (
                                <ul className="mt-2.5 space-y-1 list-disc pl-4 text-xs text-slate-700 leading-relaxed">
                                  {descLines.map((line, i) => (
                                    <li key={i}>{line}</li>
                                  ))}
                                </ul>
                              ) : proj.description ? (
                                <p className="mt-2 text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                                  {proj.description}
                                </p>
                              ) : null}
                              {techVal && (
                                <p className="mt-2 text-[11px] text-slate-600">
                                  <span className="font-semibold text-slate-800">Công nghệ:</span> {techVal}
                                </p>
                              )}
                              {href && (
                                <a
                                  href={href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:underline"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>{rawLink}</span>
                                </a>
                              )}
                            </div>
                          );
                        })
                      )}

                      {(!selectedCv.extractedData.experience || selectedCv.extractedData.experience.length === 0) &&
                        (!selectedCv.extractedData.projects || selectedCv.extractedData.projects.length === 0) && (
                          <p className="text-xs text-slate-500 italic p-3 bg-slate-50 rounded-lg">
                            Chưa có thông tin kinh nghiệm hoặc dự án chi tiết.
                          </p>
                        )}
                    </div>
                  </div>

                  {/* Education & Certs */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2 mb-3">
                        <GraduationCap className="w-4 h-4 text-zinc-900" />
                        <span>Học vấn</span>
                      </h3>
                      {selectedCv.extractedData.education && selectedCv.extractedData.education.length > 0 ? (
                        <div className="space-y-2.5">
                          {selectedCv.extractedData.education.map((edu, i) => (
                            <div key={i} className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 text-xs">
                              <p className="font-bold text-slate-800">{edu.degree}</p>
                              <p className="text-slate-600 mt-0.5">{edu.institution}</p>
                              <p className="text-slate-400 mt-0.5">
                                {edu.year} {edu.gpa ? `• GPA: ${edu.gpa}` : ""}
                              </p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500 italic p-3 bg-slate-50 rounded-lg">
                          Chưa có thông tin học vấn.
                        </p>
                      )}
                    </div>

                    <div>
                      <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2 mb-3">
                        <Award className="w-4 h-4 text-zinc-900" />
                        <span>Chứng chỉ &amp; Ngoại ngữ</span>
                      </h3>
                      <div className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 text-xs space-y-2.5">
                        <div>
                          <span className="font-semibold text-slate-700">Chứng chỉ:</span>
                          {selectedCv.extractedData.certifications && selectedCv.extractedData.certifications.length > 0 ? (
                            <ul className="list-disc pl-4 text-slate-600 mt-1 space-y-0.5">
                              {selectedCv.extractedData.certifications.map((c, i) => (
                                <li key={i}>{c}</li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-slate-400 italic mt-0.5">Không có chứng chỉ nào</p>
                          )}
                        </div>
                        <div className="pt-2 border-t border-slate-200/60">
                          <span className="font-semibold text-slate-700">Ngoại ngữ:</span>
                          <p className="text-slate-600 mt-0.5">
                            {selectedCv.extractedData.languages && selectedCv.extractedData.languages.length > 0
                              ? selectedCv.extractedData.languages.join(", ")
                              : "Tiếng Việt"}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                    </>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center shadow-sm">
              <div className="w-16 h-16 rounded-2xl bg-zinc-100 text-zinc-900 flex items-center justify-center mx-auto mb-4">
                <FileText className="w-8 h-8" />
              </div>
              <h3 className="text-base font-bold text-slate-800">Chưa có CV nào được chọn</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Hãy tạo CV từ kho 15 mẫu Studio chuyên nghiệp hoặc tải lên CV định dạng PDF để bắt đầu.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CVManagementPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 py-16 text-center text-slate-400 text-xs">
          Đang tải danh sách CV...
        </div>
      }
    >
      <CVManagementContent />
    </Suspense>
  );
}
