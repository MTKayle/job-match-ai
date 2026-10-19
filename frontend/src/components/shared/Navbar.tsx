"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import {
  Briefcase,
  FileText,
  MessageSquareCode,
  LayoutDashboard,
  Bell,
  Search,
  CheckCircle2,
  ChevronDown,
  Sparkles,
  Layers,
  Send,
  Building2,
  Menu,
  X,
  LogOut,
  LogIn,
  UserPlus,
  LayoutTemplate
} from "lucide-react";
import { JobMatchLogo } from "@/components/shared/Logo";
import { RealtimeSearch } from "@/components/shared/RealtimeSearch";

export function FlagVN({ className = "w-4 h-3" }: { className?: string }) {
  return (
    <svg className={`${className} rounded-xs shadow-2xs shrink-0 overflow-hidden inline-block`} viewBox="0 0 30 20" fill="none">
      <rect width="30" height="20" fill="#DA251D" />
      <polygon
        points="15,3.5 17.5,11.2 11.2,6.6 18.8,6.6 12.5,11.2"
        fill="#FFCD00"
      />
    </svg>
  );
}

export function FlagEN({ className = "w-4 h-3" }: { className?: string }) {
  return (
    <svg className={`${className} rounded-xs shadow-2xs shrink-0 overflow-hidden inline-block`} viewBox="0 0 60 40" fill="none">
      <rect width="60" height="40" fill="#012169" />
      <path d="M0,0 L60,40 M60,0 L0,40" stroke="#FFFFFF" strokeWidth="6" />
      <path d="M0,0 L60,40 M60,0 L0,40" stroke="#C8102E" strokeWidth="3.5" />
      <path d="M30,0 V40 M0,20 H60" stroke="#FFFFFF" strokeWidth="10" />
      <path d="M30,0 V40 M0,20 H60" stroke="#C8102E" strokeWidth="6" />
    </svg>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const {
    language,
    setLanguage,
    currentRole,
    candidate,
    recruiter,
    isAuthenticated,
    openAuthModal,
    logout
  } = useAppStore();
  const [showLangMenu, setShowLangMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isVi = language === "vi";

  interface NavItem {
    href: string;
    label: string;
    icon: any;
    badge?: string;
    badgeColor?: "red" | "emerald";
  }

  const candidateNav: NavItem[] = [
    { href: "/jobs", label: isVi ? "Việc làm" : "Jobs", icon: Briefcase },
    { href: "/cv/builder", label: isVi ? "Mẫu & Tạo CV" : "CV Builder", icon: LayoutTemplate, badge: "MOCK", badgeColor: "red" },
    { href: "/cv", label: isVi ? "Quản lý CV" : "My CVs", icon: FileText },
    { href: "/interview", label: isVi ? "Phỏng vấn AI" : "AI Interview", icon: MessageSquareCode, badge: "MOCK", badgeColor: "red" },
    { href: "/applications", label: isVi ? "Đã ứng tuyển" : "Applications", icon: Send },
  ];

  const recruiterNav: NavItem[] = [
    { href: "/recruiter/dashboard", label: isVi ? "Tổng quan" : "Dashboard", icon: LayoutDashboard },
    { href: "/recruiter/jobs", label: isVi ? "Tin tuyển dụng" : "Job Postings", icon: Briefcase },
    { href: "/recruiter/applicants", label: isVi ? "Xếp hạng ứng viên" : "Applicants Rank", icon: Layers, badge: isVi ? "So khớp AI" : "AI Match", badgeColor: "emerald" },
    { href: "/recruiter/jobs/new", label: isVi ? "Đăng tin mới" : "Post Job", icon: Building2 },
  ];

  const navLinks = currentRole === "candidate" ? candidateNav : recruiterNav;

  const mockNotifications = [
    {
      id: "n-1",
      title: isVi ? "Lời mời phỏng vấn từ TechNova Solutions" : "Interview invitation from TechNova Solutions",
      desc: isVi ? "Hồ sơ của bạn đạt 94% điểm so khớp. TechNova đã lên lịch phỏng vấn!" : "Your profile reached 94% Match Score. TechNova scheduled an interview!",
      time: isVi ? "10 phút trước" : "10 minutes ago",
      unread: true,
    },
    {
      id: "n-2",
      title: isVi ? "AI phân tích xong CV mới của bạn" : "AI completed analyzing your new CV",
      desc: isVi ? "Đã trích xuất 14 kỹ năng và sẵn sàng cho buổi phỏng vấn giả lập thông minh." : "Extracted 14 skills, ready for Adaptive Mock Interview.",
      time: isVi ? "2 giờ trước" : "2 hours ago",
      unread: false,
    },
  ];

  return (
    <header className="bg-[#F9FBFA]/90 backdrop-blur-md border-b border-emerald-950/5 sticky top-0 z-40 pt-2 sm:pt-2.5 pb-1">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 sm:h-[68px]">
          {/* Logo & Search Bar */}
          <div className="flex items-center gap-6">
            <Link href="/" className="hover:opacity-90 transition">
              <JobMatchLogo size="sm" variant="emerald" />
            </Link>

            {/* Realtime Live Search */}
            <div className="hidden xl:flex items-center">
              <RealtimeSearch className="w-64 xl:w-72" />
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="hidden md:flex items-center gap-0.5 lg:gap-1.5 pt-1">
            {navLinks.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex flex-col items-center justify-center px-2.5 lg:px-3 pt-2 pb-1.5 rounded-xl text-xs font-medium transition relative group ${
                    isActive
                      ? "text-[#009951] bg-emerald-50/90 font-bold"
                      : "text-slate-600 hover:text-emerald-900 hover:bg-emerald-50/50"
                  }`}
                >
                  <div className="relative flex items-center justify-center">
                    <Icon className={`w-5 h-5 mb-0.5 ${isActive ? "text-[#009951]" : "text-slate-500 group-hover:text-[#009951]"}`} />
                    {item.badge && (
                      <span className={`absolute -top-2 -right-4 px-1.5 py-0.5 text-white rounded-full text-[8.5px] font-black shadow-xs whitespace-nowrap leading-none tracking-tight pointer-events-none ${
                        item.badgeColor === "red" ? "bg-red-600 animate-pulse ring-2 ring-red-200" : "bg-[#009951]"
                      }`}>
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] lg:text-xs">{item.label}</span>
                  {isActive && (
                    <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-[#009951] rounded-full" />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right Actions: Language Switcher, Notifications & Profile */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Language Switcher with Flags */}
            <div className="relative">
              <button
                onClick={() => setShowLangMenu(!showLangMenu)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200/90 bg-white/80 hover:bg-emerald-50/60 hover:border-emerald-300 transition text-xs font-semibold text-slate-700 shadow-2xs cursor-pointer"
                title="Đổi ngôn ngữ / Change language"
              >
                {language === "vi" ? <FlagVN className="w-4 h-3" /> : <FlagEN className="w-4 h-3" />}
                <span className="text-[11px] font-bold tracking-wider">{language === "vi" ? "VI" : "EN"}</span>
                <ChevronDown className="w-3 h-3 text-slate-400" />
              </button>

              {showLangMenu && (
                <div className="absolute right-0 mt-2 w-40 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50 animate-in fade-in zoom-in-95">
                  <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                    Ngôn ngữ / Language
                  </div>
                  <button
                    onClick={() => {
                      setLanguage("vi");
                      setShowLangMenu(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold transition text-left cursor-pointer ${
                      language === "vi" ? "bg-emerald-50 text-[#009951]" : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <FlagVN className="w-4 h-3" />
                      <span>Tiếng Việt</span>
                    </div>
                    {language === "vi" && <CheckCircle2 className="w-3.5 h-3.5 text-[#009951]" />}
                  </button>

                  <button
                    onClick={() => {
                      setLanguage("en");
                      setShowLangMenu(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 text-xs font-semibold transition text-left cursor-pointer ${
                      language === "en" ? "bg-emerald-50 text-[#009951]" : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <FlagEN className="w-4 h-3" />
                      <span>English</span>
                    </div>
                    {language === "en" && <CheckCircle2 className="w-3.5 h-3.5 text-[#009951]" />}
                  </button>
                </div>
              )}
            </div>

            {/* Conditional: Authenticated or Unauthenticated */}
            {isAuthenticated ? (
              <>
                {/* Notification Bell */}
                <div className="relative">
                  <button
                    onClick={() => setShowNotifications(!showNotifications)}
                    className="p-2 text-slate-600 hover:text-[#009951] hover:bg-emerald-50/60 rounded-lg relative transition cursor-pointer"
                    title={isVi ? "Thông báo" : "Notifications"}
                  >
                    <Bell className="w-5 h-5" />
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#009951] rounded-full ring-2 ring-[#F9FBFA]" />
                  </button>

                  {showNotifications && (
                    <div className="absolute right-0 mt-2 w-[calc(100vw-32px)] sm:w-96 max-w-sm bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50 animate-in fade-in zoom-in-95">
                      <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-xs sm:text-sm text-slate-900">
                            {isVi ? "Thông báo mới" : "Notifications"}
                          </span>
                          <span className="px-1.5 py-0.5 bg-red-600 text-white rounded-full text-[9px] font-black tracking-wider uppercase animate-pulse">
                            MOCK
                          </span>
                        </div>
                        <span className="text-[11px] text-[#009951] font-semibold hover:underline cursor-pointer">
                          {isVi ? "Đánh dấu đã đọc" : "Mark all read"}
                        </span>
                      </div>
                      <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                        {mockNotifications.map((n) => (
                          <div
                            key={n.id}
                            className={`p-3.5 hover:bg-emerald-50/30 transition cursor-pointer flex gap-3 ${
                              n.unread ? "bg-emerald-50/50" : ""
                            }`}
                          >
                            <div className="mt-0.5">
                              <CheckCircle2 className="w-4 h-4 text-[#009951]" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold text-slate-900 truncate">{n.title}</p>
                              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed line-clamp-2">{n.desc}</p>
                              <span className="text-[10px] text-slate-400 mt-1 block">{n.time}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* User Profile */}
                <div className="relative">
                  <button
                    onClick={() => setShowUserMenu(!showUserMenu)}
                    className="flex items-center gap-2 pl-2 pr-1 py-1 rounded-lg hover:bg-emerald-50/60 transition cursor-pointer"
                  >
                    <img
                      src={currentRole === "candidate" ? candidate.avatar : recruiter.avatar}
                      alt="Avatar"
                      className="w-8 h-8 rounded-full object-cover border border-slate-300 shrink-0"
                    />
                    <div className="hidden sm:flex flex-col text-left">
                      <span className="text-xs font-semibold text-slate-800">
                        {currentRole === "candidate" ? candidate.name : recruiter.name}
                      </span>
                      <span className="text-[10px] text-slate-500 font-medium">
                        {currentRole === "candidate" ? "Ứng viên TDTU" : recruiter.companyName}
                      </span>
                    </div>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  </button>

                  {showUserMenu && (
                    <div className="absolute right-0 mt-2 w-[calc(100vw-32px)] sm:w-64 max-w-xs bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50 animate-in fade-in zoom-in-95">
                      <div className="px-4 py-2.5 border-b border-slate-100">
                        <p className="text-sm font-semibold text-slate-900">
                          {currentRole === "candidate" ? candidate.name : recruiter.name}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {currentRole === "candidate" ? candidate.email : recruiter.email}
                        </p>
                        <span className="inline-block mt-1.5 px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-semibold rounded">
                          {currentRole === "candidate"
                            ? isVi
                              ? "Tài khoản Ứng viên"
                              : "Candidate Account"
                            : isVi
                            ? "Tài khoản Tuyển dụng"
                            : "Recruiter Account"}
                        </span>
                      </div>

                      <div className="py-1 text-xs">
                        <Link
                          href={currentRole === "candidate" ? "/cv" : "/recruiter/dashboard"}
                          className="block px-4 py-2 text-slate-700 hover:bg-emerald-50 hover:text-emerald-900"
                          onClick={() => setShowUserMenu(false)}
                        >
                          {currentRole === "candidate"
                            ? isVi
                              ? "Hồ sơ & CV của tôi"
                              : "My Profile & CVs"
                            : isVi
                            ? "Bảng điều khiển tuyển dụng"
                            : "Recruiter Dashboard"}
                        </Link>
                        <Link
                          href="/interview"
                          className="block px-4 py-2 text-slate-700 hover:bg-emerald-50 hover:text-emerald-900"
                          onClick={() => setShowUserMenu(false)}
                        >
                          {isVi ? "Giả lập phỏng vấn AI" : "AI Adaptive Interview"}
                        </Link>

                        <div className="border-t border-slate-100 mt-1 pt-1">
                          <button
                            onClick={() => {
                              const { setRole } = useAppStore.getState();
                              setRole(currentRole === "candidate" ? "recruiter" : "candidate");
                              setShowUserMenu(false);
                            }}
                            className="w-full text-left px-4 py-2 text-[#009951] hover:bg-emerald-50 font-semibold flex items-center justify-between cursor-pointer"
                          >
                            <span>
                              {currentRole === "candidate"
                                ? isVi
                                  ? "Chuyển sang Nhà tuyển dụng"
                                  : "Switch to Recruiter"
                                : isVi
                                ? "Chuyển sang Ứng viên"
                                : "Switch to Candidate"}
                            </span>
                            <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-bold">
                              {isVi ? "Đổi vai trò" : "Switch"}
                            </span>
                          </button>

                          {/* Prominent Log Out Button */}
                          <button
                            onClick={() => {
                              logout();
                              setShowUserMenu(false);
                            }}
                            className="w-full text-left px-4 py-2 text-red-600 hover:bg-red-50 font-semibold flex items-center gap-2 cursor-pointer transition"
                          >
                            <LogOut className="w-4 h-4 text-red-500" />
                            <span>{isVi ? "Đăng xuất" : "Log out"}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : (
              /* Unauthenticated CTAs */
              <div className="flex items-center gap-2">
                <button
                  onClick={() => openAuthModal("login")}
                  className="px-3 py-1.5 text-xs font-bold text-slate-700 hover:text-[#009951] hover:bg-emerald-50/80 rounded-xl transition cursor-pointer flex items-center gap-1.5"
                >
                  <LogIn className="w-3.5 h-3.5 text-[#009951]" />
                  <span>{isVi ? "Đăng nhập" : "Sign In"}</span>
                </button>
                <button
                  onClick={() => openAuthModal("register")}
                  className="px-3.5 py-1.5 text-xs font-bold text-white bg-[#009951] hover:bg-[#008043] rounded-xl shadow-xs hover:shadow-md transition cursor-pointer flex items-center gap-1.5"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{isVi ? "Đăng ký" : "Register"}</span>
                </button>
              </div>
            )}

            {/* Mobile Menu Trigger */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 text-slate-600 hover:bg-emerald-50/60 rounded-lg cursor-pointer"
              aria-label="Toggle Mobile Menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Enhanced Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden py-4 border-t border-slate-200/80 flex flex-col gap-3 animate-in slide-in-from-top-2 duration-200">
            {/* User Profile Bar on Mobile or Sign In / Sign Up CTAs */}
            {isAuthenticated ? (
              <div className="flex items-center justify-between p-3 bg-white rounded-2xl border border-slate-200/80 shadow-2xs">
                <div className="flex items-center gap-2.5">
                  <img
                    src={currentRole === "candidate" ? candidate.avatar : recruiter.avatar}
                    alt="Avatar"
                    className="w-9 h-9 rounded-full object-cover border border-emerald-300"
                  />
                  <div>
                    <p className="text-xs font-bold text-slate-900 leading-none">
                      {currentRole === "candidate" ? candidate.name : recruiter.name}
                    </p>
                    <p className="text-[10px] text-slate-500 mt-1">
                      {currentRole === "candidate" ? "Ứng viên TDTU" : recruiter.companyName}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    const { setRole } = useAppStore.getState();
                    setRole(currentRole === "candidate" ? "recruiter" : "candidate");
                  }}
                  className="px-2.5 py-1 text-[10px] font-bold text-[#009951] bg-emerald-50 border border-emerald-200 rounded-lg cursor-pointer hover:bg-emerald-100 transition"
                >
                  {currentRole === "candidate"
                    ? isVi
                      ? "Sang NTD"
                      : "Recruiter"
                    : isVi
                    ? "Sang Ứng viên"
                    : "Candidate"}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 p-1">
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openAuthModal("login");
                  }}
                  className="py-2.5 px-3 bg-white border border-slate-200 text-slate-700 text-xs font-bold rounded-xl shadow-2xs hover:bg-emerald-50 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5 text-[#009951]" />
                  <span>{isVi ? "Đăng nhập" : "Sign In"}</span>
                </button>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openAuthModal("register");
                  }}
                  className="py-2.5 px-3 bg-[#009951] text-white text-xs font-bold rounded-xl shadow-xs hover:bg-[#008043] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{isVi ? "Đăng ký" : "Register"}</span>
                </button>
              </div>
            )}

            {/* Mobile Realtime Live Search */}
            <div className="w-full">
              <RealtimeSearch
                isMobile
                onSelect={() => setMobileMenuOpen(false)}
                className="w-full"
              />
            </div>

            {/* Navigation Links */}
            <div className="flex flex-col gap-1 pt-1">
              {navLinks.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition ${
                      isActive
                        ? "text-[#009951] bg-emerald-50 font-bold border border-emerald-200/60"
                        : "text-slate-700 hover:bg-emerald-50/40"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Icon className={`w-4 h-4 ${isActive ? "text-[#009951]" : "text-slate-500"}`} />
                      <span>{item.label}</span>
                    </div>
                    {item.badge && (
                      <span className={`px-2 py-0.5 text-[10px] font-extrabold rounded-full ${
                        item.badgeColor === "red"
                          ? "bg-red-600 text-white animate-pulse"
                          : "bg-emerald-100 text-[#009951]"
                      }`}>
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>

            {/* Mobile Language Switcher */}
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between px-2 text-xs">
              <span className="text-slate-500 font-medium">Ngôn ngữ / Language:</span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setLanguage("vi")}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-bold transition cursor-pointer ${
                    language === "vi"
                      ? "bg-emerald-50 text-[#009951] border-emerald-300"
                      : "bg-white text-slate-600 border-slate-200"
                  }`}
                >
                  <FlagVN className="w-3.5 h-2.5" />
                  <span>VI</span>
                </button>
                <button
                  onClick={() => setLanguage("en")}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-bold transition cursor-pointer ${
                    language === "en"
                      ? "bg-emerald-50 text-[#009951] border-emerald-300"
                      : "bg-white text-slate-600 border-slate-200"
                  }`}
                >
                  <FlagEN className="w-3.5 h-2.5" />
                  <span>EN</span>
                </button>
              </div>
            </div>

            {/* Mobile Logout Button */}
            {isAuthenticated && (
              <div className="pt-2 border-t border-slate-100">
                <button
                  onClick={() => {
                    logout();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 rounded-xl transition cursor-pointer"
                >
                  <LogOut className="w-4 h-4 text-red-500" />
                  <span>{isVi ? "Đăng xuất tài khoản" : "Log out"}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
