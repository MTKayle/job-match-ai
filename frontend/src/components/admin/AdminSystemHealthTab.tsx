"use client";

import React from "react";
import { RefreshCw } from "lucide-react";
import { AdminStats } from "@/types";
import { AdminSystemHealthResponse } from "@/lib/api/admin";

interface AdminSystemHealthTabProps {
  isVi: boolean;
  systemHealth: AdminSystemHealthResponse | null;
  stats: AdminStats | null;
  adminEmail?: string;
  checkingHealth: boolean;
  onRefreshHealth: () => void;
}

export default function AdminSystemHealthTab({
  isVi,
  systemHealth,
  stats,
  adminEmail,
  checkingHealth,
  onRefreshHealth,
}: AdminSystemHealthTabProps) {
  const services = systemHealth?.services || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-zinc-500">
          {systemHealth?.checkedAt
            ? `${isVi ? "Cập nhật lần cuối:" : "Last checked:"} ${new Date(systemHealth.checkedAt).toLocaleString(
                isVi ? "vi-VN" : "en-US"
              )}`
            : isVi
            ? "Chưa có dữ liệu kiểm tra sức khỏe."
            : "No health probe data yet."}
        </div>
        <button
          type="button"
          onClick={onRefreshHealth}
          disabled={checkingHealth}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold transition cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checkingHealth ? "animate-spin" : ""}`} />
          <span>{isVi ? "Kiểm tra lại sức khỏe hệ thống" : "Re-run Health Checks"}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {services.map((svc) => {
          const isUp = svc.status === "UP";
          return (
            <div
              key={svc.key}
              className={`bg-white p-5 rounded-2xl border shadow-2xs ${
                isUp ? "border-slate-200/90" : "border-rose-300 bg-rose-50/30"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                <span className="truncate">{svc.name}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black border shrink-0 ${
                    isUp
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-rose-50 text-rose-700 border-rose-200"
                  }`}
                >
                  {svc.status}
                </span>
              </div>
              <div className={`text-xl font-black tabular-nums ${isUp ? "text-[#00875a]" : "text-rose-600"}`}>
                Port {svc.port}
              </div>
              <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 tabular-nums">
                {svc.detail} • {svc.latencyMs}ms
              </p>
            </div>
          );
        })}
      </div>

      {/* Live Infrastructure Probe Log */}
      <div className="bg-slate-950 rounded-2xl p-5 border border-slate-800 text-slate-300 font-mono text-xs shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-zinc-800 text-zinc-400">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-red-500 inline-block" />
            <span className="w-3 h-3 rounded-full bg-yellow-500 inline-block" />
            <span className="w-3 h-3 rounded-full bg-green-500 inline-block" />
            <span className="ml-2 font-bold text-zinc-200">
              JobMatch AI - Live Infrastructure Health Probe ({services.length} services)
            </span>
          </div>
          <span className="text-[10px] text-zinc-500">
            {stats?.totalJobs ?? 0} Jobs • {stats?.totalUsers ?? 0} Users ({stats?.activeUsers ?? 0} active)
          </span>
        </div>
        <div className="space-y-1.5 leading-relaxed">
          {services.map((svc) => (
            <p key={svc.key} className={svc.status === "UP" ? "text-emerald-400" : "text-rose-400"}>
              [{svc.key.toUpperCase()}] {svc.name} (port {svc.port}): {svc.status} ({svc.latencyMs}ms) — {svc.detail}
            </p>
          ))}
          <p className="text-zinc-400">
            [SECURITY] Authenticated Admin Operator: {adminEmail || "—"} (Role: ADMIN)
          </p>
        </div>
      </div>
    </div>
  );
}
