"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { archiveCvApi } from "@/lib/api/candidate";
import { CV } from "@/types";
import { formatDate } from "@/lib/utils";
import { CVRenderView } from "@/components/candidate/CVTemplates";
import { getStoredAccessToken, API_BASE_URL } from "@/lib/api-client";
import {
  FileText,
  UploadCloud,
  CheckCircle2,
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
  Maximize2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ShieldCheck,
  Check,
  FolderOpen,
  Archive,
} from "lucide-react";

function CVManagementContent() {
  const searchParams = useSearchParams();
  const actionParam = searchParams.get("action");
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const {
    cvs,
    candidate,
    setPrimaryCV,
    deleteCV,
    addCV,
    uploadCvFile,
    deleteCvBackend,
    activateCvBackend,
    fetchBackendCvs
  } = useAppStore();

  const [selectedCv, setSelectedCv] = useState<CV | null>(cvs[0] || null);
  const [activeTab, setActiveTab] = useState<"preview" | "extracted">("preview");
  const [zoomScale, setZoomScale] = useState<number>(100);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [showUploadPrompt, setShowUploadPrompt] = useState(actionParam === "upload");
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  useEffect(() => {
    if (actionParam === "upload") {
      setShowUploadPrompt(true);
    }
  }, [actionParam]);

  const handleArchiveCv = async (cvId: string) => {
    try {
      await archiveCvApi(cvId);
      await fetchBackendCvs();
      setActionMsg("Đã lưu trữ (Archive) CV thành công.");
      setTimeout(() => setActionMsg(null), 3000);
    } catch (err: any) {
      setActionMsg(err?.message || "Không thể lưu trữ CV này.");
      setTimeout(() => setActionMsg(null), 3500);
    }
  };

  // Initial fetch on mount
  useEffect(() => {
    fetchBackendCvs();
  }, [fetchBackendCvs]);

  // Sync selectedCv if cvs list updates
  useEffect(() => {
    if (!selectedCv && cvs.length > 0) {
      setSelectedCv(cvs[0]);
    } else if (selectedCv) {
      const updated = cvs.find((c) => c.id === selectedCv.id);
      if (updated) setSelectedCv(updated);
      else if (cvs.length > 0) setSelectedCv(cvs[0]);
    }
  }, [cvs]);

  // Auto poll if selectedCv skills haven't been parsed yet
  useEffect(() => {
    if (selectedCv && selectedCv.extractedData.skills.length === 0) {
      const pollTimer = setTimeout(() => {
        fetchBackendCvs();
      }, 3500);
      return () => clearTimeout(pollTimer);
    }
  }, [selectedCv, fetchBackendCvs]);

  // Load PDF as blob URL for secure, authentic in-browser preview
  useEffect(() => {
    if (!selectedCv) {
      setPdfBlobUrl(null);
      return;
    }

    if (selectedCv.pdfUrl?.startsWith("blob:")) {
      setPdfBlobUrl(selectedCv.pdfUrl);
      return;
    }

    let active = true;
    async function loadPdf() {
      try {
        const token = getStoredAccessToken();
        const targetUrl = selectedCv?.pdfUrl || `/api/v1/candidates/me/cvs/${selectedCv?.id}/file`;
        const fullUrl = targetUrl.startsWith("http") ? targetUrl : `${API_BASE_URL}${targetUrl}`;
        const res = await fetch(fullUrl, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const blob = await res.blob();
          if (active) {
            const objectUrl = URL.createObjectURL(blob);
            setPdfBlobUrl(objectUrl);
          }
        } else {
          if (active && selectedCv?.pdfUrl) setPdfBlobUrl(selectedCv.pdfUrl);
        }
      } catch {
        if (active && selectedCv?.pdfUrl) setPdfBlobUrl(selectedCv.pdfUrl);
      }
    }

    loadPdf();

    return () => {
      active = false;
    };
  }, [selectedCv?.id, selectedCv?.pdfUrl]);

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
        setSelectedCv(result.cv);
        setActiveTab("preview");
        setZoomScale(100);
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

  const primaryCv = cvs.find((c) => c.isPrimary) || cvs[0];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1">
      {/* Top Header */}
      <div className="mb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-zinc-100 text-zinc-900 rounded-xl shadow-2xs">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                Quản lý Hồ sơ & CV
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Xem trước trực quan, đồng bộ hồ sơ và bóc tách dữ liệu ứng tuyển bằng JobMatch AI Parser
              </p>
            </div>
          </div>
        </div>

        {/* Action CTAs */}
        <div className="flex items-center gap-3 flex-wrap">
          <Link
            href="/cv/builder"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-zinc-900 hover:bg-black text-white rounded-xl text-xs font-bold shadow-md cursor-pointer transition hover:-translate-y-0.5"
          >
            <Sparkles className="w-4 h-4 text-zinc-300" />
            <span>Kho Mẫu & Tạo CV mới</span>
          </Link>

          <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-zinc-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold shadow-2xs cursor-pointer transition">
            <UploadCloud className="w-4 h-4 text-zinc-900" />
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
        <div className="mb-5 p-3 rounded-xl bg-zinc-900 text-white text-xs font-semibold flex items-center justify-between">
          <span>{actionMsg}</span>
          <button type="button" onClick={() => setActionMsg(null)} className="text-zinc-400 hover:text-white cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* Metrics Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <div className="p-3.5 bg-white rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-zinc-100 text-zinc-900 flex items-center justify-center shrink-0">
            <FolderOpen className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Tổng CV lưu trữ</p>
            <p className="text-lg font-extrabold text-slate-900">{cvs.length} bản</p>
          </div>
        </div>

        <div className="p-3.5 bg-white rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Star className="w-5 h-5 fill-amber-500" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">CV chính ứng tuyển</p>
            <p className="text-xs font-bold text-slate-900 truncate">{primaryCv?.title || "Chưa chọn"}</p>
          </div>
        </div>

        <div className="p-3.5 bg-white rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-zinc-100 text-zinc-900 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Định dạng ATS</p>
            <p className="text-base font-extrabold text-zinc-950">
              {cvs.length > 0 ? "Chuẩn hóa ATS" : "Chưa có CV"}
            </p>
          </div>
        </div>

        <div className="p-3.5 bg-white rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-zinc-100 text-zinc-900 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Trạng thái hồ sơ</p>
            <p className="text-xs font-bold text-slate-900">
              {cvs.length > 0 ? "Sẵn sàng nộp đơn" : "Cần tải lên CV"}
            </p>
          </div>
        </div>
      </div>

      {/* Uploading Progress Notification */}
      {isUploading && (
        <div className="mb-6 p-4 rounded-2xl bg-zinc-50 border border-zinc-200 animate-in fade-in shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-900 mb-2">
            <span className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-zinc-900 animate-spin" />
              Đang phân tích cấu trúc CV bằng JobMatch AI & trích xuất dữ liệu hồ sơ...
            </span>
            <span className="text-zinc-900 font-bold">{uploadProgress}%</span>
          </div>
          <div className="w-full h-2 bg-zinc-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-zinc-900 transition-all duration-300 rounded-full"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Main Grid: Left List (4 cols) & Right Document Desk (8 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: CV List */}
        <div className="lg:col-span-4 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Danh sách CV của bạn ({cvs.length})
            </h2>
            <Link
              href="/profile"
              className="text-[11px] text-zinc-900 hover:underline font-semibold"
            >
              Cập nhật tài khoản →
            </Link>
          </div>

          <div className="space-y-2.5">
            {/* Quick Create Card */}
            <Link
              href="/cv/builder"
              className="p-3.5 rounded-2xl border-2 border-dashed border-zinc-300 bg-zinc-50/70 hover:border-zinc-900 hover:bg-zinc-100/70 cursor-pointer transition-all flex items-center justify-between group shadow-2xs hover:shadow-xs"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white border border-zinc-200 text-zinc-900 flex items-center justify-center shadow-2xs group-hover:scale-105 transition shrink-0">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 group-hover:text-black transition">
                    Tạo CV mới trực tuyến
                  </p>
                  <p className="text-[10px] text-slate-500">4 Mẫu chuẩn Doanh nghiệp & ATS</p>
                </div>
              </div>
              <span className="text-[10px] font-bold text-zinc-900 bg-white border border-zinc-300 px-2.5 py-1 rounded-lg shrink-0 flex items-center gap-1 group-hover:bg-zinc-900 group-hover:text-white transition">
                Tạo ngay <ArrowRight className="w-3 h-3" />
              </span>
            </Link>

            {/* List of CVs */}
            {cvs.map((cv) => {
              const isSelected = selectedCv?.id === cv.id;
              return (
                <div
                  key={cv.id}
                  onClick={() => {
                    setSelectedCv(cv);
                    setZoomScale(100);
                  }}
                  className={`p-4 rounded-2xl border cursor-pointer transition-all relative ${
                    isSelected
                      ? "bg-zinc-50/90 border-zinc-900 shadow-md ring-2 ring-zinc-900/10"
                      : "bg-white border-slate-200/80 hover:border-zinc-300 hover:shadow-xs"
                  }`}
                >
                  {/* Left indicator strip when selected */}
                  {isSelected && (
                    <div className="absolute left-0 top-3 bottom-3 w-1 bg-zinc-900 rounded-r-full" />
                  )}

                  <div className="flex items-start justify-between gap-2 pl-1">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`p-2.5 rounded-xl shrink-0 mt-0.5 transition ${
                          isSelected
                            ? "bg-zinc-900 text-white shadow-2xs"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className={`font-bold text-xs sm:text-sm truncate ${isSelected ? "text-zinc-950 font-extrabold" : "text-slate-900"}`}>
                          {cv.title}
                        </h3>
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">{cv.fileName}</p>
                        <p className="text-[10px] text-slate-400 mt-1">
                          {formatDate(cv.uploadedAt)} • {cv.fileSize}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {cv.isPrimary ? (
                        <span className="px-2 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-bold rounded-md flex items-center gap-1 shadow-2xs">
                          <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                          Bản chính
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-semibold rounded-md border border-slate-200">
                          Đã chuẩn hóa
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-100 text-xs pl-1">
                    <span className="text-[11px] text-slate-500 font-medium flex items-center gap-1">
                      <Layers className="w-3.5 h-3.5 text-zinc-900" />
                      {cv.extractedData.skills.length} kỹ năng bóc tách
                    </span>

                    <div className="flex items-center gap-2">
                      {!cv.isPrimary && (
                        <>
                          <button
                            onClick={async (e) => {
                              e.stopPropagation();
                              await activateCvBackend(cv.id);
                            }}
                            className="text-[11px] text-zinc-900 hover:underline font-semibold cursor-pointer"
                          >
                            Đặt làm bản chính
                          </button>
                          <button
                            onClick={async (e) => {
                              e.stopPropagation();
                              await handleArchiveCv(cv.id);
                            }}
                            className="text-slate-400 hover:text-amber-600 p-1 cursor-pointer transition"
                            title="Lưu trữ (Archive) CV"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      {cvs.length > 1 && (
                        <button
                          onClick={async (e) => {
                            e.stopPropagation();
                            await deleteCvBackend(cv.id);
                            if (selectedCv?.id === cv.id) {
                              const remaining = cvs.filter((c) => c.id !== cv.id);
                              if (remaining[0]) setSelectedCv(remaining[0]);
                            }
                          }}
                          className="text-slate-400 hover:text-red-600 p-1 cursor-pointer transition"
                          title="Xóa CV"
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
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                      {selectedCv.title}
                    </h2>
                    {selectedCv.isPrimary && (
                      <span className="px-2.5 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-bold rounded-md flex items-center gap-1 shadow-2xs">
                        <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                        Bản chính
                      </span>
                    )}
                    <span className="px-2.5 py-0.5 bg-zinc-100 text-zinc-900 text-[10px] font-semibold rounded-md border border-zinc-200">
                      Chuẩn hóa ATS
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Tệp: <span className="font-semibold text-slate-700">{selectedCv.fileName}</span> ({selectedCv.fileSize}) • Cập nhật: {formatDate(selectedCv.uploadedAt)}
                  </p>
                </div>

                {/* Primary Action Buttons */}
                {(() => {
                  const effectivePdfUrl = pdfBlobUrl || selectedCv.pdfUrl;
                  return (
                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      {effectivePdfUrl ? (
                        <a
                          href={effectivePdfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-zinc-50 text-slate-700 text-xs font-semibold rounded-xl border border-slate-200 shadow-2xs transition"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                          <span>Mở PDF</span>
                        </a>
                      ) : null}

                      <Link
                        href={`/cv/builder?id=${selectedCv.id}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-bold rounded-xl border border-zinc-300 transition cursor-pointer shadow-2xs"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Mở trong Studio CV</span>
                      </Link>

                      {!selectedCv.isPrimary && (
                        <button
                          onClick={async () => {
                            await activateCvBackend(selectedCv.id);
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 bg-zinc-900 hover:bg-black text-white text-xs font-bold rounded-xl shadow-sm cursor-pointer transition"
                        >
                          <Star className="w-3.5 h-3.5" />
                          <span>Đặt làm bản chính</span>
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
                    onClick={() => setActiveTab("preview")}
                    className={`pb-3 px-3 text-xs sm:text-sm font-bold flex items-center gap-2 border-b-2 transition cursor-pointer ${
                      activeTab === "preview"
                        ? "border-zinc-900 text-zinc-950"
                        : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Eye className="w-4 h-4" />
                    <span>Xem trước CV (Bản trực quan)</span>
                  </button>

                  <button
                    onClick={() => setActiveTab("extracted")}
                    className={`pb-3 px-3 text-xs sm:text-sm font-bold flex items-center gap-2 border-b-2 transition cursor-pointer ${
                      activeTab === "extracted"
                        ? "border-zinc-900 text-zinc-950"
                        : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Sparkles className="w-4 h-4 text-zinc-900" />
                    <span>Dữ liệu AI bóc tách ({selectedCv.extractedData.skills.length} kỹ năng)</span>
                  </button>
                </div>

                {/* Desk zoom toolbar for preview mode */}
                {activeTab === "preview" && !(pdfBlobUrl || selectedCv.pdfUrl) && (
                  <div className="flex items-center gap-1 pb-2">
                    <button
                      onClick={() => setZoomScale((prev) => Math.max(75, prev - 10))}
                      className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition"
                      title="Thu nhỏ"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-xs font-bold text-slate-600 px-2 min-w-[48px] text-center">
                      {zoomScale}%
                    </span>
                    <button
                      onClick={() => setZoomScale((prev) => Math.min(125, prev + 10))}
                      className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition"
                      title="Phóng to"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setZoomScale(100)}
                      className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition ml-1"
                      title="Đặt lại 100%"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Tab 1: Visual CV Preview Stage */}
              {activeTab === "preview" && (
                <div className="p-4 sm:p-8 bg-[#eef2f6] min-h-[650px] flex flex-col items-center justify-start overflow-x-auto">
                  {(pdfBlobUrl || selectedCv.pdfUrl) ? (
                    <div className="w-full flex flex-col items-center space-y-3">
                      <div className="w-full flex items-center justify-between text-xs text-slate-600 bg-white px-4 py-2.5 rounded-xl border border-slate-200 shadow-2xs">
                        <span className="flex items-center gap-2 font-medium text-slate-700">
                          <FileCheck className="w-4 h-4 text-zinc-900" />
                          Hiển thị tệp PDF CV gốc ({selectedCv.fileName})
                        </span>
                        <a
                          href={pdfBlobUrl || selectedCv.pdfUrl}
                          download={selectedCv.fileName}
                          className="inline-flex items-center gap-1.5 text-zinc-900 hover:underline font-bold"
                        >
                          <Download className="w-3.5 h-3.5" /> Tải về máy
                        </a>
                      </div>
                      <iframe
                        src={pdfBlobUrl || selectedCv.pdfUrl}
                        className="w-full h-[850px] rounded-2xl border border-slate-300/80 bg-white shadow-xl"
                        title={selectedCv.title}
                      />
                    </div>
                  ) : (
                    <div className="w-full flex flex-col items-center space-y-3">
                      <div className="w-full max-w-[820px] flex items-center justify-between text-xs text-slate-600 bg-white px-4 py-2.5 rounded-xl border border-slate-200 shadow-2xs">
                        <span className="flex items-center gap-2 font-medium text-slate-700">
                          <Sparkles className="w-4 h-4 text-zinc-900" />
                          Bản hiển thị CV chuẩn doanh nghiệp từ Studio
                        </span>
                        <Link
                          href={`/cv/builder?id=${selectedCv.id}`}
                          className="inline-flex items-center gap-1.5 text-zinc-900 hover:underline font-bold"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Chỉnh sửa bố cục
                        </Link>
                      </div>

                      {/* Authentic A4 Document Canvas with dynamic zoom */}
                      <div
                        className="w-full max-w-[820px] bg-white rounded-2xl shadow-2xl border border-slate-300/80 p-8 sm:p-12 transition-transform duration-200 origin-top"
                        style={{ transform: `scale(${zoomScale / 100})` }}
                      >
                        <CVRenderView
                          data={selectedCv.extractedData}
                          templateId={(selectedCv.templateId as any) || "simple-dung"}
                          accentColor="#18181b"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Tab 2: Extracted AI Parser Data */}
              {activeTab === "extracted" && (
                <div className="p-6 sm:p-8 space-y-6">
                  {/* Summary Callout */}
                  <div className="bg-zinc-50 rounded-2xl p-4 sm:p-5 border border-zinc-200 flex items-start gap-3">
                    <Sparkles className="w-5 h-5 text-zinc-900 shrink-0 mt-0.5" />
                    <div className="text-xs text-zinc-950">
                      <p className="font-bold text-sm text-zinc-900">Mô hình AI đã trích xuất & chuẩn hóa dữ liệu</p>
                      <p className="mt-1 leading-relaxed text-slate-700">
                        Dữ liệu dưới đây được sử dụng để so khớp tự động với tin tuyển dụng, tính điểm ATS và giả lập câu hỏi phỏng vấn sát với thực tế của bạn.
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
                      <span>Kỹ năng trích xuất được ({selectedCv.extractedData.skills.length})</span>
                    </h3>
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
                  </div>

                  {/* Experience & Personal Projects */}
                  <div>
                    <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2 mb-3">
                      <Briefcase className="w-4 h-4 text-zinc-900" />
                      <span>Kinh nghiệm làm việc & Dự án</span>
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
                              {proj.technologies && (
                                <p className="mt-2 text-[11px] text-slate-600">
                                  <span className="font-semibold text-slate-800">Công nghệ:</span> {proj.technologies}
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
                        selectedCv.extractedData.education.map((edu, i) => (
                          <div key={i} className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 text-xs">
                            <p className="font-bold text-slate-800">{edu.degree}</p>
                            <p className="text-slate-600 mt-0.5">{edu.institution}</p>
                            <p className="text-slate-400 mt-0.5">{edu.year} {edu.gpa ? `• GPA: ${edu.gpa}` : ""}</p>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-slate-500 italic p-3 bg-slate-50 rounded-lg">
                          Chưa có thông tin học vấn.
                        </p>
                      )}
                    </div>

                    <div>
                      <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2 mb-3">
                        <Award className="w-4 h-4 text-zinc-900" />
                        <span>Chứng chỉ & Ngoại ngữ</span>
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
                Hãy chọn một CV từ danh sách bên trái hoặc tải lên CV định dạng PDF để bắt đầu.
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
