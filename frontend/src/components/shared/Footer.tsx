"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { JobMatchLogo } from "@/components/shared/Logo";

export function Footer() {
  const pathname = usePathname();
  if (pathname?.startsWith("/admin")) {
    return null;
  }

  return (
    <footer className="bg-white border-t border-slate-100 mt-auto pt-12 pb-10 text-slate-700">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Main Row: Logo - Nav Links - Social Icons (Dribbble Style) */}
        <div className="flex flex-col lg:flex-row items-center justify-between gap-8">
          {/* Logo on Left */}
          <Link href="/" className="shrink-0 hover:opacity-90 transition">
            <JobMatchLogo size="sm" variant="monochrome" />
          </Link>

          {/* Inline Navigation Links */}
          <nav className="flex flex-wrap items-center justify-center gap-x-6 sm:gap-x-8 gap-y-2.5 text-xs sm:text-sm font-semibold text-zinc-800">
            <Link href="/jobs" className="hover:text-zinc-950 transition-colors">
              Dành cho Ứng viên
            </Link>
            <Link href="/recruiter/dashboard" className="hover:text-zinc-950 transition-colors">
              Nhà tuyển dụng
            </Link>
            <Link href="/interview" className="hover:text-zinc-950 transition-colors">
              Phỏng vấn thông minh
            </Link>
            <Link href="/cv" className="hover:text-zinc-950 transition-colors">
              Quản lý CV
            </Link>
            <Link href="/jobs" className="hover:text-zinc-950 transition-colors">
              Việc làm nổi bật
            </Link>
            <Link href="/" className="hover:text-zinc-950 transition-colors">
              Về JobMatch
            </Link>
            <Link href="/" className="hover:text-zinc-950 transition-colors">
              Hỗ trợ
            </Link>
          </nav>

          {/* Social Icons on Right */}
          <div className="flex items-center gap-4 text-slate-800 shrink-0">
            {/* X (formerly Twitter) */}
            <a
              href="#"
              className="hover:text-zinc-950 transition-colors p-1"
              title="X (Twitter)"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </svg>
            </a>

            {/* Facebook */}
            <a
              href="#"
              className="hover:text-zinc-950 transition-colors p-1"
              title="Facebook"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
              </svg>
            </a>

            {/* Instagram */}
            <a
              href="#"
              className="hover:text-zinc-950 transition-colors p-1"
              title="Instagram"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
              </svg>
            </a>

            {/* Pinterest / Community */}
            <a
              href="#"
              className="hover:text-zinc-950 transition-colors p-1"
              title="Pinterest"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 0a12 12 0 0 0-4.37 23.17c-.07-.98-.13-2.49.03-3.56l1.07-4.52s-.27-.54-.27-1.34c0-1.26.73-2.2 1.64-2.2.77 0 1.15.58 1.15 1.28 0 .78-.5 1.94-.75 3.02-.21.9.45 1.63 1.34 1.63 1.61 0 2.85-1.7 2.85-4.15 0-2.17-1.56-3.69-3.79-3.69-2.58 0-4.09 1.94-4.09 3.93 0 .78.3 1.62.68 2.07.07.09.08.17.06.27-.07.3-.23.95-.26 1.09-.04.18-.15.22-.34.13-1.27-.59-2.06-2.44-2.06-3.93 0-3.2 2.33-6.14 6.71-6.14 3.52 0 6.26 2.51 6.26 5.86 0 3.5-2.2 6.32-5.26 6.32-1.03 0-2-.53-2.33-1.16l-.63 2.42c-.23.88-.85 1.98-1.27 2.66A12 12 0 1 0 12 0z" />
              </svg>
            </a>
          </div>
        </div>

        {/* Bottom Sub-row: Legal & Academic Project Attribution (Dribbble Style) */}
        <div className="flex flex-col sm:flex-row items-center justify-between pt-6 border-t border-slate-100 text-xs text-slate-400 gap-4">
          {/* Left: Copyright & Legal */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span>© 2026 JobMatch</span>
            <Link href="#" className="hover:text-slate-600 transition">
              Điều khoản
            </Link>
            <Link href="#" className="hover:text-slate-600 transition">
              Bảo mật
            </Link>
            <Link href="#" className="hover:text-slate-600 transition">
              Cookies
            </Link>
          </div>

          {/* Right: Academic Project Info */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-400 text-[11px]">
            <span>Đề tài ĐA144</span>
            <span>•</span>
            <span>GVHD: <strong className="text-slate-600">ThS. Mai Văn Mạnh</strong></span>
            <span>•</span>
            <span>Nhóm T&T Tech: <strong className="text-slate-600">Lê Quang Thành & Lương Minh Tân</strong></span>
            <span>•</span>
            <span>ĐH Tôn Đức Thắng (TDTU)</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
