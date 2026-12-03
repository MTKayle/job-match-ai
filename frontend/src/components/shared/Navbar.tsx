"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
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
  LayoutTemplate,
  Bookmark,
  Star,
  Box,
  DraftingCompass,
  PenTool,
  FileUp,
  FileEdit,
  TrendingUp,
  Code2,
  Calculator,
  Megaphone,
  UserCog,
  ShieldCheck,
  History,
  Crown,
  Plus,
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
  const router = useRouter();
  const {
    language,
    setLanguage,
    currentRole,
    candidate,
    recruiter,
    admin,
    isAuthenticated,
    openAuthModal,
    logout,
    notifications,
    markAllNotificationsRead,
    markNotificationRead,
    syncNotifications,
    subscription,
    syncSubscription,
  } = useAppStore();
  const [showLangMenu, setShowLangMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [failedNavAvatar, setFailedNavAvatar] = useState<string | null>(null);
  const currentAvatarRaw = currentRole === "admin" ? admin?.avatar : currentRole === "candidate" ? candidate.avatar : recruiter.avatar;
  const currentUserName = (currentRole === "admin" ? admin?.name : currentRole === "candidate" ? candidate.name : recruiter.name) || "User";
  const normalizedAvatar =
    currentAvatarRaw && currentAvatarRaw.trim() && !currentAvatarRaw.includes("ui-avatars.com")
      ? currentAvatarRaw.trim()
      : "";
  const canShowNavAvatar = Boolean(normalizedAvatar && normalizedAvatar !== failedNavAvatar);
  const userInitials = currentUserName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "U";

  useEffect(() => {
    if (!isAuthenticated) return;
    syncNotifications().catch(() => {});
    syncSubscription().catch(() => {});
    const interval = setInterval(() => {
      syncNotifications().catch(() => {});
    }, 20000);
    return () => clearInterval(interval);
  }, [currentRole, isAuthenticated, syncNotifications, syncSubscription]);

  const isVi = language === "vi";

  interface NavItem {
    href: string;
    label: string;
    icon: any;
    badge?: string;
    badgeColor?: "red" | "emerald";
    hasDropdown?: boolean;
    dropdownKey?: "jobs" | "cv" | "interview";
  }

  const guestNav: NavItem[] = [
    { href: "/jobs", label: isVi ? "Việc làm" : "Jobs", icon: Briefcase, hasDropdown: true, dropdownKey: "jobs" },
    { href: "/cv/builder", label: isVi ? "Tạo CV" : "Create CV", icon: LayoutTemplate, hasDropdown: true, dropdownKey: "cv" },
    { href: "/interview", label: isVi ? "Phỏng vấn AI" : "AI Interview", icon: MessageSquareCode, hasDropdown: true, dropdownKey: "interview" },
    { href: "/pricing", label: isVi ? "Bảng giá" : "Pricing", icon: Crown },
  ];

  const candidateNav: NavItem[] = [
    { href: "/jobs", label: isVi ? "Việc làm" : "Jobs", icon: Briefcase, hasDropdown: true, dropdownKey: "jobs" },
    { href: "/cv/builder", label: isVi ? "Hồ sơ & CV" : "CV Studio", icon: LayoutTemplate, hasDropdown: true, dropdownKey: "cv" },
    { href: "/interview", label: isVi ? "Phỏng vấn AI" : "AI Interview", icon: MessageSquareCode, hasDropdown: true, dropdownKey: "interview" },
    { href: "/applications", label: isVi ? "Đã ứng tuyển" : "Applications", icon: Send },
  ];

  const recruiterNav: NavItem[] = [
    { href: "/recruiter/dashboard", label: isVi ? "Tổng quan" : "Dashboard", icon: LayoutDashboard },
    { href: "/recruiter/jobs", label: isVi ? "Tin tuyển dụng" : "Jobs", icon: Briefcase },
    { href: "/recruiter/applicants", label: isVi ? "Ứng viên" : "Candidates", icon: Layers, badge: "AI", badgeColor: "emerald" },
    { href: "/recruiter/company", label: isVi ? "Công ty" : "Company", icon: Building2 },
  ];

  const adminNav: NavItem[] = [
    { href: "/admin", label: isVi ? "Quản trị Hệ thống" : "Admin Console", icon: ShieldCheck, badge: "Admin", badgeColor: "red" },
    { href: "/jobs", label: isVi ? "Trang Việc làm" : "Public Jobs", icon: Briefcase },
  ];

  const navLinks = !isAuthenticated
    ? guestNav
    : currentRole === "admin"
    ? adminNav
    : currentRole === "candidate"
    ? candidateNav
    : recruiterNav;

  // Dropdown hover & magnetic sliding pill state
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const navContainerRef = useRef<HTMLElement | null>(null);
  const [navPill, setNavPill] = useState<{ left: number; width: number; opacity: number }>({
    left: 0,
    width: 0,
    opacity: 0,
  });

  const handleTabMouseEnter = (e: React.MouseEvent<HTMLDivElement>, item: NavItem) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);

    // Compute magnetic pill coordinates relative to nav container
    if (navContainerRef.current) {
      const navRect = navContainerRef.current.getBoundingClientRect();
      const itemRect = e.currentTarget.getBoundingClientRect();
      setNavPill({
        left: itemRect.left - navRect.left,
        width: itemRect.width,
        opacity: 1,
      });
    }

    if (item.hasDropdown && item.dropdownKey) {
      setActiveDropdown(item.dropdownKey);
    } else {
      timeoutRef.current = setTimeout(() => {
        setActiveDropdown(null);
      }, 100);
    }
  };

  const handleNavContainerLeave = () => {
    setNavPill((prev) => ({ ...prev, opacity: 0 }));
    timeoutRef.current = setTimeout(() => {
      setActiveDropdown(null);
    }, 220);
  };

  useEffect(() => {
    setActiveDropdown(null);
    setNavPill((prev) => ({ ...prev, opacity: 0 }));
  }, [pathname]);

  useEffect(() => {
    if (!activeDropdown) {
      setNavPill((prev) => ({ ...prev, opacity: 0 }));
    }
  }, [activeDropdown]);

  useEffect(() => {
    const handleGlobalClick = (e: MouseEvent) => {
      const header = document.querySelector("header");
      if (header && !header.contains(e.target as Node)) {
        setActiveDropdown(null);
        setShowLangMenu(false);
        setShowNotifications(false);
        setShowUserMenu(false);
      }
    };
    document.addEventListener("click", handleGlobalClick);
    return () => document.removeEventListener("click", handleGlobalClick);
  }, []);

  const isItemActive = (href: string) => {
    if (pathname === href) return true;
    if (href !== "/" && pathname.startsWith(href + "/")) {
      const hasMoreSpecificMatch = navLinks.some(
        (other) =>
          other.href !== href &&
          other.href.startsWith(href + "/") &&
          (pathname === other.href || pathname.startsWith(other.href + "/"))
      );
      return !hasMoreSpecificMatch;
    }
    return false;
  };

  const roleNotifications = notifications.filter(
    (n) => n.recipientRole === currentRole || n.recipientRole === "all"
  );
  const unreadCount = roleNotifications.filter((n) => n.unread).length;

  return (
    <header
      className="bg-white/95 backdrop-blur-md border-b border-zinc-200 sticky top-0 z-40"
      onMouseLeave={handleNavContainerLeave}
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-3">
          {/* Logo & Search Bar */}
          <div className="flex items-center gap-3 lg:gap-4 shrink-0">
            <Link href="/" className="hover:opacity-90 transition shrink-0">
              <JobMatchLogo size="sm" variant="emerald" />
            </Link>

            {/* Realtime Live Search on desktop screens */}
            <div className="hidden xl:flex items-center">
              <RealtimeSearch className="w-56 2xl:w-64 transition-all duration-200" />
            </div>
          </div>

          {/* Navigation Links - Clean Horizontal Bar with Magnetic Sliding Pill */}
          <nav
            ref={navContainerRef}
            onMouseLeave={() => {
              if (!activeDropdown) {
                setNavPill((prev) => ({ ...prev, opacity: 0 }));
              }
            }}
            className="hidden md:flex items-center h-full gap-1 shrink-0 relative py-1"
          >
            {/* Magnetic Sliding Hover Pill */}
            <div
              className="absolute h-9 rounded-xl bg-emerald-50/75 border border-emerald-200/80 pointer-events-none transition-all duration-250 ease-[cubic-bezier(0.23,1,0.32,1)] shadow-2xs z-0"
              style={{
                left: `${navPill.left}px`,
                width: `${navPill.width}px`,
                opacity: navPill.opacity,
                top: "calc(50% - 18px)",
              }}
            />

            {navLinks.map((item) => {
              const isActive = isItemActive(item.href);
              const isDropdownOpen = item.hasDropdown && activeDropdown === item.dropdownKey;

              return (
                <div
                  key={item.href}
                  className="relative h-full flex items-center z-10"
                  onMouseEnter={(e) => handleTabMouseEnter(e, item)}
                >
                  <Link
                    href={item.hasDropdown ? "#" : item.href}
                    onClick={(e) => {
                      if (item.hasDropdown && item.dropdownKey) {
                        e.preventDefault();
                        setActiveDropdown(activeDropdown === item.dropdownKey ? null : item.dropdownKey);
                      } else {
                        setActiveDropdown(null);
                      }
                    }}
                    className={`relative z-10 flex items-center gap-1 px-3 py-2 rounded-xl text-[13px] font-medium transition-colors duration-200 group shrink-0 ${
                      isActive || isDropdownOpen
                        ? "text-[#00875a] font-bold"
                        : "text-zinc-600 hover:text-[#00875a]"
                    }`}
                  >
                    <span className="whitespace-nowrap">{item.label}</span>
                    {item.badge && (
                      <span
                        className={`text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-md uppercase tracking-wider shrink-0 border ${
                          item.badgeColor === "emerald"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200/90"
                            : "bg-rose-50 text-rose-700 border-rose-200/90"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                    {item.hasDropdown && (
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] shrink-0 ${
                          isDropdownOpen ? "rotate-180 text-[#00875a]" : "text-zinc-400 group-hover:text-[#00875a]"
                        }`}
                      />
                    )}

                    {/* Active tab bottom indicator */}
                    {isActive && (
                      <span className="absolute bottom-0 left-3 right-3 h-[2px] bg-[#009951] rounded-full" />
                    )}
                  </Link>

                  {/* Dropdown for 'Tạo CV' - TopCV 2-Column Exact Replication */}
                  {item.dropdownKey === "cv" && isDropdownOpen && currentRole === "candidate" && (
                    <div
                      onMouseEnter={() => {
                        if (timeoutRef.current) clearTimeout(timeoutRef.current);
                      }}
                      className="absolute left-0 top-full pt-2 z-50 animate-dropdown-enter"
                    >
                      {/* Invisible hover bridge to prevent cursor gap drop */}
                      <div className="absolute -top-3 left-0 right-0 h-4" />

                      {/* Top arrow pointer notch */}
                      <div className="absolute top-1 left-8 w-2.5 h-2.5 bg-white border-t border-l border-slate-200/90 rotate-45 z-20 shadow-2xs" />

                      {/* Dropdown Card */}
                      <div className="w-[590px] bg-white/98 backdrop-blur-xl rounded-2xl border border-slate-200/90 shadow-2xl p-5 relative z-10 grid grid-cols-12 gap-5">
                        {/* Left Column (7 cols): Styles & Job Roles */}
                        <div className="col-span-7 pr-3 space-y-4">
                          {/* 1. Mẫu CV theo style */}
                          <div>
                            <Link
                              href="/cv/builder"
                              onClick={() => setActiveDropdown(null)}
                              className="group inline-flex items-center gap-1.5 text-[13px] font-bold text-[#00b14f] hover:text-[#009643] transition mb-2"
                            >
                              <span>{isVi ? "Mẫu CV theo style" : "CV Templates by Style"}</span>
                              <span className="text-sm font-semibold transition-transform group-hover:translate-x-0.5">→</span>
                            </Link>
                            <div className="space-y-0.5">
                              {[
                                { label: isVi ? "Mẫu CV Đơn giản" : "Simple CV Template", icon: Box, style: "simple" },
                                { label: isVi ? "Mẫu CV Ấn tượng" : "Impressive CV Template", icon: DraftingCompass, style: "impressive" },
                                { label: isVi ? "Mẫu CV Chuyên nghiệp" : "Professional CV Template", icon: Star, style: "professional" },
                                { label: isVi ? "Mẫu CV Harvard" : "Harvard CV Template", icon: PenTool, style: "harvard" },
                              ].map((styleItem) => {
                                const StyleIcon = styleItem.icon;
                                return (
                                  <Link
                                    key={styleItem.style}
                                    href={`/cv/builder?style=${styleItem.style}`}
                                    onClick={() => setActiveDropdown(null)}
                                    className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-xs font-medium text-zinc-700 hover:text-zinc-950 hover:bg-zinc-100 transition group"
                                  >
                                    <StyleIcon className="w-4 h-4 text-zinc-500 group-hover:text-zinc-950 shrink-0" />
                                    <span>{styleItem.label}</span>
                                  </Link>
                                );
                              })}
                            </div>
                          </div>

                          {/* 2. Mẫu CV theo vị trí ứng tuyển */}
                          <div className="pt-3 border-t border-zinc-100">
                            <Link
                              href="/cv/builder"
                              onClick={() => setActiveDropdown(null)}
                              className="group inline-flex items-center gap-1.5 text-[13px] font-bold text-zinc-950 hover:text-zinc-600 transition mb-2"
                            >
                              <span>{isVi ? "Mẫu CV theo vị trí ứng tuyển" : "CV Templates by Role"}</span>
                              <span className="text-sm font-semibold transition-transform group-hover:translate-x-0.5">→</span>
                            </Link>
                            <div className="space-y-0.5">
                              {[
                                { label: isVi ? "Nhân viên kinh doanh" : "Sales Executive", role: "sales", icon: TrendingUp },
                                { label: isVi ? "Lập trình viên" : "Software Developer", role: "developer", icon: Code2 },
                                { label: isVi ? "Nhân viên kế toán" : "Accountant", role: "accountant", icon: Calculator },
                                { label: isVi ? "Chuyên viên marketing" : "Marketing Specialist", role: "marketing", icon: Megaphone },
                              ].map((roleItem) => {
                                const RoleIcon = roleItem.icon;
                                return (
                                  <Link
                                    key={roleItem.role}
                                    href={`/cv/builder?role=${roleItem.role}`}
                                    onClick={() => setActiveDropdown(null)}
                                    className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-xs font-medium text-zinc-700 hover:text-zinc-950 hover:bg-zinc-100 transition group"
                                  >
                                    <RoleIcon className="w-4 h-4 text-zinc-500 group-hover:text-zinc-950 shrink-0" />
                                    <span>{roleItem.label}</span>
                                  </Link>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        {/* Right Column (5 cols): Actions & Guides */}
                        <div className="col-span-5 pl-4 border-l border-zinc-100 flex flex-col justify-between py-0.5">
                          <div className="space-y-1.5">
                            {/* 1. Quản lý CV */}
                            <Link
                              href="/cv"
                              onClick={() => setActiveDropdown(null)}
                              className="flex items-center gap-3 p-1.5 rounded-xl text-xs font-semibold text-zinc-900 hover:text-[#00875a] hover:bg-emerald-50/70 transition group"
                            >
                              <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200/80 flex items-center justify-center shrink-0 group-hover:bg-emerald-100 transition">
                                <div className="relative flex items-center justify-center">
                                  <FileText className="w-4 h-4 text-[#00875a]" />
                                  <span className="absolute -bottom-1 -right-1 text-[7px] font-black bg-[#009951] text-white rounded-xs px-0.5 leading-none">CV</span>
                                </div>
                              </div>
                              <span>{isVi ? "Quản lý CV" : "Manage CVs"}</span>
                            </Link>

                            {/* 2. Tải CV lên */}
                            <Link
                              href="/cv?action=upload"
                              onClick={() => setActiveDropdown(null)}
                              className="flex items-center gap-3 p-1.5 rounded-xl text-xs font-semibold text-zinc-900 hover:text-zinc-950 hover:bg-zinc-100 transition group"
                            >
                              <div className="w-8 h-8 rounded-lg bg-zinc-100 border border-zinc-200 flex items-center justify-center shrink-0 group-hover:bg-zinc-200 transition">
                                <FileUp className="w-4 h-4 text-zinc-700" />
                              </div>
                              <span>{isVi ? "Tải CV lên" : "Upload CV"}</span>
                            </Link>

                            {/* 3. Tạo CV mới */}
                            <Link
                              href="/cv/builder"
                              onClick={() => setActiveDropdown(null)}
                              className="flex items-center gap-3 p-1.5 rounded-xl text-xs font-semibold text-zinc-900 hover:text-zinc-950 hover:bg-zinc-100 transition group"
                            >
                              <div className="w-8 h-8 rounded-lg bg-zinc-950 text-white flex items-center justify-center shrink-0 shadow-xs group-hover:bg-zinc-800 transition">
                                <FileEdit className="w-4 h-4 text-white" />
                              </div>
                              <span>{isVi ? "Trình tạo CV chuẩn ATS" : "ATS CV Builder"}</span>
                            </Link>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Dropdown for 'Phỏng vấn AI' */}
                  {item.dropdownKey === "interview" && isDropdownOpen && currentRole === "candidate" && (
                    <div
                      onMouseEnter={() => {
                        if (timeoutRef.current) clearTimeout(timeoutRef.current);
                      }}
                      className="absolute left-0 top-full pt-2 z-50 animate-dropdown-enter"
                    >
                      {/* Invisible hover bridge */}
                      <div className="absolute -top-3 left-0 right-0 h-4" />
                      <div className="absolute top-1 left-8 w-2.5 h-2.5 bg-white border-t border-l border-zinc-200 rotate-45 z-20 shadow-xs" />
                      <div className="w-96 bg-white/98 backdrop-blur-xl border border-zinc-200 shadow-xl rounded-xl p-4 relative z-10 space-y-1.5 text-xs">
                        <Link
                          href="/interview"
                          onClick={() => setTimeout(() => setActiveDropdown(null), 50)}
                          className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-zinc-100 transition-colors group"
                        >
                          <div className="p-2 bg-zinc-100 text-zinc-900 rounded-lg shrink-0 mt-0.5">
                            <MessageSquareCode className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <p className="font-bold text-zinc-950 group-hover:text-zinc-700">Giả lập Phỏng vấn AI</p>
                              <span className="px-1.5 py-0.2 bg-zinc-100 text-zinc-900 border border-zinc-200 text-[9px] font-mono font-medium rounded">AI</span>
                            </div>
                            <p className="text-[11px] text-zinc-500 mt-0.5">Phỏng vấn thoại & bộ câu hỏi thích ứng theo hồ sơ</p>
                          </div>
                        </Link>
                        <Link
                          href="/interview/new"
                          onClick={() => setTimeout(() => setActiveDropdown(null), 50)}
                          className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-zinc-100 transition-colors group"
                        >
                          <div className="p-2 bg-zinc-100 text-zinc-900 rounded-lg shrink-0 mt-0.5">
                            <Sparkles className="w-4 h-4 text-zinc-700" />
                          </div>
                          <div>
                            <p className="font-bold text-zinc-950 group-hover:text-zinc-700">Luyện phỏng vấn theo Job</p>
                            <p className="text-[11px] text-zinc-500 mt-0.5">Sinh câu hỏi bám sát tiêu chí tuyển dụng của từng vị trí</p>
                          </div>
                        </Link>
                        <Link
                          href="/interview/history"
                          onClick={() => setTimeout(() => setActiveDropdown(null), 50)}
                          className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-zinc-100 transition-colors group border-t border-zinc-100/80 pt-2"
                        >
                          <div className="p-2 bg-zinc-100 text-zinc-900 rounded-lg shrink-0 mt-0.5">
                            <History className="w-4 h-4 text-zinc-700" />
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <p className="font-bold text-zinc-950 group-hover:text-zinc-700">Lịch sử phỏng vấn</p>
                            </div>
                            <p className="text-[11px] text-zinc-500 mt-0.5">Xem lại danh sách phỏng vấn, điểm số & báo cáo đánh giá</p>
                          </div>
                        </Link>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Right Actions: Streamlined Utility Cluster */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Language Switcher on bar only when guest */}
            {!isAuthenticated && (
              <div className="relative">
                <button
                  onClick={() => {
                    setActiveDropdown(null);
                    setShowNotifications(false);
                    setShowUserMenu(false);
                    setShowLangMenu((prev) => !prev);
                  }}
                  className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg hover:bg-zinc-100 transition text-xs font-semibold text-zinc-600 hover:text-zinc-950 cursor-pointer"
                  title="Đổi ngôn ngữ / Change language"
                >
                  {language === "vi" ? <FlagVN className="w-4 h-3" /> : <FlagEN className="w-4 h-3" />}
                  <span className="text-[11px] font-bold tracking-wider">{language === "vi" ? "VI" : "EN"}</span>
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
                      className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium transition text-left cursor-pointer ${
                        language === "vi" ? "bg-zinc-100 text-zinc-950 font-bold" : "text-zinc-700 hover:bg-zinc-50"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <FlagVN className="w-4 h-3" />
                        <span>Tiếng Việt</span>
                      </div>
                      {language === "vi" && <CheckCircle2 className="w-3.5 h-3.5 text-zinc-950" />}
                    </button>

                    <button
                      onClick={() => {
                        setLanguage("en");
                        setShowLangMenu(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium transition text-left cursor-pointer ${
                        language === "en" ? "bg-zinc-100 text-zinc-950 font-bold" : "text-zinc-700 hover:bg-zinc-50"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <FlagEN className="w-4 h-3" />
                        <span>English</span>
                      </div>
                      {language === "en" && <CheckCircle2 className="w-3.5 h-3.5 text-zinc-950" />}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Conditional: Authenticated or Unauthenticated */}
            {isAuthenticated ? (
              <>
                {/* Compact Role Primary Action Pill */}
                {currentRole === "recruiter" ? (
                  <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                    <Link
                      href="/pricing"
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] font-bold transition shadow-2xs shrink-0 ${
                        subscription?.planTier === "PRO" || subscription?.planTier === "BUSINESS"
                          ? "bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100"
                          : "bg-emerald-50/70 border-emerald-200/80 text-emerald-800 hover:bg-emerald-100/70"
                      }`}
                      title={isVi ? "Gói dịch vụ Nhà tuyển dụng" : "Recruiter Plan"}
                    >
                      <Crown
                        className={`w-3.5 h-3.5 shrink-0 ${
                          subscription?.planTier === "PRO" || subscription?.planTier === "BUSINESS"
                            ? "text-amber-500"
                            : "text-emerald-600"
                        }`}
                      />
                      <span>
                        {subscription?.planTier === "PRO" || subscription?.planTier === "BUSINESS"
                          ? "PRO"
                          : isVi
                          ? "Nâng cấp"
                          : "Upgrade"}
                      </span>
                    </Link>

                    <Link
                      href="/recruiter/jobs/new"
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#009951] hover:bg-[#008043] text-white text-xs font-semibold shadow-xs transition shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isVi ? "Đăng tin" : "Post Job"}</span>
                    </Link>
                  </div>
                ) : currentRole === "candidate" ? (
                  <Link
                    href="/pricing"
                    className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] font-bold transition shadow-2xs shrink-0 ${
                      subscription?.planTier === "PRO"
                        ? "bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100"
                        : "bg-emerald-50/70 border-emerald-200/80 text-emerald-800 hover:bg-emerald-100/70"
                    }`}
                    title={isVi ? "Xem gói dịch vụ & hạn mức còn lại" : "View plan & remaining quota"}
                  >
                    <Crown
                      className={`w-3.5 h-3.5 shrink-0 ${
                        subscription?.planTier === "PRO" ? "text-amber-500" : "text-emerald-600"
                      }`}
                    />
                    <span>{subscription?.planTier === "PRO" ? "PRO" : isVi ? "Nâng cấp" : "Upgrade"}</span>
                    {subscription?.quotas && (() => {
                      const iq = subscription.quotas.find((q) => q.featureKey === "INTERVIEW_S2S");
                      if (!iq) return null;
                      const total = iq.periodRemaining === -1 ? "∞" : iq.periodRemaining + iq.addonRemaining;
                      return (
                        <span className="px-1.5 py-0.2 rounded-full bg-white/90 text-zinc-800 border border-zinc-200/70 font-mono text-[10px]">
                          {total} PV
                        </span>
                      );
                    })()}
                  </Link>
                ) : null}

                {/* Notification Bell */}
                <div className="relative">
                  <button
                    onClick={() => {
                      const next = !showNotifications;
                      setShowNotifications(next);
                      if (next) {
                        setShowUserMenu(false);
                        setShowLangMenu(false);
                        setActiveDropdown(null);
                      }
                    }}
                    className="p-2 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100 rounded-lg relative transition cursor-pointer"
                    title={isVi ? "Thông báo" : "Notifications"}
                  >
                    <Bell className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-black text-white bg-red-600 rounded-full ring-2 ring-white shadow-xs animate-pulse">
                        {unreadCount > 9 ? "9+" : unreadCount}
                      </span>
                    )}
                  </button>

                  {showNotifications && (
                    <div className="absolute right-0 mt-2 w-[calc(100vw-32px)] sm:w-96 max-w-sm bg-white rounded-2xl shadow-2xl border border-zinc-200 py-2 z-50 animate-in fade-in zoom-in-95">
                      <div className="px-4 py-3 border-b border-zinc-100 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-xs sm:text-sm text-zinc-950">
                            {currentRole === "recruiter"
                              ? isVi
                                ? "Thông báo tuyển dụng"
                                : "Recruiter Notifications"
                              : isVi
                              ? "Thông báo việc làm"
                              : "Candidate Notifications"}
                          </span>
                          {unreadCount > 0 && (
                            <span className="px-2 py-0.5 text-[10px] font-bold bg-red-100 text-red-700 rounded-full">
                              {unreadCount} mới
                            </span>
                          )}
                        </div>
                        {unreadCount > 0 && (
                          <button
                            onClick={() => markAllNotificationsRead()}
                            className="text-[11px] text-emerald-600 font-bold hover:text-emerald-700 hover:underline cursor-pointer"
                          >
                            {isVi ? "Đánh dấu đã đọc" : "Mark all read"}
                          </button>
                        )}
                      </div>

                      <div className="divide-y divide-zinc-100 max-h-84 overflow-y-auto">
                        {roleNotifications.length === 0 ? (
                          <div className="p-8 text-center text-zinc-400 space-y-2">
                            <Bell className="w-8 h-8 text-zinc-300 mx-auto" />
                            <p className="text-xs font-semibold text-zinc-700">
                              {isVi ? "Không có thông báo mới" : "No new notifications"}
                            </p>
                            <p className="text-[11px] text-zinc-400">
                              {currentRole === "recruiter"
                                ? isVi
                                  ? "Khi ứng viên nộp hồ sơ, thông báo sẽ xuất hiện ngay tại đây"
                                  : "Applications from candidates will appear here"
                                : isVi
                                ? "Cập nhật ứng tuyển & thư mời phỏng vấn sẽ hiển thị ở đây"
                                : "Updates on your applications will appear here"}
                            </p>
                          </div>
                        ) : (
                          roleNotifications.map((n) => (
                            <div
                              key={n.id}
                              onClick={() => {
                                markNotificationRead(n.id);
                                setShowNotifications(false);
                                if (n.link) router.push(n.link);
                              }}
                              className={`p-3.5 hover:bg-zinc-50 transition cursor-pointer flex gap-3 ${
                                n.unread ? "bg-emerald-50/40" : ""
                              }`}
                            >
                              <div className="mt-0.5 shrink-0">
                                {n.type === "application_received" ? (
                                  <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                                    <Briefcase className="w-4 h-4" />
                                  </div>
                                ) : (
                                  <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                                    <Sparkles className="w-4 h-4" />
                                  </div>
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-1">
                                  <p className={`text-xs truncate ${n.unread ? "font-bold text-zinc-950" : "font-medium text-zinc-800"}`}>
                                    {n.title}
                                  </p>
                                  {n.unread && (
                                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                  )}
                                </div>
                                <p className="text-xs text-zinc-600 mt-0.5 leading-relaxed line-clamp-2">
                                  {n.desc}
                                </p>
                                <span className="text-[10px] font-mono text-zinc-400 mt-1 block">
                                  {n.time}
                                </span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* User Profile */}
                <div className="relative shrink-0">
                  <button
                    onClick={() => {
                      const next = !showUserMenu;
                      setShowUserMenu(next);
                      if (next) {
                        setShowNotifications(false);
                        setShowLangMenu(false);
                        setActiveDropdown(null);
                      }
                    }}
                    className="flex items-center gap-2 p-1.5 rounded-xl hover:bg-zinc-100 transition cursor-pointer shrink-0"
                  >
                    <div className="relative shrink-0">
                      {canShowNavAvatar ? (
                        <img
                          src={normalizedAvatar}
                          alt={currentUserName}
                          referrerPolicy="no-referrer"
                          onError={() => setFailedNavAvatar(normalizedAvatar)}
                          className="w-8 h-8 rounded-full object-cover border border-zinc-200 shrink-0"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#00875a] to-teal-700 text-white text-xs font-bold flex items-center justify-center border border-emerald-200 shrink-0">
                          {userInitials}
                        </div>
                      )}
                      <span
                        className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white ${
                          currentRole === "candidate" ? "bg-emerald-500" : "bg-blue-600"
                        }`}
                      />
                    </div>
                    <div className="hidden lg:flex flex-col text-left min-w-0">
                      <span className="text-xs font-bold text-zinc-900 leading-tight whitespace-nowrap truncate max-w-[175px] xl:max-w-[220px]">
                        {currentUserName}
                      </span>
                    </div>
                    <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  </button>

                  {showUserMenu && (
                    <div className="absolute right-0 mt-2 w-[calc(100vw-32px)] sm:w-64 max-w-xs bg-white rounded-xl shadow-xl border border-zinc-200 py-2 z-50 animate-in fade-in">
                      <div className="px-4 py-2.5 border-b border-zinc-100">
                        <p className="text-sm font-semibold text-zinc-950">
                          {currentRole === "admin" ? admin?.name : currentRole === "candidate" ? candidate.name : recruiter.name}
                        </p>
                        <p className="text-xs text-zinc-500 truncate">
                          {currentRole === "admin" ? admin?.email : currentRole === "candidate" ? candidate.email : recruiter.email}
                        </p>
                        <span
                          className={`inline-block mt-1.5 px-2 py-0.5 text-[10px] font-medium rounded border ${
                            currentRole === "admin"
                              ? "bg-amber-50 text-amber-800 border-amber-300 font-bold"
                              : currentRole === "candidate"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-blue-50 text-blue-700 border-blue-200"
                          }`}
                        >
                          {currentRole === "admin"
                            ? isVi
                              ? "Quản trị viên Hệ thống (Admin)"
                              : "System Administrator"
                            : currentRole === "candidate"
                            ? isVi
                              ? "Tài khoản Ứng viên"
                              : "Candidate Account"
                            : isVi
                            ? "Tài khoản Tuyển dụng"
                            : "Recruiter Account"}
                        </span>
                      </div>

                      <div className="py-1.5 text-xs space-y-0.5">
                        {/* Profile & Account Settings Page */}
                        <Link
                          href="/profile"
                          className="px-3.5 py-2 mx-1 rounded-lg text-zinc-700 hover:bg-emerald-50/70 hover:text-emerald-950 flex items-center gap-2.5 cursor-pointer transition font-medium group"
                          onClick={() => setShowUserMenu(false)}
                        >
                          <div className="p-1.5 rounded-md bg-slate-100 text-slate-700 group-hover:bg-[#009951] group-hover:text-white transition shrink-0">
                            <UserCog className="w-3.5 h-3.5" />
                          </div>
                          <span>{isVi ? "Thông tin tài khoản" : "Account Settings"}</span>
                        </Link>

                        {currentRole === "admin" ? (
                          <Link
                            href="/admin"
                            className="px-3.5 py-2 mx-1 rounded-lg text-amber-900 bg-amber-50/70 hover:bg-amber-100/70 flex items-center gap-2.5 cursor-pointer transition font-semibold group"
                            onClick={() => setShowUserMenu(false)}
                          >
                            <div className="p-1.5 rounded-md bg-amber-200 text-amber-900 shrink-0">
                              <ShieldCheck className="w-3.5 h-3.5" />
                            </div>
                            <span>{isVi ? "Bảng điều khiển Quản trị" : "Admin Dashboard"}</span>
                          </Link>
                        ) : (
                          <Link
                            href={currentRole === "candidate" ? "/cv" : "/recruiter/dashboard"}
                            className="px-3.5 py-2 mx-1 rounded-lg text-zinc-700 hover:bg-emerald-50/70 hover:text-emerald-950 flex items-center gap-2.5 cursor-pointer transition font-medium group"
                            onClick={() => setShowUserMenu(false)}
                          >
                            <div className="p-1.5 rounded-md bg-slate-100 text-slate-700 group-hover:bg-[#009951] group-hover:text-white transition shrink-0">
                              {currentRole === "candidate" ? (
                                <FileText className="w-3.5 h-3.5" />
                              ) : (
                                <LayoutDashboard className="w-3.5 h-3.5" />
                              )}
                            </div>
                            <span>
                              {currentRole === "candidate"
                                ? isVi
                                  ? "Hồ sơ & CV của tôi"
                                  : "My Profile & CVs"
                                : isVi
                                ? "Bảng điều khiển tuyển dụng"
                                : "Recruiter Dashboard"}
                            </span>
                          </Link>
                        )}

                        {currentRole === "recruiter" && (
                          <Link
                            href="/recruiter/company"
                            className="px-3.5 py-2 mx-1 rounded-lg text-zinc-700 hover:bg-emerald-50/70 hover:text-emerald-950 flex items-center gap-2.5 cursor-pointer transition font-medium group"
                            onClick={() => setShowUserMenu(false)}
                          >
                            <div className="p-1.5 rounded-md bg-slate-100 text-slate-700 group-hover:bg-[#009951] group-hover:text-white transition shrink-0">
                              <Building2 className="w-3.5 h-3.5" />
                            </div>
                            <span>{isVi ? "Hồ sơ Doanh nghiệp" : "Company Profile"}</span>
                          </Link>
                        )}

                        {currentRole === "candidate" && (
                          <>
                            <Link
                              href="/interview"
                              className="px-3.5 py-2 mx-1 rounded-lg text-zinc-700 hover:bg-emerald-50/70 hover:text-emerald-950 flex items-center gap-2.5 cursor-pointer transition font-medium group"
                              onClick={() => setShowUserMenu(false)}
                            >
                              <div className="p-1.5 rounded-md bg-slate-100 text-slate-700 group-hover:bg-[#009951] group-hover:text-white transition shrink-0">
                                <MessageSquareCode className="w-3.5 h-3.5" />
                              </div>
                              <span>{isVi ? "Giả lập phỏng vấn AI" : "AI Adaptive Interview"}</span>
                            </Link>

                            <Link
                              href="/interview/history"
                              className="px-3.5 py-2 mx-1 rounded-lg text-zinc-700 hover:bg-emerald-50/70 hover:text-emerald-950 flex items-center gap-2.5 cursor-pointer transition font-medium group"
                              onClick={() => setShowUserMenu(false)}
                            >
                              <div className="p-1.5 rounded-md bg-slate-100 text-slate-700 group-hover:bg-[#009951] group-hover:text-white transition shrink-0">
                                <History className="w-3.5 h-3.5" />
                              </div>
                              <span>{isVi ? "Lịch sử phỏng vấn" : "Interview History"}</span>
                            </Link>
                          </>
                        )}

                        <div className="border-t border-zinc-100 my-1.5 pt-1.5 space-y-1">
                          <Link
                            href="/pricing"
                            className="px-3.5 py-2 mx-1 rounded-lg text-emerald-700 hover:bg-emerald-50 flex items-center gap-2.5 cursor-pointer transition font-semibold group"
                            onClick={() => setShowUserMenu(false)}
                          >
                            <div className="p-1.5 rounded-md bg-emerald-100 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white transition shrink-0">
                              <Crown className="w-3.5 h-3.5" />
                            </div>
                            <span>
                              {isVi ? "Gói dịch vụ & Hạn mức" : "Plans & Quota"}
                              {subscription ? ` (${subscription.planName})` : ""}
                            </span>
                          </Link>
                          {/* Language Toggle inside User Menu */}
                          <div className="px-3.5 py-2 mx-1 rounded-lg flex items-center justify-between text-zinc-700">
                            <span className="font-medium text-xs">{isVi ? "Ngôn ngữ" : "Language"}</span>
                            <div className="flex items-center gap-1 bg-zinc-100 p-0.5 rounded-lg border border-zinc-200">
                              <button
                                type="button"
                                onClick={() => setLanguage("vi")}
                                className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold transition cursor-pointer ${
                                  language === "vi" ? "bg-white text-zinc-950 shadow-2xs" : "text-zinc-500 hover:text-zinc-800"
                                }`}
                              >
                                <FlagVN className="w-3.5 h-2.5" />
                                <span>VI</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setLanguage("en")}
                                className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold transition cursor-pointer ${
                                  language === "en" ? "bg-white text-zinc-950 shadow-2xs" : "text-zinc-500 hover:text-zinc-800"
                                }`}
                              >
                                <FlagEN className="w-3.5 h-2.5" />
                                <span>EN</span>
                              </button>
                            </div>
                          </div>

                          {/* Log Out */}
                          <button
                            onClick={async () => {
                              await logout();
                              setShowUserMenu(false);
                              window.location.href = "/";
                            }}
                            className="w-[calc(100%-8px)] text-left px-3.5 py-2 mx-1 rounded-lg text-zinc-600 hover:text-rose-700 hover:bg-rose-50 font-medium flex items-center gap-2.5 cursor-pointer transition group"
                          >
                            <div className="p-1.5 rounded-md bg-slate-100 text-slate-600 group-hover:bg-rose-600 group-hover:text-white transition shrink-0">
                              <LogOut className="w-3.5 h-3.5" />
                            </div>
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
              <div className="hidden sm:flex items-center gap-1.5">
                <button
                  onClick={() => openAuthModal("login")}
                  className="px-3.5 py-1.5 text-xs font-semibold text-zinc-700 hover:text-[#00875a] hover:bg-emerald-50/70 rounded-full transition cursor-pointer"
                >
                  <span>{isVi ? "Đăng nhập" : "Sign In"}</span>
                </button>
                <button
                  onClick={() => openAuthModal("register")}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-[#009951] hover:bg-[#008043] rounded-full shadow-xs transition cursor-pointer"
                >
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
                  {canShowNavAvatar ? (
                    <img
                      src={normalizedAvatar}
                      alt={currentUserName}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedNavAvatar(normalizedAvatar)}
                      className="w-9 h-9 rounded-full object-cover border border-emerald-300"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#00875a] to-teal-700 text-white text-xs font-bold flex items-center justify-center border border-emerald-300 shrink-0">
                      {userInitials}
                    </div>
                  )}
                  <div>
                    <p className="text-xs font-bold text-slate-900 leading-none">
                      {currentUserName}
                    </p>
                    <p className="text-[10px] text-slate-500 mt-1">
                      {currentRole === "admin"
                        ? admin?.email || (isVi ? "Quản trị viên" : "Administrator")
                        : currentRole === "candidate"
                        ? candidate.title || (isVi ? "Tài khoản Ứng viên" : "Candidate")
                        : recruiter.companyName || (isVi ? "Nhà tuyển dụng" : "Recruiter")}
                    </p>
                  </div>
                </div>
                <Link
                  href="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-2.5 py-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg cursor-pointer hover:bg-emerald-100 transition"
                >
                  {isVi ? "Hồ sơ" : "Profile"}
                </Link>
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
                  <LogIn className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{isVi ? "Đăng nhập" : "Sign In"}</span>
                </button>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openAuthModal("register");
                  }}
                  className="py-2.5 px-3 bg-emerald-600 text-white text-xs font-bold rounded-xl shadow-xs hover:bg-emerald-700 flex items-center justify-center gap-1.5 cursor-pointer"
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
                const isActive = isItemActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition ${
                      isActive
                        ? "text-emerald-700 bg-emerald-50 font-bold border border-emerald-200/60"
                        : "text-slate-700 hover:bg-emerald-50/40"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Icon className={`w-4 h-4 ${isActive ? "text-emerald-600" : "text-slate-500"}`} />
                      <span>{item.label}</span>
                    </div>
                    {item.badge && (
                      <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                        item.badgeColor === "red"
                          ? "bg-red-50 text-red-600 border border-red-200"
                          : "bg-emerald-100 text-emerald-800"
                      }`}>
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
              <Link
                href="/pricing"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50/70 border border-emerald-200/60"
              >
                <div className="flex items-center gap-3">
                  <Crown className="w-4 h-4 text-emerald-600" />
                  <span>{isVi ? "Gói dịch vụ & Bảng giá" : "Plans & Pricing"}</span>
                </div>
              </Link>
            </div>

            {/* Mobile Language Switcher */}
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between px-2 text-xs">
              <span className="text-slate-500 font-medium">Ngôn ngữ / Language:</span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setLanguage("vi")}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-bold transition cursor-pointer ${
                    language === "vi"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-300"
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
                      ? "bg-emerald-50 text-emerald-700 border-emerald-300"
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
                  onClick={async () => {
                    await logout();
                    setMobileMenuOpen(false);
                    window.location.href = "/";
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

      {/* Dropdown 1: Việc làm Mega Menu */}
      {activeDropdown === "jobs" && currentRole === "candidate" && (
        <div
          onMouseEnter={() => {
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
          }}
          onMouseLeave={handleNavContainerLeave}
          className="absolute left-0 right-0 top-full bg-white/98 backdrop-blur-xl border-t border-slate-100 shadow-2xl rounded-b-3xl border-b border-slate-200/90 z-40 animate-mega-enter"
        >
          {/* Invisible hover bridge to prevent cursor gap drop */}
          <div className="absolute -top-3 left-0 right-0 h-4" />
          <div className="max-w-[1440px] mx-auto px-6 sm:px-8 lg:px-12 py-7 grid grid-cols-12 gap-8">
            {/* Column 1: Core Navigation (3 cols) */}
            <div className="col-span-3 border-r border-slate-100 pr-6 space-y-5">
              <div>
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2.5">
                  {isVi ? "VIỆC LÀM" : "JOB SEARCH"}
                </p>
                <div className="space-y-1">
                  <Link
                    href="/jobs"
                    onClick={() => setActiveDropdown(null)}
                    className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-emerald-50 text-xs transition group"
                  >
                    <Search className="w-4 h-4 text-[#00b14f] shrink-0" />
                    <span className="text-[#00b14f] font-bold">{isVi ? "Tìm việc làm" : "Search Jobs"}</span>
                  </Link>
                  <Link
                    href="/jobs?filter=saved"
                    onClick={() => setActiveDropdown(null)}
                    className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-emerald-50 text-xs transition group"
                  >
                    <Bookmark className="w-4 h-4 text-slate-600 group-hover:text-[#00b14f] shrink-0" />
                    <span className="text-slate-800 font-semibold group-hover:text-[#00b14f] transition">{isVi ? "Việc làm đã lưu" : "Saved Jobs"}</span>
                  </Link>
                  <Link
                    href="/applications"
                    onClick={() => setActiveDropdown(null)}
                    className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-emerald-50 text-xs transition group"
                  >
                    <CheckCircle2 className="w-4 h-4 text-slate-600 group-hover:text-[#00b14f] shrink-0" />
                    <span className="text-slate-800 font-semibold group-hover:text-[#00b14f] transition">{isVi ? "Việc làm đã ứng tuyển" : "Applied Jobs"}</span>
                  </Link>
                  <Link
                    href="/jobs?filter=matched"
                    onClick={() => setActiveDropdown(null)}
                    className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-emerald-50 text-xs transition group"
                  >
                    <Sparkles className="w-4 h-4 text-slate-600 group-hover:text-[#00b14f] shrink-0" />
                    <span className="text-slate-800 font-semibold group-hover:text-[#00b14f] transition">{isVi ? "Việc làm phù hợp" : "Recommended Jobs"}</span>
                  </Link>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2.5">
                  {isVi ? "KHÁM PHÁ THÊM" : "EXPLORE"}
                </p>
                <div className="space-y-1">
                  <Link
                    href="/jobs/all"
                    onClick={() => setActiveDropdown(null)}
                    className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-emerald-50 text-xs transition group"
                  >
                    <Building2 className="w-4 h-4 text-slate-600 group-hover:text-[#00b14f] shrink-0" />
                    <span className="text-slate-800 font-semibold group-hover:text-[#00b14f] transition">{isVi ? "Tất cả tin tuyển dụng" : "All Job Postings"}</span>
                  </Link>
                </div>
              </div>
            </div>

            {/* Column 2 & 3: Việc làm theo vị trí (6 cols) */}
            <div className="col-span-6 border-r border-slate-100 pr-6">
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-3">
                {isVi ? "VIỆC LÀM THEO VỊ TRÍ" : "JOBS BY ROLE"}
              </p>
              <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
                {[
                  "Việc làm Nhân viên kinh doanh",
                  "Việc làm Kế toán",
                  "Việc làm Marketing",
                  "Việc làm Hành chính nhân sự",
                  "Việc làm Chăm sóc khách hàng",
                  "Việc làm Ngân hàng",
                  "Việc làm IT - Phần mềm",
                  "Việc làm Lao động phổ thông",
                  "Việc làm Senior Developer",
                  "Việc làm Kỹ sư xây dựng",
                  "Việc làm Thiết kế đồ hoạ",
                  "Việc làm Bất động sản",
                  "Việc làm Giáo dục / Giảng dạy",
                  "Việc làm Telesales",
                ].map((role) => (
                  <Link
                    key={role}
                    href={`/jobs?query=${encodeURIComponent(role.replace("Việc làm ", ""))}`}
                    onClick={() => setActiveDropdown(null)}
                    className="text-slate-700 hover:text-emerald-700 hover:translate-x-1 transition-all py-1 font-medium block truncate"
                  >
                    {role}
                  </Link>
                ))}
              </div>
            </div>

            {/* Column 4: Việc làm theo lĩnh vực (3 cols) */}
            <div className="col-span-3">
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-3">
                {isVi ? "VIỆC LÀM THEO LĨNH VỰC" : "JOBS BY INDUSTRY"}
              </p>
              <div className="space-y-2 text-xs">
                {[
                  "Việc làm Sản xuất",
                  "Việc làm Bán lẻ - Hàng tiêu dùng - FMCG",
                  "Việc làm Thương mại điện tử",
                  "Việc làm Xây dựng",
                  "Việc làm Giáo dục / Đào tạo",
                  "Việc làm Tài chính & Fintech",
                  "Việc làm Logistics & Chuỗi cung ứng",
                  "Việc làm Y tế & Dược phẩm",
                ].map((ind) => (
                  <Link
                    key={ind}
                    href={`/jobs?query=${encodeURIComponent(ind.replace("Việc làm ", ""))}`}
                    onClick={() => setActiveDropdown(null)}
                    className="text-slate-700 hover:text-emerald-700 hover:translate-x-1 transition-all py-1 font-medium block truncate"
                  >
                    {ind}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

    </header>
  );
}
