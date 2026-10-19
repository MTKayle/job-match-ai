"use client";

import React, { useState, useEffect } from "react";
import { Application } from "@/types";
import { listCandidateApplicationsApi } from "@/lib/api/application";
import { adaptBackendApplication } from "@/lib/adapters/applicationAdapter";
import { getApplications } from "@/lib/api-mock";
import { formatDate } from "@/lib/utils";
import Link from "next/link";
import {
  Send,
  Clock,
  CheckCircle2,
  Calendar,
  Sparkles,
  MessageSquareCode,
  ArrowRight,
  Building2,
  AlertCircle
} from "lucide-react";

export default function ApplicationsPage() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [isMockData, setIsMockData] = useState(false);

  useEffect(() => {
    const fetchApps = async () => {
      setLoading(true);
      try {
        const pageRes = await listCandidateApplicationsApi({ size: 50 });
        if (pageRes && pageRes.content && pageRes.content.length > 0) {
          const adapted = pageRes.content.map((bApp) => adaptBackendApplication(bApp));
          setApplications(adapted);
          setIsMockData(false);
          setLoading(false);
          return;
        }
      } catch {
        // Fallback to mock
      }

      setIsMockData(true);
      const mockData = await getApplications("candidate");
      setApplications(mockData);
      setLoading(false);
    };

    fetchApps();
  }, []);

  const getStatusBadge = (status: Application["status"]) => {
    switch (status) {
      case "Applied":
        return {
          label: "Đã nộp hồ sơ",
          className: "bg-emerald-50 text-emerald-800 border-emerald-200",
          icon: Clock,
        };
      case "Screening":
        return {
          label: "Đang sàng lọc hồ sơ",
          className: "bg-amber-50 text-amber-800 border-amber-200",
          icon: Sparkles,
        };
      case "Interview":
        return {
          label: "Mời phỏng vấn",
          className: "bg-teal-50 text-teal-800 border-teal-200",
          icon: Calendar,
        };
      case "Offered":
        return {
          label: "Nhận Offer",
          className: "bg-emerald-100 text-emerald-900 border-emerald-300 font-bold",
          icon: CheckCircle2,
        };
      case "Rejected":
        return {
          label: "Chưa phù hợp",
          className: "bg-slate-100 text-slate-600 border-slate-200",
          icon: AlertCircle,
        };
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <Send className="w-6 h-6 text-[#009951]" />
          <span>Theo dõi Đơn ứng tuyển</span>
          {isMockData && (
            <span className="px-2 py-0.5 bg-red-600 text-white rounded-full text-[10px] font-black uppercase tracking-wider animate-pulse shadow-xs">
              MOCK
            </span>
          )}
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Theo dõi tiến độ xử lý hồ sơ từ nhà tuyển dụng và nhận thông báo phỏng vấn
        </p>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-32 bg-white rounded-2xl border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : applications.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center shadow-xs">
          <Building2 className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">Bạn chưa nộp hồ sơ vào vị trí nào</h3>
          <p className="text-xs text-slate-500 mt-1 mb-4">
            Khám phá các việc làm phù hợp và nộp hồ sơ chỉ với 1-click
          </p>
          <Link
            href="/jobs"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#009951] text-white text-xs font-semibold rounded-xl hover:bg-[#008244] shadow-md shadow-emerald-600/20 transition"
          >
            <span>Tìm việc làm ngay</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {applications.map((app) => {
            const badge = getStatusBadge(app.status);
            const StatusIcon = badge.icon;

            return (
              <div
                key={app.id}
                className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs hover:border-emerald-200 hover:shadow-sm transition"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <img
                      src={app.companyLogo}
                      alt={app.company}
                      className="w-14 h-14 rounded-2xl object-cover border border-slate-200/80 shadow-2xs shrink-0"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-slate-900">{app.jobTitle}</h2>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badge.className}`}
                        >
                          <StatusIcon className="w-3.5 h-3.5" />
                          <span>{badge.label}</span>
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-slate-600 mt-0.5">{app.company}</p>
                      <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-3">
                        <span>Đã nộp ngày: {formatDate(app.appliedAt)}</span>
                        <span>•</span>
                        <span>CV sử dụng: <strong>{app.cvTitle}</strong></span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                    <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl px-3.5 py-1.5 text-center">
                      <span className="text-[10px] text-emerald-800 font-semibold uppercase block">Điểm so khớp</span>
                      <span className="text-base font-black text-[#009951] flex items-center justify-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                        {app.matchScore}%
                      </span>
                    </div>

                    <Link
                      href={`/interview/new?jobId=${app.jobId}`}
                      className="flex items-center gap-1.5 px-4 py-2.5 bg-[#009951] hover:bg-[#008244] text-white font-semibold text-xs rounded-xl shadow-xs transition shrink-0"
                    >
                      <MessageSquareCode className="w-4 h-4" />
                      <span>Luyện phỏng vấn thử</span>
                    </Link>
                  </div>
                </div>

                {/* Application Progress Stepper */}
                <div className="mt-5 pt-4 border-t border-slate-100">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500 mb-2">
                    <span className="text-slate-700 font-bold">Tiến trình xét duyệt:</span>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${badge.className}`}>
                      {badge.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { label: "1. Đã nộp", done: true, current: app.status === "Applied" },
                      { label: "2. Sàng lọc", done: app.status !== "Applied", current: app.status === "Screening" },
                      { label: "3. Phỏng vấn", done: app.status === "Interview" || app.status === "Offered", current: app.status === "Interview" },
                      { label: app.status === "Rejected" ? "4. Chưa phù hợp" : "4. Nhận việc", done: app.status === "Offered" || app.status === "Rejected", current: app.status === "Offered" || app.status === "Rejected" },
                    ].map((step, idx) => (
                      <div key={idx} className="flex flex-col items-center text-center">
                        <div
                          className={`w-full h-1.5 rounded-full mb-1.5 transition-all ${
                            step.current
                              ? "bg-emerald-600 ring-2 ring-emerald-200"
                              : step.done
                              ? "bg-emerald-500"
                              : "bg-slate-200"
                          }`}
                        />
                        <span
                          className={`text-[11px] truncate w-full ${
                            step.current
                              ? "text-emerald-700 font-bold"
                              : step.done
                              ? "text-slate-700 font-semibold"
                              : "text-slate-400"
                          }`}
                        >
                          {step.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {app.notes && (
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-start gap-2 text-xs bg-slate-50 p-3 rounded-xl">
                    <span className="font-semibold text-slate-700 shrink-0">Phản hồi từ Nhà tuyển dụng:</span>
                    <span className="text-slate-600">{app.notes}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
