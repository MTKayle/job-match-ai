"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { listMyCompanyJobsApi, publishJobApi, closeJobApi, BackendJobResponse } from "@/lib/api/job";
import { adaptBackendJob } from "@/lib/adapters/jobAdapter";
import { getJobs } from "@/lib/api-mock";
import { Job } from "@/types";
import { formatSalary, formatDate } from "@/lib/utils";
import {
  Briefcase,
  Plus,
  Users,
  MapPin,
  Clock,
  Layers,
  Sparkles,
  Search,
  CheckCircle2,
  XCircle,
  AlertCircle
} from "lucide-react";

export default function RecruiterJobsPage() {
  const [jobs, setJobs] = useState<(Job & { backendStatus?: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [isMockData, setIsMockData] = useState(false);
  const [query, setQuery] = useState("");
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  const fetchJobs = async () => {
    setLoading(true);
    try {
      const myJobs = await listMyCompanyJobsApi();
      if (myJobs && myJobs.length > 0) {
        const adapted = myJobs.map((b) => ({
          ...adaptBackendJob(b),
          backendStatus: b.jobStatus,
        }));
        setJobs(adapted);
        setIsMockData(false);
        setLoading(false);
        return;
      }
    } catch {
      // Backend offline or error -> fallback to mock
    }

    setIsMockData(true);
    const mockData = await getJobs();
    setJobs(mockData);
    setLoading(false);
  };

  useEffect(() => {
    fetchJobs();
  }, []);

  const handlePublish = async (id: string) => {
    setActionLoadingId(id);
    try {
      await publishJobApi(id);
      await fetchJobs();
    } catch (err: any) {
      alert(err.message || "Lỗi xuất bản tin");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleClose = async (id: string) => {
    if (!confirm("Bạn có chắc chắn muốn đóng tin tuyển dụng này?")) return;
    setActionLoadingId(id);
    try {
      await closeJobApi(id);
      await fetchJobs();
    } catch (err: any) {
      alert(err.message || "Lỗi đóng tin");
    } finally {
      setActionLoadingId(null);
    }
  };

  const filteredJobs = jobs.filter((j) =>
    j.title.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Briefcase className="w-6 h-6 text-[#009951]" />
            <span>Quản lý Tin Tuyển dụng</span>
            {isMockData && (
              <span className="px-2 py-0.5 bg-red-600 text-white rounded-full text-[10px] font-black uppercase tracking-wider animate-pulse shadow-xs">
                MOCK
              </span>
            )}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Theo dõi tất cả các vị trí đang mở tuyển và số lượng hồ sơ tiếp nhận
          </p>
        </div>

        <Link
          href="/recruiter/jobs/new"
          className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-lg shadow-xs hover:shadow transition"
        >
          <Plus className="w-4 h-4" />
          <span>Đăng tin tuyển dụng mới</span>
        </Link>
      </div>

      {/* Search Input */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm kiếm tin tuyển dụng theo chức danh..."
          className="w-full pl-9 pr-4 py-2 text-xs bg-white rounded-lg border border-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none"
        />
      </div>

      {/* Jobs Grid / List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 bg-white rounded-2xl border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center text-slate-500 text-xs">
          Không tìm thấy tin tuyển dụng nào phù hợp
        </div>
      ) : (
        <div className="space-y-3">
          {filteredJobs.map((job) => (
            <div
              key={job.id}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:border-emerald-200 hover:shadow-sm transition flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-4">
                <img
                  src={job.companyLogo}
                  alt={job.company}
                  className="w-12 h-12 rounded-xl object-cover border border-slate-100 shrink-0"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-base text-slate-900">{job.title}</h3>
                    {job.backendStatus === "DRAFT" && (
                      <span className="px-2 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold rounded-md">
                        Bản nháp
                      </span>
                    )}
                    {job.backendStatus === "CLOSED" && (
                      <span className="px-2 py-0.5 bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-bold rounded-md">
                        Đã đóng
                      </span>
                    )}
                    {job.backendStatus === "PUBLISHED" && (
                      <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold rounded-md">
                        Đang tuyển
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-500 flex flex-wrap items-center gap-3 mt-1">
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-slate-400" />
                      {job.location} ({job.workplaceType})
                    </span>
                    <span>•</span>
                    <span className="text-[#009951] font-semibold">
                      {formatSalary(job.minSalary, job.maxSalary)}
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-400" />
                      Hạn nộp: {formatDate(job.deadline)}
                    </span>
                  </p>

                  <div className="flex flex-wrap gap-1 mt-2.5">
                    {job.skillsRequired.map((s) => (
                      <span
                        key={s}
                        className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-medium rounded-md"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 self-end md:self-auto">
                {job.backendStatus === "DRAFT" && (
                  <button
                    onClick={() => handlePublish(job.id)}
                    disabled={actionLoadingId === job.id}
                    className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition cursor-pointer"
                  >
                    Xuất bản
                  </button>
                )}

                {job.backendStatus === "PUBLISHED" && (
                  <button
                    onClick={() => handleClose(job.id)}
                    disabled={actionLoadingId === job.id}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer"
                  >
                    Đóng tin
                  </button>
                )}

                <div className="text-right px-2">
                  <span className="text-lg font-black text-slate-900 block">{job.applicantsCount}</span>
                  <span className="text-[11px] text-slate-400">Hồ sơ</span>
                </div>

                <Link
                  href={`/recruiter/applicants?jobId=${job.id}`}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold text-xs rounded-lg border border-emerald-200/80 transition"
                >
                  <Layers className="w-4 h-4 text-emerald-600" />
                  <span>Xếp hạng ứng viên</span>
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
