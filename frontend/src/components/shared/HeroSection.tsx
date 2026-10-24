"use client";

import React from "react";
import Link from "next/link";
import {
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Users,
  Briefcase,
  Layers,
  Calendar,
  Building2,
  TrendingUp,
  Activity
} from "lucide-react";

export function HeroSection() {
  return (
    <section className="relative overflow-hidden bg-white pt-10 sm:pt-14 pb-16 px-4 sm:px-6 lg:px-8">
      {/* Background Subtle Ambient Aura */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-6xl h-80 bg-gradient-to-b from-blue-50/70 via-indigo-50/30 to-transparent blur-3xl pointer-events-none -z-10" />

      <div className="max-w-7xl mx-auto">
        {/* Top Header Center */}
        <div className="relative text-center max-w-4xl mx-auto mb-12 sm:mb-16">
          {/* Top Live Status Announcement Pill (Clean, centered, no overlap) */}
          <div className="inline-flex flex-wrap items-center justify-center gap-2 px-4 py-1.5 rounded-full bg-slate-50 border border-slate-200/90 text-xs font-semibold text-slate-700 mb-6 shadow-2xs">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>
            <span className="font-bold text-slate-900">Phỏng vấn AI trực tuyến:</span>
            <span className="text-slate-600">Đang hoạt động & đồng bộ theo thời gian thực</span>
            <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
              LIVE
            </span>
          </div>

          {/* Main Headline (Sans-serif with full Vietnamese diacritics support) */}
          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight text-slate-900 leading-[1.15] sm:leading-[1.12]">
            Nơi doanh nghiệp hàng đầu <br className="hidden sm:inline" />
            <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-clip-text text-transparent">
              kết nối nhân tài vượt trội.
            </span>
          </h1>

          {/* Subtitle */}
          <p className="mt-4 max-w-2xl mx-auto text-xs sm:text-sm md:text-base text-slate-600 leading-relaxed font-normal">
            Nền tảng tuyển dụng thông minh ứng dụng Semantic Matching & LLM. So khớp CV chuẩn xác với Job Description, bóc tách khoảng cách kỹ năng (Skill Gap) và rèn luyện phỏng vấn thích ứng.
          </p>

          {/* Live Activity Row Under Subtitle */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-xs">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-slate-200 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-blue-600" />
              <span className="font-bold text-slate-800">FPT Software & AI Hub:</span>
              <span className="text-blue-600 font-semibold">24 ứng viên mới</span>
            </div>

            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-slate-200 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-purple-600" />
              <span className="font-bold text-slate-800">TechNova:</span>
              <span className="text-slate-500">Đã gửi lời mời phỏng vấn</span>
            </div>
          </div>
        </div>

        {/* Dual Split Cards (For Recruiters vs For Candidates) - Wellfound Style */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 max-w-6xl mx-auto items-stretch">
          {/* LEFT CARD: FOR RECRUITERS / COMPANIES (Modern Dark Obsidian Style) */}
          <div className="rounded-3xl bg-slate-900 text-white p-6 sm:p-8 shadow-2xl border border-slate-800 flex flex-col justify-between relative overflow-hidden group hover:border-indigo-500/30 transition-all duration-300">
            {/* Subtle Inner Glow */}
            <div className="absolute top-0 right-0 w-80 h-80 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />

            <div>
              {/* Category Tag */}
              <div className="flex items-center gap-2 mb-3">
                <span className="text-[11px] font-mono font-bold tracking-wider text-indigo-400 uppercase">
                  DÀNH CHO DOANH NGHIỆP
                </span>
              </div>

              {/* Title */}
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                Tìm kiếm nhân tài{" "}
                <span className="text-indigo-400">
                  phù hợp nhất.
                </span>
              </h2>

              {/* Description */}
              <p className="mt-3 text-xs sm:text-sm text-slate-400 leading-relaxed max-w-md">
                Đăng tin tuyển dụng thông minh, tự động xếp hạng ứng viên theo AI Match Score và bóc tách kỹ năng sâu sắc hỗ trợ ra quyết định.
              </p>

              {/* CTA Button */}
              <div className="mt-6 mb-8">
                <Link
                  href="/recruiter/jobs/new"
                  className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 via-indigo-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800 text-white font-bold text-xs sm:text-sm rounded-xl shadow-lg shadow-indigo-500/25 transition group-hover:translate-x-0.5"
                >
                  <span>Bắt đầu tuyển dụng ngay</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* Embedded Live Applicant Preview Widget */}
            <div className="bg-slate-950/80 rounded-2xl p-4 border border-slate-800/90 space-y-2.5">
              <div className="flex items-center justify-between text-[10px] font-mono tracking-wider text-slate-400 uppercase mb-1">
                <span className="flex items-center gap-1.5 text-indigo-400 font-bold">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                  AI SOURCING AGENT • ĐANG SÀNG LỌC
                </span>
                <span className="text-slate-500">2 MỚI NHẤT</span>
              </div>

              {/* Candidate 1 */}
              <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80"
                    alt="Candidate"
                    className="w-9 h-9 rounded-full object-cover border border-indigo-500/40"
                  />
                  <div>
                    <h4 className="font-bold text-xs text-white">Nguyễn Minh Tuấn</h4>
                    <p className="text-[10px] text-slate-400">Fullstack React & Next.js • 2+ năm KN</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    94% Match
                  </span>
                  <span className="hidden sm:inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-blue-600/30 text-blue-300">
                    MỜI PHỎNG VẤN
                  </span>
                </div>
              </div>

              {/* Candidate 2 */}
              <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&auto=format&fit=crop&q=80"
                    alt="Candidate"
                    className="w-9 h-9 rounded-full object-cover border border-slate-700"
                  />
                  <div>
                    <h4 className="font-bold text-xs text-white">Trần Minh Hoàng</h4>
                    <p className="text-[10px] text-slate-400">AI Web App Engineer • Gemini API</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-500/20 text-blue-400 border border-blue-500/30">
                    89% Match
                  </span>
                  <span className="hidden sm:inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-300">
                    ĐÃ SÀNG LỌC
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT CARD: FOR CANDIDATES (Luminous Tech Glassmorphism Style) */}
          <div className="rounded-3xl bg-gradient-to-br from-blue-50/70 via-indigo-50/40 to-white text-slate-900 p-6 sm:p-8 shadow-xl border-2 border-blue-100 flex flex-col justify-between relative overflow-hidden group hover:border-blue-300 transition-all duration-300">
            {/* Subtle Inner Glow */}
            <div className="absolute top-0 right-0 w-80 h-80 bg-blue-400/10 rounded-full blur-3xl pointer-events-none" />

            <div>
              {/* Category Tag */}
              <div className="flex items-center gap-2 mb-3">
                <span className="text-[11px] font-mono font-bold tracking-wider text-blue-600 uppercase">
                  DÀNH CHO ỨNG VIÊN
                </span>
              </div>

              {/* Title */}
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                Tìm kiếm công việc{" "}
                <span className="text-blue-600">
                  đúng năng lực.
                </span>
              </h2>

              {/* Description */}
              <p className="mt-3 text-xs sm:text-sm text-slate-600 leading-relaxed max-w-md">
                Tự động so khớp CV với hàng ngàn tin tuyển dụng, bóc tách Skill Gap và luyện tập phỏng vấn giả lập thông minh trước khi nộp đơn.
              </p>

              {/* CTA Button */}
              <div className="mt-6 mb-8 flex flex-wrap items-center gap-3">
                <Link
                  href="/jobs"
                  className="inline-flex items-center gap-2 px-6 py-3 bg-[#0084FF] hover:bg-blue-600 text-white font-bold text-xs sm:text-sm rounded-xl shadow-lg shadow-blue-500/20 transition group-hover:translate-x-0.5"
                >
                  <span>Khám phá việc làm</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>

                <Link
                  href="/interview"
                  className="inline-flex items-center gap-2 px-4 py-3 bg-white hover:bg-blue-50 text-blue-700 font-bold text-xs sm:text-sm rounded-xl border border-blue-200 shadow-2xs transition"
                >
                  <span>Luyện phỏng vấn AI</span>
                </Link>
              </div>
            </div>

            {/* Embedded Live Jobs Matched Preview Widget */}
            <div className="bg-white rounded-2xl p-4 border border-blue-200/80 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between text-[10px] font-mono tracking-wider text-slate-500 uppercase mb-1">
                <span className="flex items-center gap-1.5 text-blue-600 font-bold">
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  GỢI Ý SO KHỚP VỚI CV • HÔM NAY
                </span>
                <span className="text-slate-400">ĐỘ PHÙ HỢP CAO</span>
              </div>

              {/* Job 1 */}
              <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-200/80 flex items-center justify-between gap-3 hover:bg-blue-50/50 transition">
                <div className="flex items-center gap-3">
                  <img
                    src="https://images.unsplash.com/photo-1549923746-c502d488b3ea?w=100&auto=format&fit=crop&q=80"
                    alt="Company"
                    className="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0"
                  />
                  <div>
                    <h4 className="font-bold text-xs text-slate-900 line-clamp-1">
                      Senior / Middle Frontend Engineer
                    </h4>
                    <p className="text-[10px] text-slate-500">TechNova • TP. HCM • 25 - 42 triệu</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200">
                    94% Match
                  </span>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-blue-100 text-blue-700">
                    NEW
                  </span>
                </div>
              </div>

              {/* Job 2 */}
              <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-200/80 flex items-center justify-between gap-3 hover:bg-blue-50/50 transition">
                <div className="flex items-center gap-3">
                  <img
                    src="https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=100&auto=format&fit=crop&q=80"
                    alt="Company"
                    className="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0"
                  />
                  <div>
                    <h4 className="font-bold text-xs text-slate-900 line-clamp-1">
                      AI Web Application Engineer (GenAI)
                    </h4>
                    <p className="text-[10px] text-slate-500">FPT Software • TP. HCM • 20 - 35 triệu</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-blue-800 border border-blue-200">
                    89% Match
                  </span>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-amber-100 text-amber-800">
                    HOT
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
