"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { JobMatchLogo } from "@/components/shared/Logo";
import { useAppStore } from "@/store/useAppStore";

export function Footer() {
  const pathname = usePathname();
  const language = useAppStore((s) => s.language);
  const isVi = language === "vi";

  if (pathname?.startsWith("/admin")) {
    return null;
  }

  return (
    <footer className="bg-white border-t border-slate-100 mt-auto pt-12 pb-10 text-slate-700">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="flex flex-col lg:flex-row items-center justify-between gap-8">
          <Link href="/" className="shrink-0 hover:opacity-90 transition">
            <JobMatchLogo size="sm" variant="monochrome" />
          </Link>

          <nav className="flex flex-wrap items-center justify-center gap-x-6 sm:gap-x-8 gap-y-2.5 text-xs sm:text-sm font-semibold text-zinc-800">
            <Link href="/jobs" className="hover:text-zinc-950 transition-colors">
              {isVi ? "Dành cho Ứng viên" : "For Candidates"}
            </Link>
            <Link href="/recruiter/dashboard" className="hover:text-zinc-950 transition-colors">
              {isVi ? "Nhà tuyển dụng" : "Recruiters"}
            </Link>
            <Link href="/interview" className="hover:text-zinc-950 transition-colors">
              {isVi ? "Phỏng vấn AI" : "AI Interview"}
            </Link>
            <Link href="/cv" className="hover:text-zinc-950 transition-colors">
              {isVi ? "Quản lý CV" : "CV Studio"}
            </Link>
            <Link href="/jobs/all" className="hover:text-zinc-950 transition-colors">
              {isVi ? "Tất cả việc làm" : "All Jobs"}
            </Link>
            <Link href="/pricing" className="hover:text-zinc-950 transition-colors">
              {isVi ? "Bảng giá dịch vụ" : "Pricing"}
            </Link>
          </nav>

          <div className="flex items-center gap-2 text-xs text-zinc-500 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-100 border border-zinc-200 font-medium text-zinc-700">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              AI Recruitment & Interview Platform
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between pt-6 border-t border-slate-100 text-xs text-slate-400 gap-4">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span>© 2026 JobMatch AI</span>
            <Link href="/jobs" className="hover:text-slate-600 transition">
              {isVi ? "Việc làm" : "Jobs"}
            </Link>
            <Link href="/cv/builder" className="hover:text-slate-600 transition">
              {isVi ? "Tạo CV" : "CV Builder"}
            </Link>
            <Link href="/interview" className="hover:text-slate-600 transition">
              {isVi ? "Phỏng vấn AI" : "AI Interview"}
            </Link>
            <Link href="/pricing" className="hover:text-slate-600 transition">
              {isVi ? "Bảng giá" : "Pricing"}
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-400 text-[11px]">
            <span>{isVi ? "Đề tài ĐA144" : "Capstone Project ĐA144"}</span>
            <span>•</span>
            <span>
              {isVi ? "GVHD:" : "Advisor:"}{" "}
              <strong className="text-slate-600">ThS. Mai Văn Mạnh</strong>
            </span>
            <span>•</span>
            <span>
              {isVi ? "Nhóm T&T Tech:" : "T&T Tech:"}{" "}
              <strong className="text-slate-600">Lê Quang Thành & Lương Minh Tân</strong>
            </span>
            <span>•</span>
            <span>ĐH Tôn Đức Thắng (TDTU)</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
