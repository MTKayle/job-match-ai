"use client";

import React, { useState } from "react";
import { Job } from "@/types";
import { useAppStore } from "@/store/useAppStore";
import { applyJobApi } from "@/lib/api/application";
import { getJobMatchApi, BackendMatchResultResponse } from "@/lib/api/match";
import { X, CheckCircle2, FileText, Sparkles, Send, Loader2, AlertCircle, TrendingUp } from "lucide-react";
import { ExplainableAiModal } from "@/components/shared/ExplainableAiModal";

interface ApplyModalProps {
  job: Job;
  matchScore: number;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function ApplyModal({ job, matchScore, isOpen, onClose, onSuccess }: ApplyModalProps) {
  const { candidate, cvs, markJobAsApplied } = useAppStore();
  const fallbackCvId = candidate.primaryCvId || cvs[0]?.id || "";
  const [selectedCvId, setSelectedCvId] = useState(fallbackCvId);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [currentScore, setCurrentScore] = useState<number>(matchScore);
  const [cvScores, setCvScores] = useState<Record<string, number>>({});
  const [calculatingScore, setCalculatingScore] = useState<boolean>(false);
  const [matchResult, setMatchResult] = useState<BackendMatchResultResponse | null>(null);
  const [isRadarModalOpen, setIsRadarModalOpen] = useState(false);

  React.useEffect(() => {
    if (!selectedCvId && fallbackCvId) {
      setSelectedCvId(fallbackCvId);
    }
  }, [fallbackCvId, selectedCvId]);

  // Preview match score when switching CV
  React.useEffect(() => {
    if (!isOpen || !job.id) return;
    const targetCvId = selectedCvId || fallbackCvId;
    if (!targetCvId) return;

    if (cvScores[targetCvId] !== undefined) {
      setCurrentScore(cvScores[targetCvId]);
      return;
    }

    setCalculatingScore(true);
    getJobMatchApi(job.id, targetCvId)
      .then((res) => {
        if (res) {
          setMatchResult(res);
          if (res.overallScore !== undefined) {
            const raw = Number(res.overallScore);
            const norm = raw <= 1 ? Math.round(raw * 100) : Math.round(raw);
            setCvScores((prev) => ({ ...prev, [targetCvId]: norm }));
            setCurrentScore(norm);
          }
        }
      })
      .catch(() => {})
      .finally(() => setCalculatingScore(false));
  }, [isOpen, job.id, selectedCvId, fallbackCvId]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage(null);

    const activeCvId = selectedCvId || fallbackCvId;
    if (!activeCvId) {
      setErrorMessage("Bạn chưa có CV nào trong hồ sơ. Vui lòng tải lên CV trước khi nộp đơn.");
      setLoading(false);
      return;
    }

    try {
      const createdApp = await applyJobApi({
        jobId: job.id,
        cvId: activeCvId,
        coverNote: notes.trim() || undefined,
      });

      const savedScore =
        createdApp?.matchScore !== undefined && createdApp?.matchScore !== null
          ? Number(createdApp.matchScore)
          : currentScore;
      markJobAsApplied(job.id, savedScore);

      // Create notification for Recruiter
      const addNotification = useAppStore.getState().addNotification;
      addNotification({
        id: `notif-app-${Date.now()}`,
        recipientRole: "recruiter",
        type: "application_received",
        title: `Ứng viên mới: ${candidate.name || "Ứng viên"}`,
        desc: `Vừa nộp hồ sơ vào vị trí "${job.title}". Điểm so khớp AI: ${currentScore}%. Bấm để xem chi tiết.`,
        time: "Vừa xong",
        timestamp: Date.now(),
        unread: true,
        link: `/recruiter/applicants?jobId=${job.id}`,
        jobId: job.id,
        jobTitle: job.title,
        candidateName: candidate.name,
        matchScore: currentScore,
      });

      // Create notification for Candidate
      addNotification({
        id: `notif-cand-${Date.now()}`,
        recipientRole: "candidate",
        type: "application_received",
        title: "Nộp hồ sơ thành công!",
        desc: `Hồ sơ của bạn đã được chuyển đến nhà tuyển dụng cho vị trí "${job.title}".`,
        time: "Vừa xong",
        timestamp: Date.now(),
        unread: true,
        link: "/applications",
        jobId: job.id,
        jobTitle: job.title,
      });

      setSubmitted(true);
      setTimeout(() => {
        onSuccess();
        onClose();
        setSubmitted(false);
      }, 1500);
    } catch (err: any) {
      if (err.status === 409) {
        setErrorMessage("Bạn đã nộp đơn ứng tuyển cho vị trí này trước đó.");
      } else if (err.status === 422) {
        setErrorMessage("Tin tuyển dụng này hiện đã đóng hoặc không nhận thêm hồ sơ.");
      } else {
        setErrorMessage(err.message || "Không thể nộp hồ sơ vào cơ sở dữ liệu. Vui lòng thử lại.");
      }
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
            <div className="w-16 h-16 bg-zinc-100 text-zinc-900 rounded-full flex items-center justify-center mx-auto animate-bounce">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-zinc-900">Ứng tuyển thành công!</h3>
            <p className="text-xs text-zinc-600 max-w-xs mx-auto">
              Hồ sơ và điểm Match Score của bạn đã được gửi trực tiếp tới nhà tuyển dụng tại {job.company}.
            </p>
          </div>
        ) : (
          <div>
            <div className="flex items-center gap-3 mb-5">
              <img
                src={job.companyLogo}
                alt={job.company}
                className="w-12 h-12 rounded-xl object-cover border border-zinc-200"
              />
              <div>
                <h3 className="text-base font-bold text-zinc-900">{job.title}</h3>
                <p className="text-xs text-slate-500">{job.company}</p>
              </div>
            </div>

            {/* AI Match Badge & Explainable AI Trigger */}
            <div className="mb-5 p-3.5 rounded-2xl bg-zinc-50 border border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                <span className="text-xs font-semibold text-zinc-800">
                  Điểm so khớp với CV đã chọn:
                </span>
                <span className="text-sm font-black text-emerald-700 bg-white px-2.5 py-0.5 rounded-lg border border-emerald-200 shadow-2xs font-mono">
                  {currentScore}%
                </span>
                {calculatingScore && <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-500" />}
              </div>

              <button
                type="button"
                onClick={() => setIsRadarModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white text-emerald-800 border border-emerald-200 hover:bg-emerald-50 transition cursor-pointer shadow-2xs self-start sm:self-auto"
              >
                <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                <span>Xem Radar 5 trục AI</span>
              </button>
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
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-bold text-zinc-700 uppercase tracking-wider">
                    Chọn CV ứng tuyển
                  </label>
                  <span className="text-[11px] text-zinc-500">
                    Chọn bản CV phù hợp nhất để tối ưu điểm số
                  </span>
                </div>
                <div className="space-y-2">
                  {cvs.map((cv) => {
                    const score = cvScores[cv.id];
                    return (
                      <label
                        key={cv.id}
                        className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition ${
                          selectedCvId === cv.id
                            ? "border-zinc-900 bg-zinc-50 ring-2 ring-zinc-900/10"
                            : "border-zinc-200 hover:border-zinc-300"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type="radio"
                            name="cv"
                            value={cv.id}
                            checked={selectedCvId === cv.id}
                            onChange={(e) => setSelectedCvId(e.target.value)}
                            className="text-zinc-900 focus:ring-zinc-900"
                          />
                          <div className="flex items-center gap-2">
                            <FileText className="w-4 h-4 text-zinc-900" />
                            <span className="text-xs font-semibold text-zinc-800">{cv.title}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {score !== undefined && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                              {score}% Match
                            </span>
                          )}
                          <span className="text-[11px] text-zinc-400">{cv.fileSize}</span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Cover Note */}
              <div>
                <label className="block text-xs font-bold text-zinc-700 uppercase tracking-wider mb-1.5">
                  Thư giới thiệu ngắn (Tùy chọn)
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Chia sẻ lý do bạn quan tâm đến vị trí này hoặc dự án nổi bật nhất của bạn..."
                  className="w-full text-xs p-3 rounded-xl border border-zinc-200 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-hidden"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 rounded-xl transition"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex items-center gap-2 px-5 py-2 text-xs font-bold text-white bg-[#009951] hover:bg-[#008043] rounded-xl shadow-md transition disabled:opacity-50"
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

        {/* Explainable AI 5-Axis Radar Modal */}
        <ExplainableAiModal
          isOpen={isRadarModalOpen}
          onClose={() => setIsRadarModalOpen(false)}
          data={{
            overallScore: currentScore,
            skillScore:
              matchResult?.skillScore !== undefined && matchResult?.skillScore !== null
                ? Math.round(Number(matchResult.skillScore) <= 1 ? Number(matchResult.skillScore) * 100 : Number(matchResult.skillScore))
                : currentScore,
            experienceScore:
              matchResult?.experienceScore !== undefined && matchResult?.experienceScore !== null
                ? Math.round(Number(matchResult.experienceScore) <= 1 ? Number(matchResult.experienceScore) * 100 : Number(matchResult.experienceScore))
                : currentScore,
            educationScore:
              matchResult?.educationScore !== undefined && matchResult?.educationScore !== null
                ? Math.round(Number(matchResult.educationScore) <= 1 ? Number(matchResult.educationScore) * 100 : Number(matchResult.educationScore))
                : currentScore,
            semanticScore: currentScore,
            jobFitScore: currentScore,
            matchedSkills: matchResult?.matchedSkills?.length ? matchResult.matchedSkills : (matchResult?.matched_skills || []),
            missingSkills: matchResult?.missingSkills?.length ? matchResult.missingSkills : (matchResult?.missing_skills || []),
            explanation:
              matchResult?.explanation ||
              (currentScore > 0
                ? `Hệ thống đã phân tích hồ sơ ứng viên và so khớp với vị trí ${job.title}. Điểm tổng hợp đạt ${currentScore}%.`
                : `Chưa có dữ liệu phân tích chi tiết cho vị trí ${job.title}.`),
            jobTitle: job.title,
          }}
          jobTitle={job.title}
          isVi={true}
        />
      </div>
    </div>
  );
}
