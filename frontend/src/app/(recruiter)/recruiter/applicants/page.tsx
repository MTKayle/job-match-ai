"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { listMyCompanyJobsApi } from "@/lib/api/job";
import { listJobApplicationsApi, updateApplicationStatusApi } from "@/lib/api/application";
import { getJobCandidatesRankingApi } from "@/lib/api/match";
import { adaptBackendJob } from "@/lib/adapters/jobAdapter";
import { adaptBackendApplication, mapFrontendApplicationStatusToBackend } from "@/lib/adapters/applicationAdapter";
import { getApplications, getJobs, updateApplicationStatus, getMatchAnalysis } from "@/lib/api-mock";
import { Application, Job, ApplicationStatus, MatchBreakdown } from "@/types";
import { formatDate } from "@/lib/utils";
import {
  Layers,
  Sparkles,
  Search,
  Filter,
  CheckCircle2,
  Calendar,
  X,
  Eye,
  FileText,
  AlertCircle,
  Clock,
  Briefcase
} from "lucide-react";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function ApplicantsRankingContent() {
  const searchParams = useSearchParams();
  const filterJobId = searchParams.get("jobId");

  const [applications, setApplications] = useState<Application[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [isMockData, setIsMockData] = useState(false);

  const [selectedJobFilter, setSelectedJobFilter] = useState<string>(filterJobId || "all");
  const [minScoreFilter, setMinScoreFilter] = useState<number>(0);

  // Inspector Modal
  const [inspectApp, setInspectApp] = useState<Application | null>(null);
  const [inspectMatch, setInspectMatch] = useState<MatchBreakdown | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const myJobs = await listMyCompanyJobsApi();
        if (myJobs && myJobs.length > 0) {
          const adaptedJobs = myJobs.map((b) => adaptBackendJob(b));
          setJobs(adaptedJobs);

          // Fetch applications for all my company's jobs
          const allAppsPromises = myJobs.map(async (j) => {
            try {
              const [appsPage, rankingPage] = await Promise.all([
                listJobApplicationsApi(j.id, { size: 50 }),
                getJobCandidatesRankingApi(j.id, { size: 50 }).catch(() => null),
              ]);

              const scoresMap = new Map<string, number>();
              if (rankingPage && rankingPage.content) {
                rankingPage.content.forEach((r) => {
                  const score = Number(r.overallScore);
                  scoresMap.set(r.candidateId, score <= 1 ? Math.round(score * 100) : Math.round(score));
                });
              }

              return appsPage.content.map((bApp) =>
                adaptBackendApplication(bApp, {
                  companyName: j.companyName,
                  matchScore: scoresMap.get(bApp.candidateId) ?? 85,
                })
              );
            } catch {
              return [];
            }
          });

          const appsNested = await Promise.all(allAppsPromises);
          const flatApps = appsNested.flat();

          if (flatApps.length > 0) {
            setApplications(flatApps);
            setIsMockData(false);
            setLoading(false);
            return;
          }
        }
      } catch {
        // Backend unavailable -> fallback to mock
      }

      setIsMockData(true);
      Promise.all([getApplications("recruiter"), getJobs()]).then(([apps, jList]) => {
        setApplications(apps);
        setJobs(jList);
        setLoading(false);
      });
    };

    fetchData();
  }, []);

  const handleStatusChange = async (appId: string, newStatus: ApplicationStatus) => {
    if (UUID_REGEX.test(appId)) {
      try {
        await updateApplicationStatusApi(appId, {
          status: mapFrontendApplicationStatusToBackend(newStatus),
        });
        setApplications((prev) =>
          prev.map((a) => (a.id === appId ? { ...a, status: newStatus } : a))
        );
        return;
      } catch (err: any) {
        console.warn("Backend status update error, fallback to mock:", err);
      }
    }

    const updated = await updateApplicationStatus(appId, newStatus);
    if (updated) {
      setApplications((prev) =>
        prev.map((a) => (a.id === appId ? { ...a, status: newStatus } : a))
      );
    }
  };

  const handleInspect = async (app: Application) => {
    setInspectApp(app);
    setInspectLoading(true);
    const match = await getMatchAnalysis(app.jobId, app.cvId);
    setInspectMatch(match);
    setInspectLoading(false);
  };

  // Filter & sort
  let filtered = applications;
  if (selectedJobFilter !== "all") {
    filtered = filtered.filter((a) => a.jobId === selectedJobFilter);
  }
  if (minScoreFilter > 0) {
    filtered = filtered.filter((a) => a.matchScore >= minScoreFilter);
  }
  // Sort descending by Match Score
  filtered.sort((a, b) => b.matchScore - a.matchScore);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <Layers className="w-6 h-6 text-emerald-600" />
          <span>Sàng lọc & Xếp hạng Ứng viên Thông minh</span>
          {isMockData && (
            <span className="px-2 py-0.5 bg-red-50 text-red-600 border border-red-200 rounded-full text-[10px] font-bold uppercase tracking-wider">
              MOCK
            </span>
          )}
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Hệ thống tự động so khớp CV với yêu cầu Job Description bằng Semantic Matching và xếp hạng từ cao xuống thấp
        </p>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="text-[11px] font-bold uppercase text-slate-500 block mb-1">
              Lọc theo vị trí tuyển dụng:
            </label>
            <select
              value={selectedJobFilter}
              onChange={(e) => setSelectedJobFilter(e.target.value)}
              className="text-xs p-2 bg-slate-50 rounded-lg border border-slate-200 focus:border-emerald-500 outline-none font-medium"
            >
              <option value="all">Tất cả vị trí ({applications.length} hồ sơ)</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase text-slate-500 block mb-1">
              Ngưỡng điểm tương thích AI:
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMinScoreFilter(0)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  minScoreFilter === 0
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                Tất cả
              </button>
              <button
                type="button"
                onClick={() => setMinScoreFilter(80)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  minScoreFilter === 80
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-emerald-50"
                }`}
              >
                &ge; 80% Phù hợp
              </button>
              <button
                type="button"
                onClick={() => setMinScoreFilter(90)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                  minScoreFilter === 90
                    ? "bg-emerald-700 text-white border-emerald-700"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-emerald-50"
                }`}
              >
                &ge; 90% Xuất sắc
              </button>
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-500 font-medium">
          Hiển thị <strong>{filtered.length}</strong> ứng viên đã xếp hạng
        </div>
      </div>

      {/* Ranked Applicants Container: Table on Desktop/Tablet, Cards on Mobile */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        {/* Desktop & Tablet Table View */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3.5 px-6">Thứ hạng & Ứng viên</th>
                <th className="py-3.5 px-4">Vị trí ứng tuyển</th>
                <th className="py-3.5 px-4">Điểm AI Match</th>
                <th className="py-3.5 px-4">Ngày nộp & CV</th>
                <th className="py-3.5 px-4">Trạng thái hồ sơ</th>
                <th className="py-3.5 px-6 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((app, index) => (
                <tr key={app.id} className="hover:bg-slate-50/80 transition">
                  {/* Rank & Candidate */}
                  <td className="py-4 px-6">
                    <div className="flex items-center gap-3">
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center font-black text-xs ${
                          index === 0
                            ? "bg-amber-400 text-amber-950 shadow-xs"
                            : index === 1
                            ? "bg-slate-300 text-slate-800"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        #{index + 1}
                      </span>
                      <img
                        src={app.candidateAvatar}
                        alt={app.candidateName}
                        className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                      <div>
                        <p className="font-bold text-slate-900 text-sm">{app.candidateName}</p>
                        <p className="text-slate-400 text-[11px]">{app.candidateEmail}</p>
                      </div>
                    </div>
                  </td>

                  {/* Target Job */}
                  <td className="py-4 px-4 font-medium text-slate-800">{app.jobTitle}</td>

                  {/* AI Match Score Badge */}
                  <td className="py-4 px-4">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-black text-xs ${
                        app.matchScore >= 85
                          ? "bg-emerald-100 text-emerald-900 border border-emerald-200"
                          : "bg-emerald-50 text-emerald-800 border border-emerald-100"
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      {app.matchScore}%
                    </span>
                  </td>

                  {/* Applied date & CV */}
                  <td className="py-4 px-4">
                    <p className="text-slate-700 font-medium">{formatDate(app.appliedAt)}</p>
                    <p className="text-slate-400 text-[11px] flex items-center gap-1 mt-0.5">
                      <FileText className="w-3 h-3 text-emerald-600" />
                      {app.cvTitle}
                    </p>
                  </td>

                  {/* Status Dropdown */}
                  <td className="py-4 px-4">
                    <select
                      value={app.status}
                      onChange={(e) => handleStatusChange(app.id, e.target.value as ApplicationStatus)}
                      className={`text-xs font-semibold py-1.5 px-2.5 rounded-xl border outline-hidden cursor-pointer ${
                        app.status === "Interview"
                          ? "bg-teal-50 text-teal-800 border-teal-200"
                          : app.status === "Offered"
                          ? "bg-emerald-100 text-emerald-900 border-emerald-300 font-bold"
                          : app.status === "Screening"
                          ? "bg-amber-50 text-amber-800 border-amber-200"
                          : app.status === "Rejected"
                          ? "bg-slate-100 text-slate-600 border-slate-200"
                          : "bg-emerald-50 text-emerald-800 border-emerald-200"
                      }`}
                    >
                      <option value="Applied">Đã nộp</option>
                      <option value="Screening">Đang sàng lọc</option>
                      <option value="Interview">Mời phỏng vấn</option>
                      <option value="Offered">Nhận Offer</option>
                      <option value="Rejected">Chưa phù hợp</option>
                    </select>
                  </td>

                  {/* Actions */}
                  <td className="py-4 px-6 text-right">
                    <button
                      onClick={() => handleInspect(app)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-800 rounded-xl font-semibold text-xs transition cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Xem giải trình AI</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Dedicated Applicant Cards View (< md screens) */}
        <div className="block md:hidden divide-y divide-slate-100">
          {filtered.map((app, index) => (
            <div key={app.id} className="p-4 space-y-3">
              {/* Header: Rank + Avatar + Name + Match Score */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center font-black text-xs shrink-0 ${
                      index === 0
                        ? "bg-amber-400 text-amber-950 shadow-xs"
                        : index === 1
                        ? "bg-slate-300 text-slate-800"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    #{index + 1}
                  </span>
                  <img
                    src={app.candidateAvatar}
                    alt={app.candidateName}
                    className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 text-xs truncate">{app.candidateName}</p>
                    <p className="text-slate-400 text-[10px] truncate">{app.candidateEmail}</p>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-black text-xs shrink-0 ${
                    app.matchScore >= 85
                      ? "bg-emerald-100 text-emerald-900 border border-emerald-300"
                      : "bg-emerald-50 text-emerald-800 border border-emerald-200"
                  }`}
                >
                  <Sparkles className="w-3 h-3 text-amber-500" />
                  {app.matchScore}%
                </span>
              </div>

              {/* Target Job & CV Info */}
              <div className="bg-slate-50/70 p-2.5 rounded-xl border border-slate-100 text-xs space-y-1">
                <p className="font-bold text-slate-800">{app.jobTitle}</p>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="flex items-center gap-1">
                    <FileText className="w-3 h-3 text-emerald-600" />
                    {app.cvTitle}
                  </span>
                  <span>{formatDate(app.appliedAt)}</span>
                </div>
              </div>

              {/* Actions & Status on Mobile */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <select
                  value={app.status}
                  onChange={(e) => handleStatusChange(app.id, e.target.value as ApplicationStatus)}
                  className="text-xs font-semibold py-1.5 px-2.5 rounded-xl border outline-hidden bg-white text-slate-700 flex-1 cursor-pointer"
                >
                  <option value="Applied">Đã nộp</option>
                  <option value="Screening">Đang sàng lọc</option>
                  <option value="Interview">Mời phỏng vấn</option>
                  <option value="Offered">Nhận Offer</option>
                  <option value="Rejected">Chưa phù hợp</option>
                </select>

                <button
                  onClick={() => handleInspect(app)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl font-bold text-xs hover:bg-emerald-100 transition shrink-0 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Giải trình AI</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Inspector Modal: Deep Dive into Match Explanation */}
      {inspectApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 relative max-h-[90vh] overflow-y-auto space-y-6">
            <button
              onClick={() => setInspectApp(null)}
              className="absolute top-5 right-5 p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Header */}
            <div className="flex items-center gap-4">
              <img
                src={inspectApp.candidateAvatar}
                alt={inspectApp.candidateName}
                className="w-16 h-16 rounded-2xl object-cover border border-slate-200"
              />
              <div>
                <h3 className="text-xl font-bold text-slate-900">{inspectApp.candidateName}</h3>
                <p className="text-xs text-slate-500">{inspectApp.candidateEmail}</p>
                <p className="text-xs text-emerald-700 font-semibold mt-0.5">
                  Ứng tuyển vị trí: {inspectApp.jobTitle}
                </p>
              </div>
            </div>

            {inspectLoading || !inspectMatch ? (
              <div className="py-12 text-center text-xs text-slate-500">
                Đang nạp giải trình so khớp AI...
              </div>
            ) : (
              <div className="space-y-6 text-xs">
                {/* Match Score Banner */}
                <div className="p-4 bg-gradient-to-r from-emerald-800 via-teal-800 to-emerald-950 rounded-2xl text-white flex items-center justify-between shadow-md">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-emerald-200 block">
                      Độ tương thích tổng thể
                    </span>
                    <span className="text-2xl font-black">{inspectMatch.overallScore}% Match Score</span>
                  </div>
                  <span className="px-3 py-1 bg-white/15 backdrop-blur-md rounded-xl text-xs font-bold text-emerald-300 border border-white/20">
                    Sàng lọc tự động hỗ trợ bởi AI
                  </span>
                </div>

                {/* Rationale explanation */}
                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-2">
                  <span className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-emerald-600" />
                    Lý do hệ thống đánh giá mức điểm này:
                  </span>
                  <p className="text-slate-600 leading-relaxed">{inspectMatch.explanation}</p>
                  <p className="text-slate-500 italic border-t border-slate-200 pt-2">
                    {inspectMatch.relevantExperienceSummary}
                  </p>
                </div>

                {/* Skills Comparison */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-2xl">
                    <span className="font-bold text-emerald-800 block mb-2">
                      Kỹ năng ứng viên đáp ứng ({inspectMatch.matchedSkills.length}):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {inspectMatch.matchedSkills.map((s) => (
                        <span
                          key={s}
                          className="px-2 py-0.5 bg-white text-emerald-700 font-semibold rounded-md border border-emerald-200 text-[11px]"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="p-4 bg-amber-50/60 border border-amber-200 rounded-2xl">
                    <span className="font-bold text-amber-800 block mb-2">
                      Kỹ năng còn thiếu (Skill Gap - {inspectMatch.missingSkills.length}):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {inspectMatch.missingSkills.map((s) => (
                        <span
                          key={s}
                          className="px-2 py-0.5 bg-white text-amber-800 font-semibold rounded-md border border-amber-200 text-[11px]"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Recruiter Quick Status Action */}
                <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                  <span className="font-bold text-slate-700">Cập nhật nhanh trạng thái:</span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        handleStatusChange(inspectApp.id, "Interview");
                        setInspectApp(null);
                      }}
                      className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold transition shadow-xs"
                    >
                      Mời Phỏng vấn ngay
                    </button>
                    <button
                      onClick={() => {
                        handleStatusChange(inspectApp.id, "Offered");
                        setInspectApp(null);
                      }}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold transition shadow-xs"
                    >
                      Gửi Offer
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function ApplicantsRankingPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-xs text-slate-500">Đang tải bảng xếp hạng...</div>}>
      <ApplicantsRankingContent />
    </Suspense>
  );
}
