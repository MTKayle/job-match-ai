"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useAppStore } from "@/store/useAppStore";
import { listMyCompanyJobsApi } from "@/lib/api/job";
import { listJobApplicationsApi } from "@/lib/api/application";
import { adaptBackendJob } from "@/lib/adapters/jobAdapter";
import { adaptBackendApplication } from "@/lib/adapters/applicationAdapter";
import { getJobs, getApplications } from "@/lib/api-mock";
import { Job, Application } from "@/types";
import { formatDate } from "@/lib/utils";
import {
  Briefcase,
  Users,
  Sparkles,
  Calendar,
  ArrowRight,
  Plus,
  Layers,
  Building2,
  TrendingUp,
  CheckCircle2
} from "lucide-react";

export default function RecruiterDashboardPage() {
  const { recruiter } = useAppStore();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [isMockData, setIsMockData] = useState(false);

  useEffect(() => {
    const fetchDashboardData = async () => {
      setLoading(true);
      try {
        const myJobs = await listMyCompanyJobsApi();
        if (myJobs && myJobs.length > 0) {
          const adaptedJobs = myJobs.map((b) => adaptBackendJob(b));
          setJobs(adaptedJobs);

          const appPromises = myJobs.map(async (j) => {
            try {
              const res = await listJobApplicationsApi(j.id, { size: 20 });
              return res.content.map((bApp) =>
                adaptBackendApplication(bApp, { companyName: j.companyName })
              );
            } catch {
              return [];
            }
          });

          const nested = await Promise.all(appPromises);
          const flat = nested.flat();
          setApplications(flat);
          setIsMockData(false);
          setLoading(false);
          return;
        }
      } catch {
        // Backend unavailable -> fallback to mock
      }

      setIsMockData(true);
      Promise.all([getJobs(), getApplications("recruiter")]).then(([j, a]) => {
        setJobs(j);
        setApplications(a);
        setLoading(false);
      });
    };

    fetchDashboardData();
  }, []);

  const highMatchCount = applications.filter((a) => a.matchScore >= 85).length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1 space-y-8">
      {/* Top Welcome Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950 p-6 sm:p-8 text-white shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span className="px-3 py-1 bg-emerald-500/20 text-emerald-300 rounded-full text-xs font-bold border border-emerald-400/30">
              Nhà tuyển dụng: {recruiter.companyName}
            </span>
            {isMockData && (
              <span className="px-2 py-0.5 bg-red-600 text-white rounded-full text-[10px] font-black uppercase tracking-wider animate-pulse shadow-xs">
                MOCK
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold">
            Chào mừng trở lại, {recruiter.name}!
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            Hệ thống JobMatch đã tự động phân tích và xếp hạng các hồ sơ ứng tuyển mới nhất.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/recruiter/jobs/new"
            className="flex items-center gap-2 px-5 py-3 bg-[#009951] hover:bg-[#008244] text-white font-bold text-xs rounded-xl shadow-lg shadow-emerald-500/20 transition"
          >
            <Plus className="w-4 h-4" />
            <span>Đăng tin tuyển dụng mới</span>
          </Link>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Tin đang tuyển dụng</span>
            <div className="p-2 bg-emerald-50 text-[#009951] rounded-xl">
              <Briefcase className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-black text-slate-900">{jobs.length}</span>
            <span className="text-[11px] text-[#009951] font-semibold ml-2">Đang mở tuyển</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Tổng ứng viên đã nộp</span>
            <div className="p-2 bg-teal-50 text-teal-700 rounded-xl">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-black text-slate-900">{applications.length + 42}</span>
            <span className="text-[11px] text-teal-600 font-semibold ml-2">+12 tuần này</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Ứng viên Match &ge; 85%</span>
            <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-black text-amber-600">{highMatchCount + 8}</span>
            <span className="text-[11px] text-slate-400 ml-2">Tỷ lệ tương thích cao</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Lịch phỏng vấn sắp tới</span>
            <div className="p-2 bg-emerald-50 text-[#009951] rounded-xl">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-black text-[#009951]">3</span>
            <span className="text-[11px] text-slate-400 ml-2">Trong 7 ngày tới</span>
          </div>
        </div>
      </div>

      {/* 2 Columns: Active Jobs & High Potential Applicants */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Active Jobs (6 cols) */}
        <div className="lg:col-span-6 bg-white rounded-3xl border border-slate-200/80 p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-[#009951]" />
              <span>Tin tuyển dụng của công ty ({jobs.length})</span>
            </h2>
            <Link
              href="/recruiter/jobs"
              className="text-xs text-[#009951] hover:underline font-semibold flex items-center gap-1"
            >
              <span>Xem tất cả</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="space-y-3">
            {jobs.slice(0, 3).map((job) => (
              <div
                key={job.id}
                className="p-4 rounded-2xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 transition flex items-center justify-between gap-3"
              >
                <div>
                  <h3 className="font-bold text-xs sm:text-sm text-slate-900 line-clamp-1">{job.title}</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Đăng ngày {formatDate(job.postedDate)} • {job.workplaceType}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <span className="text-xs font-bold text-slate-900 block">{job.applicantsCount}</span>
                    <span className="text-[10px] text-slate-400">ứng viên</span>
                  </div>

                  <Link
                    href={`/recruiter/applicants?jobId=${job.id}`}
                    className="p-2 bg-white rounded-xl border border-slate-200 text-slate-600 hover:text-[#009951] hover:border-emerald-300 transition"
                    title="Xem xếp hạng ứng viên"
                  >
                    <Layers className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Top AI Ranked Candidates (6 cols) */}
        <div className="lg:col-span-6 bg-white rounded-3xl border border-slate-200/80 p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Ứng viên xếp hạng cao nhất (AI Ranked)</span>
            </h2>
            <Link
              href="/recruiter/applicants"
              className="text-xs text-[#009951] hover:underline font-semibold flex items-center gap-1"
            >
              <span>Sàng lọc đầy đủ</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="space-y-3">
            {applications.map((app) => (
              <div
                key={app.id}
                className="p-4 rounded-2xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 transition flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <img
                    src={app.candidateAvatar}
                    alt={app.candidateName}
                    className="w-10 h-10 rounded-full object-cover border border-slate-200"
                  />
                  <div>
                    <h3 className="font-bold text-xs sm:text-sm text-slate-900">{app.candidateName}</h3>
                    <p className="text-[11px] text-slate-500 line-clamp-1">{app.jobTitle}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className={`inline-flex items-center gap-1 font-black text-xs px-2.5 py-1 rounded-xl ${
                      app.matchScore >= 85
                        ? "bg-emerald-100 text-emerald-900 border border-emerald-200"
                        : "bg-emerald-50 text-emerald-800 border border-emerald-100"
                    }`}
                  >
                    <Sparkles className="w-3 h-3 text-amber-500" />
                    {app.matchScore}%
                  </span>

                  <Link
                    href="/recruiter/applicants"
                    className="text-xs font-semibold text-[#009951] hover:underline"
                  >
                    Xem chi tiết
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
