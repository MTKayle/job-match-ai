"use client";

import React from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { UserCheck, Briefcase, Sparkles, RefreshCw } from "lucide-react";

export function DemoRoleSwitcher() {
  const router = useRouter();
  const pathname = usePathname();
  const { currentRole, setRole, switchDemoRole, candidate, recruiter } = useAppStore();
  const [loading, setLoading] = React.useState(false);

  const handleRoleChange = async (targetRole: "candidate" | "recruiter") => {
    if (loading || currentRole === targetRole) return;
    setLoading(true);
    try {
      await switchDemoRole(targetRole);
      if (targetRole === "recruiter" && !pathname.startsWith("/recruiter")) {
        router.push("/recruiter/jobs");
      } else if (targetRole === "candidate" && pathname.startsWith("/recruiter")) {
        router.push("/jobs");
      }
    } catch {
      setRole(targetRole);
    } finally {
      setLoading(false);
    }
  };

  return (
    <aside
      aria-label="Thanh công cụ Demo"
      className="bg-slate-900 text-slate-100 text-xs py-1.5 px-4 sticky top-0 z-50 border-b border-slate-800 flex items-center justify-between"
    >
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center gap-1 font-semibold text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded border border-amber-400/30">
          <Sparkles className="w-3.5 h-3.5" /> Chế độ Demo Đề tài ĐA144
        </span>
        <span className="text-slate-400 hidden sm:inline">
          | GVHD: ThS. Mai Văn Mạnh - T&T Tech (Lê Quang Thành & Lương Minh Tân)
        </span>
      </div>

      <div className="flex items-center gap-2">
        <span className="text-slate-400 hidden md:inline">Vai trò hiện tại:</span>
        <div className="flex items-center bg-slate-800 rounded-lg p-0.5 border border-slate-700">
          <button
            onClick={() => handleRoleChange("candidate")}
            disabled={loading}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium transition-all ${
              currentRole === "candidate"
                ? "bg-blue-600 text-white shadow-sm"
                : "text-slate-300 hover:text-white"
            } ${loading ? "opacity-70 cursor-wait" : ""}`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Ứng viên ({candidate.name.split(" ").slice(-2).join(" ")})</span>
          </button>

          <button
            onClick={() => handleRoleChange("recruiter")}
            disabled={loading}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium transition-all ${
              currentRole === "recruiter"
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-300 hover:text-white"
            } ${loading ? "opacity-70 cursor-wait" : ""}`}
          >
            <Briefcase className="w-3.5 h-3.5" />
            <span>Nhà tuyển dụng ({recruiter.name.split(" ").slice(-2).join(" ")})</span>
          </button>
        </div>

        <button
          onClick={() => handleRoleChange(currentRole === "candidate" ? "recruiter" : "candidate")}
          disabled={loading}
          title="Đổi vai trò nhanh"
          className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>
    </aside>
  );
}
