"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { JobMatchLogo } from "@/components/shared/Logo";
import {
  X,
  User,
  Building2,
  Mail,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Check,
  Zap,
  Target,
  Bot
} from "lucide-react";

export function GoogleIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.97 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
      />
    </svg>
  );
}

export function AuthModal() {
  const {
    isAuthModalOpen,
    authModalTab,
    closeAuthModal,
    openAuthModal,
    login,
    register,
    loginWithApi,
    registerWithApi,
    backendConnected,
    language,
    currentRole
  } = useAppStore();

  const router = useRouter();
  const isVi = language === "vi";

  const [activeTab, setActiveTab] = useState<"login" | "register">("login");
  const [selectedRole, setSelectedRole] = useState<"candidate" | "recruiter">("candidate");

  // Form states
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [agreeTerms, setAgreeTerms] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Sync active tab with store
  useEffect(() => {
    setActiveTab(authModalTab);
    setErrorMsg("");
    setSuccessMsg("");
  }, [authModalTab, isAuthModalOpen]);

  // Sync role with currentRole on open
  useEffect(() => {
    if (isAuthModalOpen) {
      setSelectedRole(currentRole === "admin" ? "candidate" : currentRole);
      setErrorMsg("");
      setSuccessMsg("");
    }
  }, [isAuthModalOpen, currentRole]);

  // Handle ESC to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isAuthModalOpen) {
        closeAuthModal();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isAuthModalOpen, closeAuthModal]);

  if (!isAuthModalOpen) return null;

  const handleQuickLogin = (role: "candidate" | "recruiter" | "admin") => {
    login(role);
    setSuccessMsg(
      role === "admin"
        ? (isVi ? "Đăng nhập thành công với vai trò Quản trị viên (Admin)!" : "Logged in as Admin!")
        : role === "candidate"
        ? (isVi ? "Đăng nhập thành công với vai trò Ứng viên!" : "Logged in as Candidate!")
        : (isVi ? "Đăng nhập thành công với vai trò Nhà tuyển dụng!" : "Logged in as Recruiter!")
    );
    setTimeout(() => {
      closeAuthModal();
      if (role === "admin") {
        router.push("/admin");
      }
    }, 600);
  };

  const handleGoogleLogin = () => {
    login(selectedRole, {
      name: selectedRole === "candidate" ? "Ứng viên (Google)" : "Nhà tuyển dụng (Google)",
      email: selectedRole === "candidate" ? "quangthanh.google@gmail.com" : "minhtan.google@fptsoftware.com",
      companyName: selectedRole === "recruiter" ? "FPT Software (Google Workspace)" : undefined,
    });
    setSuccessMsg(
      isVi
        ? `Đăng nhập Google thành công với vai trò ${selectedRole === "candidate" ? "Ứng viên" : "Nhà tuyển dụng"}!`
        : `Signed in with Google as ${selectedRole === "candidate" ? "Candidate" : "Recruiter"}!`
    );
    setTimeout(() => {
      closeAuthModal();
    }, 600);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setErrorMsg(isVi ? "Vui lòng nhập đầy đủ Email và Mật khẩu" : "Please enter both Email and Password");
      return;
    }
    setErrorMsg("");
    setIsSubmitting(true);

    const result = await loginWithApi(email, password);
    setIsSubmitting(false);

    if (result.success) {
      setSuccessMsg(isVi ? "Đăng nhập thành công qua Backend!" : "Login successful via Backend!");
      setTimeout(() => {
        closeAuthModal();
        if (result.role === "admin") {
          router.push("/admin");
        } else if (result.role === "recruiter") {
          router.push("/recruiter/jobs");
        } else if (result.role === "candidate" && typeof window !== "undefined" && (window.location.pathname.startsWith("/recruiter") || window.location.pathname.startsWith("/admin"))) {
          router.push("/jobs");
        }
      }, 600);
    } else {
      if (result.error && result.error.includes("Không thể kết nối đến máy chủ")) {
        setErrorMsg(
          isVi
            ? "Máy chủ Backend chưa bật (cổng 8080). Đang chuyển sang phiên Demo..."
            : "Backend server is offline (port 8080). Switching to Demo session..."
        );
        setTimeout(() => {
          login(selectedRole, {
            name: email.split("@")[0],
            email: email,
          });
          setSuccessMsg(isVi ? "Đăng nhập chế độ Demo thành công!" : "Logged in via Demo session!");
          setTimeout(() => {
            closeAuthModal();
          }, 600);
        }, 1000);
      } else {
        setErrorMsg(result.error || (isVi ? "Đăng nhập thất bại" : "Login failed"));
      }
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email || !password) {
      setErrorMsg(isVi ? "Vui lòng điền đầy đủ các thông tin bắt buộc" : "Please fill in all required fields");
      return;
    }
    if (password.length < 8) {
      setErrorMsg(isVi ? "Mật khẩu phải có ít nhất 8 ký tự" : "Password must be at least 8 characters");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg(isVi ? "Mật khẩu xác nhận không khớp" : "Passwords do not match");
      return;
    }
    if (!agreeTerms) {
      setErrorMsg(isVi ? "Vui lòng đồng ý với Điều khoản dịch vụ" : "Please agree to Terms of Service");
      return;
    }

    setErrorMsg("");
    setIsSubmitting(true);
    const result = await registerWithApi(name, email, password, selectedRole);
    setIsSubmitting(false);

    if (result.success) {
      setSuccessMsg(
        isVi
          ? "Đăng ký thành công! Vui lòng hoàn thiện thông tin tài khoản..."
          : "Registration successful! Please complete your profile info..."
      );
      setTimeout(() => {
        closeAuthModal();
        router.push("/profile?onboarding=true");
      }, 700);
    } else {
      if (result.error && result.error.includes("Không thể kết nối đến máy chủ")) {
        setErrorMsg(
          isVi
            ? "Máy chủ Backend chưa bật (cổng 8080). Đang lưu vào phiên Demo..."
            : "Backend server is offline (port 8080). Saving to Demo session..."
        );
        setTimeout(() => {
          register({
            name,
            email,
            role: selectedRole,
            companyName: selectedRole === "recruiter" ? companyName : undefined,
          });
          setSuccessMsg(
            isVi
              ? "Đăng ký thành công! Vui lòng hoàn thiện thông tin tài khoản..."
              : "Registration successful! Please complete your profile info..."
          );
          setTimeout(() => {
            closeAuthModal();
            router.push("/profile?onboarding=true");
          }, 700);
        }, 1000);
      } else {
        setErrorMsg(result.error || (isVi ? "Đăng ký thất bại" : "Registration failed"));
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 overflow-y-auto">
      {/* Dark Blur Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
        onClick={closeAuthModal}
      />

      {/* Horizontal Modal Dialog Container (max-w-4xl, side-by-side layout) */}
      <div className="relative w-full max-w-4xl max-h-[92vh] md:max-h-[620px] bg-white rounded-3xl shadow-2xl border border-slate-200/90 overflow-hidden z-10 animate-in zoom-in-95 duration-200 my-auto flex flex-col md:flex-row">
        {/* Left Column: Brand Showcase & 1-Click Demo Login */}
        <div className="md:w-5/12 bg-gradient-to-br from-[#064e3b] via-[#009951] to-emerald-600 p-6 sm:p-7 text-white flex flex-col justify-between relative overflow-hidden shrink-0">
          {/* Subtle Background Glow Elements */}
          <div className="absolute -top-16 -left-16 w-48 h-48 bg-white/10 rounded-full blur-2xl pointer-events-none" />
          <div className="absolute -bottom-16 -right-16 w-48 h-48 bg-emerald-400/20 rounded-full blur-2xl pointer-events-none" />

          {/* Top Info */}
          <div className="relative z-10">
            <div className="flex items-center gap-2 mb-4">
              <div className="bg-white px-2.5 py-1 rounded-xl shadow-xs">
                <JobMatchLogo size="sm" variant="emerald" />
              </div>
              <span className="text-[10px] font-black uppercase tracking-wider bg-white/20 px-2 py-0.5 rounded-full backdrop-blur-xs">
                AI Job Platform
              </span>
            </div>

            <h3 className="text-xl sm:text-2xl font-black tracking-tight leading-snug">
              {activeTab === "login"
                ? isVi
                  ? "Chào mừng bạn trở lại!"
                  : "Welcome Back!"
                : isVi
                ? "Gia nhập JobMatch AI"
                : "Join JobMatch AI"}
            </h3>
            <p className="text-xs sm:text-sm text-emerald-100/90 mt-1.5 leading-relaxed">
              {isVi
                ? "Nền tảng kết nối nhân tài & luyện phỏng vấn thích ứng bằng AI thông minh."
                : "Smart AI-powered career matching & adaptive interview preparation."}
            </p>

            {/* Feature Bullets (hidden on very small screens, visible on md) */}
            <div className="hidden md:flex flex-col gap-2.5 mt-5 text-xs text-emerald-50">
              <div className="flex items-center gap-2.5">
                <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                  <Target className="w-3 h-3 text-emerald-200" />
                </div>
                <span>{isVi ? "So khớp CV & JD chính xác 95%" : "95% Accurate CV - JD AI Match"}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                  <Bot className="w-3 h-3 text-emerald-200" />
                </div>
                <span>{isVi ? "Giả lập phỏng vấn thích ứng AI" : "Adaptive AI Mock Interview"}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                  <Zap className="w-3 h-3 text-emerald-200" />
                </div>
                <span>{isVi ? "Tiếp cận 5,000+ doanh nghiệp uy tín" : "5,000+ Verified Top Employers"}</span>
              </div>
            </div>
          </div>

          {/* Bottom 1-Click Quick Demo Login Box */}
          <div className="relative z-10 mt-5 pt-4 border-t border-white/15">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-white flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
                {isVi ? "Trải nghiệm nhanh 1-Click:" : "Quick 1-Click Demo:"}
              </span>
              <span className="text-[9px] font-extrabold uppercase bg-white/25 px-1.5 py-0.5 rounded text-white tracking-wider">
                Demo
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => handleQuickLogin("candidate")}
                className="px-2 py-1.5 bg-white hover:bg-emerald-50 text-[#009951] rounded-xl text-[11px] font-bold transition flex items-center justify-center gap-1 shadow-sm cursor-pointer text-center"
                title="Đăng nhập tài khoản Ứng viên demo"
              >
                <span>{isVi ? "Ứng viên" : "Candidate"}</span>
              </button>
              <button
                type="button"
                onClick={() => handleQuickLogin("recruiter")}
                className="px-2 py-1.5 bg-white/15 hover:bg-white/25 text-white border border-white/25 rounded-xl text-[11px] font-bold transition flex items-center justify-center gap-1 cursor-pointer text-center"
                title="Đăng nhập ngay vai trò Nhà tuyển dụng FPT Software"
              >
                <span>{isVi ? "NTD (FPT)" : "Recruiter"}</span>
              </button>
              <button
                type="button"
                onClick={() => handleQuickLogin("admin")}
                className="px-2 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black rounded-xl text-[11px] transition flex items-center justify-center gap-1 shadow-sm cursor-pointer text-center"
                title="Đăng nhập tài khoản Quản trị viên hệ thống (Admin)"
              >
                <span>Admin</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Form Container (Side-by-side, compact, vertically scrollable if needed) */}
        <div className="md:w-7/12 p-5 sm:p-6 md:p-7 flex flex-col justify-between overflow-y-auto max-h-[85vh] md:max-h-[620px] bg-white">
          <div>
            {/* Header: Tab Switcher & Close Button */}
            <div className="flex items-center justify-between gap-3 mb-4">
              {/* Segmented Control [Đăng nhập | Đăng ký] */}
              <div className="flex bg-slate-100 p-1 rounded-2xl border border-slate-200/80 flex-1 max-w-xs">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("login");
                    openAuthModal("login");
                    setErrorMsg("");
                  }}
                  className={`flex-1 py-1.5 text-xs font-bold rounded-xl transition cursor-pointer ${
                    activeTab === "login"
                      ? "bg-white text-[#009951] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {isVi ? "Đăng nhập" : "Sign In"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("register");
                    openAuthModal("register");
                    setErrorMsg("");
                  }}
                  className={`flex-1 py-1.5 text-xs font-bold rounded-xl transition cursor-pointer ${
                    activeTab === "register"
                      ? "bg-white text-[#009951] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {isVi ? "Đăng ký" : "Register"}
                </button>
              </div>

              {/* Close Modal Button */}
              <button
                onClick={closeAuthModal}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition cursor-pointer shrink-0"
                aria-label="Đóng"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Role Switcher Pills (Horizontal Side-by-Side) */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  {isVi ? "Vai trò của bạn:" : "Select your role:"}
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedRole("candidate")}
                  className={`p-2 sm:p-2.5 rounded-xl border text-left flex items-center gap-2 transition cursor-pointer ${
                    selectedRole === "candidate"
                      ? "border-[#009951] bg-emerald-50/70 text-[#009951] ring-1 ring-[#009951]"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                  }`}
                >
                  <div
                    className={`p-1.5 rounded-lg shrink-0 ${
                      selectedRole === "candidate" ? "bg-[#009951] text-white" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <User className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 flex items-center gap-1">
                      <span>{isVi ? "Ứng viên" : "Candidate"}</span>
                      {selectedRole === "candidate" && <Check className="w-3 h-3 text-[#009951]" />}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {isVi ? "Tìm việc & Luyện AI" : "Find jobs & Interview"}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedRole("recruiter")}
                  className={`p-2 sm:p-2.5 rounded-xl border text-left flex items-center gap-2 transition cursor-pointer ${
                    selectedRole === "recruiter"
                      ? "border-[#009951] bg-emerald-50/70 text-[#009951] ring-1 ring-[#009951]"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                  }`}
                >
                  <div
                    className={`p-1.5 rounded-lg shrink-0 ${
                      selectedRole === "recruiter" ? "bg-[#009951] text-white" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 flex items-center gap-1">
                      <span>{isVi ? "Nhà tuyển dụng" : "Recruiter"}</span>
                      {selectedRole === "recruiter" && <Check className="w-3 h-3 text-[#009951]" />}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {isVi ? "Đăng tin & Lọc CV" : "Post jobs & Rank"}
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {/* Error & Success Messages */}
            {errorMsg && (
              <div className="p-2 mb-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl font-medium">
                {errorMsg}
              </div>
            )}
            {successMsg && (
              <div className="p-2 mb-3 bg-emerald-50 border border-emerald-200 text-[#009951] text-xs rounded-xl font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#009951]" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Google Authentication Button */}
            <div className="mb-3">
              <button
                type="button"
                onClick={handleGoogleLogin}
                className="w-full py-2 px-3 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-bold rounded-xl border border-slate-200 hover:border-slate-300 shadow-2xs hover:shadow-xs transition-all duration-200 cursor-pointer flex items-center justify-center gap-2.5"
              >
                <GoogleIcon className="w-4 h-4 shrink-0" />
                <span>
                  {activeTab === "login"
                    ? isVi
                      ? "Đăng nhập bằng Google"
                      : "Sign in with Google"
                    : isVi
                    ? "Đăng ký bằng Google"
                    : "Sign up with Google"}
                </span>
              </button>

              <div className="relative my-2.5 text-center">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200/80"></div>
                </div>
                <span className="relative bg-white px-2.5 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                  {isVi ? "Hoặc sử dụng Email" : "Or use Email"}
                </span>
              </div>
            </div>

            {/* Horizontal Form Content */}
            {activeTab === "login" ? (
              <form onSubmit={handleLoginSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Email hoặc Tên đăng nhập
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={
                        selectedRole === "candidate"
                          ? "quangthanh@tdtu.edu.vn"
                          : "minhtan.hr@fptsoftware.com"
                      }
                      className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#009951] focus:ring-1 focus:ring-[#009951] outline-hidden transition"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      {isVi ? "Mật khẩu" : "Password"}
                    </label>
                    <a
                      href="#"
                      onClick={(e) => {
                        e.preventDefault();
                        alert(isVi ? "Vui lòng sử dụng tính năng 'Trải nghiệm nhanh 1-Click' ở cột bên trái để kiểm thử ngay lập tức!" : "Please use the Quick 1-Click Demo Login on the left to test instantly!");
                      }}
                      className="text-[11px] text-[#009951] hover:underline font-semibold"
                    >
                      {isVi ? "Quên mật khẩu?" : "Forgot?"}
                    </a>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-9 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#009951] focus:ring-1 focus:ring-[#009951] outline-hidden transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs pt-0.5">
                  <label className="flex items-center gap-2 cursor-pointer text-slate-600 select-none text-[11px]">
                    <input
                      type="checkbox"
                      defaultChecked
                      className="rounded border-slate-300 text-[#009951] focus:ring-[#009951]"
                    />
                    <span>{isVi ? "Ghi nhớ đăng nhập" : "Remember me"}</span>
                  </label>
                  <div className="flex items-center gap-1 text-[10px] text-slate-400">
                    <ShieldCheck className="w-3 h-3 text-emerald-600" />
                    <span>SSL 256-bit</span>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 bg-[#009951] hover:bg-[#008043] text-white text-xs sm:text-sm font-bold rounded-xl shadow-md hover:shadow-lg transition-all duration-200 cursor-pointer flex items-center justify-center gap-2 mt-2"
                >
                  <span>{isVi ? "Đăng nhập ngay" : "Sign In Now"}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            ) : (
              /* Register Form in Horizontal / 2-Column Inputs Grid */
              <form onSubmit={handleRegisterSubmit} className="space-y-3">
                {/* 2-Column Grid: Họ tên + Email */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isVi ? "Họ và tên" : "Full Name"} *
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={isVi ? "Nguyễn Văn A" : "John Doe"}
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#009951] focus:ring-1 focus:ring-[#009951] outline-hidden transition"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Email *
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="email@example.com"
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#009951] focus:ring-1 focus:ring-[#009951] outline-hidden transition"
                      />
                    </div>
                  </div>
                </div>

                {/* Company Name if Recruiter */}
                {selectedRole === "recruiter" && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isVi ? "Tên công ty / Doanh nghiệp" : "Company Name"} *
                    </label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder={isVi ? "Ví dụ: FPT Software, VNG..." : "e.g. Acme Corp"}
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#009951] focus:ring-1 focus:ring-[#009951] outline-hidden transition"
                      />
                    </div>
                  </div>
                )}

                {/* 2-Column Grid: Mật khẩu + Xác nhận mật khẩu */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isVi ? "Mật khẩu" : "Password"} *
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Tối thiểu 6 ký tự"
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#009951] focus:ring-1 focus:ring-[#009951] outline-hidden transition"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isVi ? "Xác nhận mật khẩu" : "Confirm"} *
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="password"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Nhập lại mật khẩu"
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#009951] focus:ring-1 focus:ring-[#009951] outline-hidden transition"
                      />
                    </div>
                  </div>
                </div>

                {/* Terms agreement */}
                <div className="pt-0.5">
                  <label className="flex items-start gap-2 cursor-pointer text-[11px] text-slate-600 select-none">
                    <input
                      type="checkbox"
                      checked={agreeTerms}
                      onChange={(e) => setAgreeTerms(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-[#009951] focus:ring-[#009951]"
                    />
                    <span>
                      {isVi
                        ? "Tôi đồng ý với Điều khoản dịch vụ và Chính sách bảo mật dữ liệu của JobMatch AI"
                        : "I agree to the Terms of Service & Privacy Policy of JobMatch AI"}
                    </span>
                  </label>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 bg-[#009951] hover:bg-[#008043] text-white text-xs sm:text-sm font-bold rounded-xl shadow-md hover:shadow-lg transition-all duration-200 cursor-pointer flex items-center justify-center gap-2 mt-2"
                >
                  <span>{isVi ? "Tạo tài khoản miễn phí" : "Create Free Account"}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>

          {/* Footer note */}
          <div className="pt-3 mt-3 border-t border-slate-100 text-center text-xs text-slate-500">
            {activeTab === "login" ? (
              <p>
                {isVi ? "Chưa có tài khoản? " : "Don't have an account? "}
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("register");
                    openAuthModal("register");
                  }}
                  className="text-[#009951] font-bold hover:underline cursor-pointer"
                >
                  {isVi ? "Đăng ký ngay" : "Register now"}
                </button>
              </p>
            ) : (
              <p>
                {isVi ? "Đã có tài khoản? " : "Already have an account? "}
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("login");
                    openAuthModal("login");
                  }}
                  className="text-[#009951] font-bold hover:underline cursor-pointer"
                >
                  {isVi ? "Đăng nhập ngay" : "Sign in here"}
                </button>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
