"use client";

import React, { useState } from "react";
import { Job } from "@/types";
import { useAppStore } from "@/store/useAppStore";
import { applyJobApi } from "@/lib/api/application";
import { submitApplication } from "@/lib/api-mock";
import { X, CheckCircle2, FileText, Sparkles, Send, Loader2, AlertCircle } from "lucide-react";

interface ApplyModalProps {
  job: Job;
  matchScore: number;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function ApplyModal({ job, matchScore, isOpen, onClose, onSuccess }: ApplyModalProps) {
  const { candidate, cvs, backendConnected } = useAppStore();
  const [selectedCvId, setSelectedCvId] = useState(candidate.primaryCvId || cvs[0]?.id || "");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage(null);

    const isJobUuid = UUID_REGEX.test(job.id);
    const isCvUuid = UUID_REGEX.test(selectedCvId);

    // If both IDs are UUIDs, try real backend apply
    if (isJobUuid && isCvUuid) {
      try {
        await applyJobApi({
          jobId: job.id,
          cvId: selectedCvId,
        });

        setSubmitted(true);
        setTimeout(() => {
          onSuccess();
          onClose();
          setSubmitted(false);
        }, 1500);
        return;
      } catch (err: any) {
        if (err.status === 409) {
          setErrorMessage("Bạn đã nộp đơn ứng tuyển cho vị trí này trước đó.");
          setLoading(false);
          return;
        }
        if (err.status === 422) {
          setErrorMessage("Tin tuyển dụng này hiện đã đóng hoặc không nhận thêm hồ sơ.");
          setLoading(false);
          return;
        }
        // Fallback to local demo if backend is offline or network error
        console.warn("Backend apply error, attempting demo fallback:", err);
      }
    }

    // Demo/Mock Fallback
    const selectedCv = cvs.find((c) => c.id === selectedCvId);
    try {
      await submitApplication({
        jobId: job.id,
        candidateId: candidate.id,
        candidateName: candidate.name,
        candidateAvatar: candidate.avatar,
        candidateEmail: candidate.email,
        cvId: selectedCvId,
        cvTitle: selectedCv?.title || "CV Ứng tuyển",
        notes,
      });

      setSubmitted(true);
      setTimeout(() => {
        onSuccess();
        onClose();
        setSubmitted(false);
      }, 1500);
    } catch (err: any) {
      setErrorMessage(err.message || "Không thể nộp hồ sơ. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 relative max-h-[90vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
        >
          <X className="w-5 h-5" />
        </button>

        {submitted ? (
          <div className="py-8 text-center space-y-3">
            <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto animate-bounce">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-slate-900">Ứng tuyển thành công!</h3>
            <p className="text-xs text-slate-600 max-w-xs mx-auto">
              Hồ sơ và điểm Match Score của bạn đã được gửi trực tiếp tới nhà tuyển dụng tại {job.company}.
            </p>
          </div>
        ) : (
          <div>
            <div className="flex items-center gap-3 mb-5">
              <img
                src={job.companyLogo}
                alt={job.company}
                className="w-12 h-12 rounded-xl object-cover border border-slate-200"
              />
              <div>
                <h3 className="text-base font-bold text-slate-900">{job.title}</h3>
                <p className="text-xs text-slate-500">{job.company}</p>
              </div>
            </div>

            {/* AI Match Badge */}
            <div className="mb-5 p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                <span className="text-xs font-semibold text-emerald-900">
                  Điểm so khớp với hồ sơ của bạn:
                </span>
              </div>
              <span className="text-sm font-black text-emerald-700 bg-white px-2.5 py-0.5 rounded-lg border border-emerald-200 shadow-2xs">
                {matchScore}%
              </span>
            </div>

            {errorMessage && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 flex items-center gap-2 text-xs text-red-700 animate-in fade-in">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Select CV */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Chọn CV ứng tuyển
                </label>
                <div className="space-y-2">
                  {cvs.map((cv) => (
                    <label
                      key={cv.id}
                      className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition ${
                        selectedCvId === cv.id
                          ? "border-[#009951] bg-emerald-50/50 ring-2 ring-emerald-500/20"
                          : "border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="radio"
                          name="cv"
                          value={cv.id}
                          checked={selectedCvId === cv.id}
                          onChange={(e) => setSelectedCvId(e.target.value)}
                          className="text-emerald-600 focus:ring-emerald-500"
                        />
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-emerald-600" />
                          <span className="text-xs font-semibold text-slate-800">{cv.title}</span>
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-400">{cv.fileSize}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Cover Note */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Thư giới thiệu ngắn (Tùy chọn)
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Chia sẻ lý do bạn quan tâm đến vị trí này hoặc dự án nổi bật nhất của bạn..."
                  className="w-full text-xs p-3 rounded-xl border border-slate-200 focus:border-[#009951] focus:ring-1 focus:ring-[#009951] outline-hidden"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-md shadow-emerald-600/20 transition disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang nộp hồ sơ...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Xác nhận Nộp đơn</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
