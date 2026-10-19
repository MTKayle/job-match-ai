"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { listPublicJobsApi } from "@/lib/api/job";
import { adaptBackendJob } from "@/lib/adapters/jobAdapter";
import { getJobs, startInterviewSession } from "@/lib/api-mock";
import { Job } from "@/types";
import {
  Sparkles,
  Briefcase,
  FileText,
  Sliders,
  CheckCircle2,
  ArrowRight,
  Loader2,
  BrainCircuit,
  Target
} from "lucide-react";

function InterviewSetupContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preSelectedJobId = searchParams.get("jobId");

  const { cvs, candidate, setActiveInterviewSession } = useAppStore();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string>("");
  const [selectedCvId, setSelectedCvId] = useState<string>(candidate.primaryCvId || cvs[0]?.id || "");
  const [difficulty, setDifficulty] = useState<"standard" | "hard">("standard");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchJobs = async () => {
      try {
        const pageRes = await listPublicJobsApi({ size: 50 });
        if (pageRes && pageRes.content && pageRes.content.length > 0) {
          const adapted = pageRes.content.map((b) => adaptBackendJob(b));
          setJobs(adapted);
          if (preSelectedJobId && adapted.some((j) => j.id === preSelectedJobId)) {
            setSelectedJobId(preSelectedJobId);
          } else if (adapted.length > 0) {
            setSelectedJobId(adapted[0].id);
          }
          return;
        }
      } catch {
        // Fallback to mock
      }

      getJobs().then((data) => {
        setJobs(data);
        if (preSelectedJobId && data.some((j) => j.id === preSelectedJobId)) {
          setSelectedJobId(preSelectedJobId);
        } else if (data.length > 0) {
          setSelectedJobId(data[0].id);
        }
      });
    };

    fetchJobs();
  }, [preSelectedJobId]);

  const selectedJob = jobs.find((j) => j.id === selectedJobId);
  const selectedCv = cvs.find((c) => c.id === selectedCvId);

  const handleStart = async () => {
    if (!selectedJobId || !selectedCvId) return;
    setLoading(true);

    try {
      const session = await startInterviewSession(selectedJobId, selectedCvId);
      setActiveInterviewSession(session);
      router.push(`/interview/${session.id}`);
    } catch (err) {
      console.error(err);
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 w-full flex-1">
      <div className="mb-8 text-center max-w-xl mx-auto">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-emerald-800 rounded-full text-xs font-bold mb-3 border border-emerald-200/80">
          <Sparkles className="w-3.5 h-3.5 text-[#009951]" />
          <span>Thiết lập phòng phỏng vấn cá nhân hóa</span>
          <span className="px-1.5 py-0.5 bg-red-600 text-white text-[9px] font-black rounded-full uppercase tracking-wider animate-pulse shadow-xs">
            MOCK
          </span>
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
          Cấu hình Buổi Phỏng vấn Giả lập
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-2">
          Hệ thống AI sẽ kết hợp yêu cầu của JD và dữ liệu CV để tự động xây dựng kịch bản phỏng vấn thích ứng.
        </p>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-sm space-y-8">
        {/* Step 1: Choose Job */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-3 flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-[#009951]" />
            <span>1. Chọn vị trí công việc mục tiêu</span>
          </label>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {jobs.map((j) => {
              const isSelected = selectedJobId === j.id;
              return (
                <div
                  key={j.id}
                  onClick={() => setSelectedJobId(j.id)}
                  className={`p-4 rounded-2xl border cursor-pointer transition flex items-start gap-3 ${
                    isSelected
                      ? "border-[#009951] bg-emerald-50/60 ring-2 ring-emerald-500/20 shadow-xs"
                      : "border-slate-200 hover:border-emerald-200"
                  }`}
                >
                  <img
                    src={j.companyLogo}
                    alt={j.company}
                    className="w-10 h-10 rounded-xl object-cover shrink-0 border border-slate-100"
                  />
                  <div className="flex-1">
                    <h3 className="font-bold text-xs text-slate-900 line-clamp-1">{j.title}</h3>
                    <p className="text-[11px] text-slate-500">{j.company}</p>
                    <span className="inline-block mt-2 px-2 py-0.5 bg-white text-[10px] font-semibold text-[#009951] rounded border border-emerald-200">
                      {j.experienceLevel}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Step 2: Choose CV */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-3 flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#009951]" />
            <span>2. Chọn phiên bản CV làm cơ sở đối chiếu</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {cvs.map((cv) => {
              const isSelected = selectedCvId === cv.id;
              return (
                <div
                  key={cv.id}
                  onClick={() => setSelectedCvId(cv.id)}
                  className={`p-4 rounded-2xl border cursor-pointer transition flex items-center justify-between ${
                    isSelected
                      ? "border-[#009951] bg-emerald-50/60 ring-2 ring-emerald-500/20 shadow-xs"
                      : "border-slate-200 hover:border-emerald-200"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <FileText className="w-5 h-5 text-[#009951] shrink-0" />
                    <div>
                      <p className="font-bold text-xs text-slate-900">{cv.title}</p>
                      <p className="text-[11px] text-slate-500">{cv.extractedData.skills.length} kỹ năng đã bóc tách</p>
                    </div>
                  </div>
                  {cv.isPrimary && (
                    <span className="text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded font-bold">
                      Bản chính
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Step 3: Difficulty & Simulation Mode */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-3 flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#009951]" />
            <span>3. Chế độ phỏng vấn thích ứng</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div
              onClick={() => setDifficulty("standard")}
              className={`p-4 rounded-2xl border cursor-pointer transition ${
                difficulty === "standard"
                  ? "border-[#009951] bg-emerald-50/60 ring-2 ring-emerald-500/20"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-xs text-slate-900">Mô phỏng Tiêu chuẩn (Khuyên dùng)</span>
                <CheckCircle2 className={`w-4 h-4 ${difficulty === "standard" ? "text-[#009951]" : "text-slate-300"}`} />
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Tập trung câu hỏi Kỹ thuật thực tế, Tình huống dự án và kiểm tra sâu vào các Skill Gap được phát hiện.
              </p>
            </div>

            <div
              onClick={() => setDifficulty("hard")}
              className={`p-4 rounded-2xl border cursor-pointer transition ${
                difficulty === "hard"
                  ? "border-teal-600 bg-teal-50/60 ring-2 ring-teal-500/20"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-xs text-teal-900">Thử thách Nâng cao (Hard Mode)</span>
                <CheckCircle2 className={`w-4 h-4 ${difficulty === "hard" ? "text-teal-600" : "text-slate-300"}`} />
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Tăng cường các câu hỏi bẫy (edge-cases), kiến trúc chịu tải cao và chất vấn chuyên sâu vào các điểm yếu trong CV.
              </p>
            </div>
          </div>
        </div>

        {/* AI Script Preview Summary */}
        <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 rounded-2xl p-5 text-white">
          <div className="flex items-center gap-2 mb-2">
            <BrainCircuit className="w-5 h-5 text-emerald-400" />
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              Kịch bản chuẩn bị bởi JobMatch
            </span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Hệ thống đã phân tích hồ sơ <strong>{selectedCv?.extractedData.fullName}</strong> và vị trí <strong>{selectedJob?.title}</strong> tại <strong>{selectedJob?.company}</strong>. Bộ câu hỏi bao gồm:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3 text-[11px]">
            <div className="bg-white/10 rounded-xl p-2.5 border border-white/10">
              <span className="font-bold block text-emerald-300">2 Câu hỏi Kỹ thuật</span>
              <span className="text-slate-300">Kiểm tra React/Next.js & Performance</span>
            </div>
            <div className="bg-white/10 rounded-xl p-2.5 border border-white/10">
              <span className="font-bold block text-amber-300">1 Câu hỏi Lỗ hổng kỹ năng</span>
              <span className="text-slate-300">Thử thách về Docker/CI-CD còn thiếu</span>
            </div>
            <div className="bg-white/10 rounded-xl p-2.5 border border-white/10">
              <span className="font-bold block text-teal-300">1 Câu hỏi Tình huống (STAR)</span>
              <span className="text-slate-300">Đánh giá khả năng làm việc nhóm</span>
            </div>
          </div>
        </div>

        {/* Action Button */}
        <div className="pt-2">
          <button
            onClick={handleStart}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-3.5 bg-[#009951] hover:bg-[#008244] text-white font-bold text-sm rounded-2xl shadow-lg shadow-emerald-500/20 transition disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>AI đang khởi tạo phòng phỏng vấn...</span>
              </>
            ) : (
              <>
                <span>Vào phòng phỏng vấn ngay</span>
                <ArrowRight className="w-5 h-5" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function NewInterviewPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-xs text-slate-500">Đang tải cấu hình...</div>}>
      <InterviewSetupContent />
    </Suspense>
  );
}
