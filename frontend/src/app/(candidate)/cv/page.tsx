"use client";
import React, { useState } from "react";
import Link from "next/link";
import { useAppStore } from "@/store/useAppStore";
import { CV } from "@/types";
import { formatDate } from "@/lib/utils";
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
  Edit3
} from "lucide-react";

export default function CVManagementPage() {
  const {
    cvs,
    candidate,
    setPrimaryCV,
    deleteCV,
    addCV,
    uploadCvFile,
    deleteCvBackend,
    activateCvBackend
  } = useAppStore();
  const [selectedCv, setSelectedCv] = useState<CV>(cvs[0]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadProgress(35);

    // Attempt real backend upload
    const result = await uploadCvFile(file);
    if (result.success && result.cv) {
      setUploadProgress(100);
      setSelectedCv(result.cv);
      setTimeout(() => {
        setIsUploading(false);
        setUploadProgress(0);
      }, 500);
      return;
    }

    // Graceful fallback to demo mode
    const interval = setInterval(() => {
      setUploadProgress((prev) => {
        if (prev >= 90) {
          clearInterval(interval);
          setTimeout(() => {
            const newCv: CV = {
              id: `cv-${Date.now()}`,
              candidateId: candidate.id,
              title: file.name.replace(".pdf", "") || "CV Mới Tải Lên",
              fileName: file.name,
              fileSize: `${(file.size / (1024 * 1024)).toFixed(1)} MB` || "1.2 MB",
              uploadedAt: new Date().toISOString(),
              isPrimary: false,
              extractedData: {
                fullName: candidate.name,
                email: candidate.email,
                phone: "+84 987 654 321",
                title: "Software Engineer",
                location: "TP. Hồ Chí Minh",
                summary: "CV mới đã được phân tích tự động. Trích xuất thành công kinh nghiệm và bộ kỹ năng.",
                skills: ["React", "TypeScript", "Node.js", "Tailwind CSS", "Next.js", "Git"],
                experience: [
                  {
                    role: "Software Developer",
                    company: "Tech Project",
                    duration: "2024 - 2026",
                    description: ["Phát triển giao diện và tích hợp API thông minh."],
                  },
                ],
                education: [
                  {
                    degree: "Kỹ sư Kỹ thuật Phần mềm",
                    institution: "Đại học Tôn Đức Thắng (TDTU)",
                    year: "2022 - 2026",
                  },
                ],
                certifications: ["Frontend Specialist Certificate"],
                languages: ["Tiếng Việt", "Tiếng Anh"],
              },
            };

            addCV(newCv);
            setSelectedCv(newCv);
            setIsUploading(false);
            setUploadProgress(0);
          }, 600);
          return 100;
        }
        return prev + 25;
      });
    }, 250);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1">
      {/* Page Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <FileText className="w-6 h-6 text-[#009951]" />
            <span>Quản lý Hồ sơ & CV</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Tải lên và bóc tách CV tự động bằng AI, quản lý nhiều phiên bản hồ sơ cho các vị trí ứng tuyển khác nhau
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Create CV with Builder Link */}
          <Link
            href="/cv/builder"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-emerald-600 to-[#009951] hover:from-emerald-700 hover:to-[#008244] text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-500/25 cursor-pointer transition hover:-translate-y-0.5"
          >
            <Sparkles className="w-4 h-4 text-emerald-100" />
            <span>Kho Mẫu & Tạo CV mới</span>
          </Link>

          {/* Upload Button */}
          <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold shadow-2xs cursor-pointer transition">
            <UploadCloud className="w-4 h-4 text-slate-500" />
            <span>Tải lên CV (PDF)</span>
            <input
              type="file"
              accept=".pdf"
              onChange={handleFileUpload}
              className="hidden"
              disabled={isUploading}
            />
          </label>
        </div>
      </div>

      {/* Uploading progress modal/box */}
      {isUploading && (
        <div className="mb-6 p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 animate-in fade-in">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-950 mb-2">
            <span className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#009951] animate-spin" />
              Đang phân tích cấu trúc CV bằng Gemini AI & trích xuất dữ liệu hồ sơ...
            </span>
            <span className="text-[#009951]">{uploadProgress}%</span>
          </div>
          <div className="w-full h-2 bg-emerald-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#009951] transition-all duration-300 rounded-full"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: List of CVs (4 cols) */}
        <div className="lg:col-span-4 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
            Danh sách CV của bạn ({cvs.length})
          </h2>

          <div className="space-y-2.5">
            {/* Quick Create Card */}
            <Link
              href="/cv/builder"
              className="p-3.5 rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50/40 hover:bg-emerald-50 hover:border-[#009951] cursor-pointer transition-all flex items-center justify-between group shadow-2xs hover:shadow-xs"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-white border border-emerald-200 text-[#009951] flex items-center justify-center shadow-2xs group-hover:scale-105 transition shrink-0">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 group-hover:text-[#009951] transition">
                    Kho Mẫu & Tạo CV Trực Tuyến
                  </p>
                  <p className="text-[10px] text-slate-500">4 Mẫu chuẩn Doanh nghiệp & ATS</p>
                </div>
              </div>
              <span className="text-[10px] font-black text-white bg-red-600 px-2 py-0.5 rounded-full shrink-0 uppercase tracking-wider animate-pulse shadow-xs">
                MOCK
              </span>
            </Link>

            {cvs.map((cv) => {
              const isSelected = selectedCv?.id === cv.id;
              const isMockCv = cv.id.startsWith("cv-");
              return (
                <div
                  key={cv.id}
                  onClick={() => setSelectedCv(cv)}
                  className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                    isSelected
                      ? "bg-emerald-50/60 border-[#009951] shadow-md ring-2 ring-emerald-500/10"
                      : "bg-white border-slate-200/80 hover:border-emerald-200 hover:shadow-xs"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-3">
                      <div className="p-2.5 bg-emerald-100/70 text-emerald-700 rounded-xl shrink-0 mt-0.5">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-bold text-xs sm:text-sm text-slate-900 line-clamp-1">
                          {cv.title}
                        </h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">{cv.fileName}</p>
                        <p className="text-[10px] text-slate-400 mt-1">
                          Cập nhật: {formatDate(cv.uploadedAt)} • {cv.fileSize}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {isMockCv && (
                        <span className="px-1.5 py-0.5 bg-red-600 text-white text-[9px] font-black rounded-full uppercase tracking-wider animate-pulse shadow-xs">
                          MOCK
                        </span>
                      )}
                      {cv.isPrimary && (
                        <span className="px-2 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-bold rounded-md flex items-center gap-1 shrink-0">
                          <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                          Bản chính
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-100 text-xs">
                    <span className="text-[11px] text-slate-500 font-medium">
                      {cv.extractedData.skills.length} kỹ năng bóc tách
                    </span>

                    <div className="flex items-center gap-2">
                      {!cv.isPrimary && (
                        <button
                          onClick={async (e) => {
                            e.stopPropagation();
                            await activateCvBackend(cv.id);
                          }}
                          className="text-[11px] text-[#009951] hover:underline font-semibold cursor-pointer"
                        >
                          Đặt làm bản chính
                        </button>
                      )}
                      {cvs.length > 1 && (
                        <button
                          onClick={async (e) => {
                            e.stopPropagation();
                            await deleteCvBackend(cv.id);
                            if (selectedCv.id === cv.id) {
                              const remaining = cvs.filter((c) => c.id !== cv.id);
                              if (remaining[0]) setSelectedCv(remaining[0]);
                            }
                          }}
                          className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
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

        {/* Right Column: Extracted CV Preview (8 cols) */}
        <div className="lg:col-span-8">
          {selectedCv && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-bold text-slate-900">{selectedCv.title}</h2>
                    {selectedCv.isPrimary && (
                      <span className="px-2 py-0.5 bg-amber-100 text-amber-800 text-[11px] font-bold rounded-md">
                        Mặc định
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Trích xuất tự động qua mô hình ngôn ngữ lớn (Gemini LLM Parser)
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <Link
                    href={`/cv/builder?id=${selectedCv.id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 hover:bg-emerald-100 text-[#009951] text-xs font-bold rounded-lg border border-emerald-300 transition cursor-pointer shadow-2xs"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Mở trong Studio CV</span>
                  </Link>

                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg border border-slate-200">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    Đã chuẩn hóa
                  </span>
                </div>
              </div>

              {/* Personal Info Box */}
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-100">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-slate-400 font-medium">Họ và tên:</span>
                    <p className="font-bold text-slate-800 text-sm">{selectedCv.extractedData.fullName}</p>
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
                    <span className="text-slate-400 font-medium">Địa điểm:</span>
                    <p className="font-medium text-slate-700">{selectedCv.extractedData.location}</p>
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-slate-200/60">
                  <span className="text-slate-400 font-medium text-xs">Tóm tắt năng lực (Summary):</span>
                  <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                    {selectedCv.extractedData.summary}
                  </p>
                </div>
              </div>

              {/* Extracted Skills */}
              <div>
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2 mb-3">
                  <Layers className="w-4 h-4 text-[#009951]" />
                  <span>Kỹ năng trích xuất được ({selectedCv.extractedData.skills.length})</span>
                </h3>
                <div className="flex flex-wrap gap-2">
                  {selectedCv.extractedData.skills.map((skill) => (
                    <span
                      key={skill}
                      className="px-3 py-1 bg-emerald-50 text-emerald-800 text-xs font-semibold rounded-lg border border-emerald-200/70 shadow-2xs"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>

              {/* Experience */}
              <div>
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2 mb-3">
                  <Briefcase className="w-4 h-4 text-[#009951]" />
                  <span>Kinh nghiệm làm việc & Dự án</span>
                </h3>
                <div className="space-y-3">
                  {selectedCv.extractedData.experience.map((exp, idx) => (
                    <div key={idx} className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/40">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                        <span>{exp.role}</span>
                        <span className="text-slate-500 font-normal">{exp.duration}</span>
                      </div>
                      <p className="text-xs font-semibold text-[#009951] mt-0.5">{exp.company}</p>
                      <ul className="mt-2 space-y-1 list-disc pl-4 text-xs text-slate-600">
                        {exp.description.map((d, i) => (
                          <li key={i}>{d}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>

              {/* Education & Certs */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2 mb-3">
                    <GraduationCap className="w-4 h-4 text-[#009951]" />
                    <span>Học vấn</span>
                  </h3>
                  {selectedCv.extractedData.education.map((edu, i) => (
                    <div key={i} className="p-3 rounded-xl border border-slate-100 bg-slate-50/40 text-xs">
                      <p className="font-bold text-slate-800">{edu.degree}</p>
                      <p className="text-slate-600 mt-0.5">{edu.institution}</p>
                      <p className="text-slate-400 mt-0.5">{edu.year} {edu.gpa ? `• GPA: ${edu.gpa}` : ""}</p>
                    </div>
                  ))}
                </div>

                <div>
                  <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2 mb-3">
                    <Award className="w-4 h-4 text-[#009951]" />
                    <span>Chứng chỉ & Ngoại ngữ</span>
                  </h3>
                  <div className="p-3 rounded-xl border border-slate-100 bg-slate-50/40 text-xs space-y-2">
                    <div>
                      <span className="font-semibold text-slate-700">Chứng chỉ:</span>
                      <ul className="list-disc pl-4 text-slate-600 mt-1 space-y-0.5">
                        {selectedCv.extractedData.certifications.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="pt-2 border-t border-slate-200/60">
                      <span className="font-semibold text-slate-700">Ngoại ngữ:</span>
                      <p className="text-slate-600 mt-0.5">{selectedCv.extractedData.languages.join(", ")}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

    </div>
  );
}
