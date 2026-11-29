"use client";

import React from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Building2,
  FileText,
  RefreshCw,
  Server,
  Users,
} from "lucide-react";
import { AdminStats } from "@/types";
import { AdminSystemHealthResponse } from "@/lib/api/admin";

interface AdminOverviewTabProps {
  isVi: boolean;
  stats: AdminStats | null;
  systemHealth: AdminSystemHealthResponse | null;
  checkingHealth: boolean;
  adminName?: string;
  onRefreshHealth: () => void;
  onNavigateTab: (tab: "users" | "jobs" | "companies" | "system", options?: { jobStatus?: string }) => void;
}

function formatActivityTime(timestamp: string, isVi: boolean): string {
  if (!timestamp) return "—";
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) return timestamp;
  return parsed.toLocaleString(isVi ? "vi-VN" : "en-US", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminOverviewTab({
  isVi,
  stats,
  systemHealth,
  checkingHealth,
  adminName,
  onRefreshHealth,
  onNavigateTab,
}: AdminOverviewTabProps) {
  const downServices = (systemHealth?.services || []).filter((s) => s.status === "DOWN");
  const draftJobsCount = stats?.draftJobs ?? 0;

  return (
    <div className="space-y-6">
      {/* Alert / Action Strips */}
      {(draftJobsCount > 0 || downServices.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {draftJobsCount > 0 && (
            <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-xl bg-amber-500 text-slate-950 shrink-0">
                  <Briefcase className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-amber-950">
                    {isVi
                      ? `${draftJobsCount} tin tuyển dụng đang ở trạng thái Nháp (DRAFT)`
                      : `${draftJobsCount} job posting(s) currently in DRAFT`}
                  </div>
                  <div className="text-[11px] text-amber-800 truncate">
                    {isVi
                      ? "Kiểm tra và duyệt xuất bản hoặc xử lý tin tồn đọng."
                      : "Review and publish or moderate pending drafts."}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab("jobs", { jobStatus: "DRAFT" })}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shrink-0 transition cursor-pointer"
              >
                <span>{isVi ? "Kiểm duyệt" : "Review"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {downServices.length > 0 && (
            <div className="p-4 rounded-2xl bg-rose-50/90 border border-rose-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-xl bg-rose-600 text-white shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-rose-950">
                    {isVi
                      ? `${downServices.length} dịch vụ hạ tầng đang mất kết nối`
                      : `${downServices.length} infrastructure service(s) DOWN`}
                  </div>
                  <div className="text-[11px] text-rose-800 truncate">
                    {downServices.map((s) => s.name).join(", ")}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab("system")}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shrink-0 transition cursor-pointer"
              >
                <span>{isVi ? "Kiểm tra" : "Inspect"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* 4 Operational KPI Bento Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab("users")}
          className="text-left bg-white p-5 rounded-3xl border border-zinc-200/90 shadow-2xs hover:shadow-xs hover:border-blue-300 transition cursor-pointer"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
              {isVi ? "Tổng người dùng" : "Total Users"}
            </span>
            <div className="p-2.5 rounded-2xl bg-blue-50 text-blue-600">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-zinc-900 tracking-tight">
            {stats?.totalUsers ?? 0}
          </div>
          <div className="mt-2 text-xs text-zinc-500 flex flex-wrap items-center gap-1.5">
            <span className="text-emerald-600 font-bold">
              {stats?.totalCandidates ?? stats?.candidateCount ?? 0} {isVi ? "Ứng viên" : "Candidates"}
            </span>
            <span>•</span>
            <span className="text-blue-600 font-bold">
              {stats?.totalRecruiters ?? stats?.recruiterCount ?? 0} {isVi ? "NTD" : "Recruiters"}
            </span>
            {(stats?.totalAdmins ?? 0) > 0 && (
              <>
                <span>•</span>
                <span className="text-amber-600 font-bold">
                  {stats?.totalAdmins} Admin
                </span>
              </>
            )}
            {(stats?.lockedUsers ?? 0) > 0 && (
              <>
                <span>•</span>
                <span className="text-rose-600 font-bold">
                  {stats?.lockedUsers} {isVi ? "Khóa" : "Locked"}
                </span>
              </>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("jobs")}
          className="text-left bg-white p-5 rounded-3xl border border-zinc-200/90 shadow-2xs hover:shadow-xs hover:border-emerald-300 transition cursor-pointer"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
              {isVi ? "Tin tuyển dụng" : "Job Postings"}
            </span>
            <div className="p-2.5 rounded-2xl bg-emerald-50 text-emerald-600">
              <Briefcase className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-zinc-900 tracking-tight">
            {stats?.totalJobs ?? 0}
          </div>
          <div className="mt-2 text-xs text-zinc-500 flex flex-wrap items-center gap-1.5">
            <span className="text-emerald-600 font-bold">
              {stats?.publishedJobs ?? 0} {isVi ? "Đang tuyển" : "Published"}
            </span>
            <span>•</span>
            <span className="text-amber-600 font-bold">
              {stats?.draftJobs ?? 0} {isVi ? "Nháp" : "Draft"}
            </span>
            <span>•</span>
            <span className="text-zinc-600 font-semibold">
              {stats?.closedJobs ?? 0} {isVi ? "Đóng" : "Closed"}
            </span>
          </div>
        </button>

        <div className="bg-white p-5 rounded-3xl border border-zinc-200/90 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
              {isVi ? "Lượt ứng tuyển" : "Applications"}
            </span>
            <div className="p-2.5 rounded-2xl bg-purple-50 text-purple-600">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-zinc-900 tracking-tight">
            {stats?.totalApplications ?? 0}
          </div>
          <div className="mt-2 text-xs text-zinc-500">
            {isVi ? "Tổng lượt nộp hồ sơ trên toàn sàn" : "Total candidate applications"}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab("companies")}
          className="text-left bg-white p-5 rounded-3xl border border-zinc-200/90 shadow-2xs hover:shadow-xs hover:border-amber-300 transition cursor-pointer"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
              {isVi ? "Doanh nghiệp đối tác" : "Partner Companies"}
            </span>
            <div className="p-2.5 rounded-2xl bg-amber-50 text-amber-600">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-zinc-900 tracking-tight">
            {stats?.totalCompanies ?? 0}
          </div>
          <div className="mt-2 text-xs text-zinc-500">
            {isVi
              ? `${stats?.activeJobs ?? stats?.publishedJobs ?? 0} tin đang hoạt động`
              : `${stats?.activeJobs ?? stats?.publishedJobs ?? 0} active listings`}
          </div>
        </button>
      </div>

      {/* Split Section: Multi-source Activity Log & Live Services Health */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Activity Timeline */}
        <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-zinc-200/90 shadow-2xs">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-amber-600" />
              <h3 className="font-bold text-zinc-900 text-sm sm:text-base">
                {isVi ? "Nhật ký Hoạt động Hệ thống" : "System Activity Feed"}
              </h3>
            </div>
            <span className="text-[11px] text-zinc-400 font-mono">
              {isVi ? "Người dùng • Việc làm • Ứng tuyển" : "Users • Jobs • Applications"}
            </span>
          </div>

          <div className="space-y-3">
            {(stats?.recentActivities || []).length === 0 ? (
              <div className="py-12 text-center text-zinc-400 text-xs">
                {isVi
                  ? "Chưa có hoạt động mới nào trong cơ sở dữ liệu."
                  : "No recent activity found in database."}
              </div>
            ) : (
              (stats?.recentActivities || []).map((act) => {
                const typeUpper = (act.type || "").toUpperCase();
                return (
                  <div
                    key={act.id}
                    className="p-3.5 rounded-2xl bg-zinc-50 hover:bg-zinc-100/70 transition border border-zinc-100 flex items-start gap-3.5"
                  >
                    <div className="w-8 h-8 rounded-xl bg-white border border-zinc-200 flex items-center justify-center shrink-0 mt-0.5">
                      {typeUpper === "APPLICATION" ? (
                        <FileText className="w-4 h-4 text-purple-600" />
                      ) : typeUpper === "JOB" ? (
                        <Briefcase className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Users className="w-4 h-4 text-blue-600" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-bold text-zinc-900 truncate">{act.title}</h4>
                        <span className="text-[10px] text-zinc-500 font-mono shrink-0">
                          {formatActivityTime(act.timestamp, isVi)}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-600 mt-0.5 truncate">{act.description}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Col: Quick Status & Services Health (LIVE PROBE) */}
        <div className="bg-white rounded-3xl p-6 border border-zinc-200/90 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-emerald-600" />
                <h3 className="font-bold text-zinc-900 text-sm sm:text-base">
                  {isVi ? "Tình trạng Cụm Dịch vụ" : "Live Service Health"}
                </h3>
              </div>
              <button
                type="button"
                onClick={onRefreshHealth}
                disabled={checkingHealth}
                className="p-1.5 rounded-lg border border-zinc-200 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50 transition cursor-pointer disabled:opacity-50"
                title={isVi ? "Kiểm tra lại kết nối" : "Re-probe services"}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingHealth ? "animate-spin text-amber-600" : ""}`} />
              </button>
            </div>

            <div className="space-y-2.5">
              {(systemHealth?.services || []).length === 0 ? (
                <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-100 text-xs text-zinc-500 text-center">
                  {isVi ? "Đang kiểm tra trạng thái dịch vụ..." : "Probing services..."}
                </div>
              ) : (
                systemHealth!.services.map((svc) => {
                  const isUp = svc.status === "UP";
                  return (
                    <div
                      key={svc.key}
                      className="p-3 rounded-2xl bg-zinc-50 border border-zinc-100 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            isUp ? "bg-emerald-500" : "bg-rose-500"
                          }`}
                        />
                        <span className="text-xs font-bold text-zinc-800 truncate">{svc.name}</span>
                      </div>
                      <span
                        className={`text-[11px] font-mono px-2 py-0.5 rounded-full border shrink-0 ${
                          isUp
                            ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                            : "text-rose-700 bg-rose-50 border-rose-200"
                        }`}
                      >
                        :{svc.port} {svc.status} ({svc.latencyMs}ms)
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-zinc-100">
            <div className="text-xs text-zinc-500 flex items-center justify-between">
              <span>{isVi ? "Quản trị viên:" : "Admin Operator:"}</span>
              <span className="font-bold text-zinc-900">{adminName || "Administrator"}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
