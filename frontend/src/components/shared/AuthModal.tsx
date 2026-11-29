"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { JobMatchLogo } from "@/components/shared/Logo";
import {
  forgotPasswordApi,
  resendForgotPasswordOtpApi,
  verifyForgotPasswordOtpApi,
  resetPasswordApi,
  getOAuthAuthorizeUrl,
  getOAuthProvidersApi,
  OAuthProvider,
  OAuthProvidersStatus,
} from "@/lib/api/auth";
import { ApiError } from "@/lib/api-client";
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
  ArrowLeft,
  ShieldCheck,
  Check,
  Zap,
  Target,
  Bot,
  KeyRound,
  RefreshCw,
  Clock
} from "lucide-react";

export function AuthModal() {
  const {
    isAuthModalOpen,
    authModalTab,
    closeAuthModal,
    openAuthModal,
    loginWithApi,
    registerWithApi,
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
  const [infoMsg, setInfoMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [oauthProviders, setOauthProviders] = useState<OAuthProvidersStatus | null>(null);
  const [oauthLoading, setOauthLoading] = useState<OAuthProvider | null>(null);

  // Forgot-password OTP states
  const [forgotStep, setForgotStep] = useState<null | "email" | "otp" | "reset">(null);
  const [forgotEmail, setForgotEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [otpExpiresIn, setOtpExpiresIn] = useState(0);
  const [resendsRemaining, setResendsRemaining] = useState<number | null>(null);
  const [otpAttemptsRemaining, setOtpAttemptsRemaining] = useState<number | null>(null);

  // Sync active tab with store
  useEffect(() => {
    setActiveTab(authModalTab);
    setForgotStep(null);
    setErrorMsg("");
    setInfoMsg("");
    setSuccessMsg("");
  }, [authModalTab, isAuthModalOpen]);

  // Sync role with currentRole on open
  useEffect(() => {
    if (isAuthModalOpen) {
      setSelectedRole(currentRole === "recruiter" ? "recruiter" : "candidate");
      setForgotStep(null);
      setErrorMsg("");
      setInfoMsg("");
      setSuccessMsg("");
    }
  }, [isAuthModalOpen, currentRole]);

  // Live countdown timers for OTP expiry & Resend cooldown
  useEffect(() => {
    if (!isAuthModalOpen || forgotStep !== "otp") return;
    if (resendCooldown <= 0 && otpExpiresIn <= 0) return;

    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      setOtpExpiresIn((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [isAuthModalOpen, forgotStep, resendCooldown, otpExpiresIn]);

  // Load configured OAuth providers when modal opens
  useEffect(() => {
    if (!isAuthModalOpen) return;
    let active = true;
    getOAuthProvidersApi()
      .then((res) => {
        if (active) setOauthProviders(res);
      })
      .catch(() => {
        if (active) setOauthProviders({ google: false, github: false });
      });
    return () => {
      active = false;
    };
  }, [isAuthModalOpen]);

  const handleOAuthLogin = async (provider: OAuthProvider) => {
    setErrorMsg("");
    setInfoMsg("");
    setSuccessMsg("");
    setOauthLoading(provider);

    try {
      const providers = oauthProviders ?? (await getOAuthProvidersApi().catch(() => ({ google: false, github: false })));
      if (!oauthProviders) {
        setOauthProviders(providers);
      }

      if (!providers[provider]) {
        const label = provider === "google" ? "Google" : "GitHub";
        const envKey = provider === "google" ? "GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET" : "GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET";
        setInfoMsg(
          isVi
            ? `Đăng nhập qua ${label} chưa được cấu hình Client Key trên máy chủ. Hãy thêm ${envKey} vào tệp .env của backend rồi khởi động lại.`
            : `${label} OAuth is not configured on the server yet. Add ${envKey} to your backend .env and restart.`
        );
        setOauthLoading(null);
        return;
      }

      const roleParam = selectedRole === "recruiter" ? "RECRUITER" : "CANDIDATE";
      window.location.assign(getOAuthAuthorizeUrl(provider, roleParam));
    } catch {
      setErrorMsg(isVi ? "Không thể kết nối máy chủ xác thực." : "Unable to connect to authentication server.");
      setOauthLoading(null);
    }
  };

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

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setErrorMsg(isVi ? "Vui lòng nhập đầy đủ Email và Mật khẩu" : "Please enter both Email and Password");
      return;
    }
    setErrorMsg("");
    setInfoMsg("");
    setIsSubmitting(true);

    const result = await loginWithApi(email, password);
    setIsSubmitting(false);

    if (result.success) {
      setSuccessMsg(isVi ? "Đăng nhập thành công!" : "Signed in successfully!");
      setTimeout(() => {
        closeAuthModal();
        if (result.role === "admin") {
          router.push("/admin");
        } else if (result.role === "recruiter") {
          router.push("/recruiter/dashboard");
        } else if (
          result.role === "candidate" &&
          typeof window !== "undefined" &&
          (window.location.pathname.startsWith("/recruiter") || window.location.pathname.startsWith("/admin"))
        ) {
          router.push("/jobs");
        }
      }, 450);
    } else {
      if (result.error && result.error.includes("Không thể kết nối đến máy chủ")) {
        setErrorMsg(
          isVi
            ? "Không thể kết nối đến máy chủ Backend (cổng 8180). Vui lòng kiểm tra kết nối và thử lại."
            : "Cannot connect to Backend server (port 8180). Please check the connection and try again."
        );
      } else {
        const rawErr = result.error || "";
        const localizedErr =
          isVi && /invalid email or password/i.test(rawErr)
            ? "Email hoặc mật khẩu không chính xác."
            : rawErr;
        setErrorMsg(localizedErr || (isVi ? "Email hoặc mật khẩu không chính xác." : "Invalid email or password."));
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
    setInfoMsg("");
    setIsSubmitting(true);
    const result = await registerWithApi(
      name,
      email,
      password,
      selectedRole,
      selectedRole === "recruiter" ? companyName : undefined
    );
    setIsSubmitting(false);

    if (result.success) {
      setSuccessMsg(
        selectedRole === "recruiter"
          ? isVi
            ? "Đăng ký thành công! Đang chuyển sang bảng điều khiển Tuyển dụng..."
            : "Registration successful! Redirecting to Recruiter Dashboard..."
          : isVi
          ? "Đăng ký thành công! Đang chuyển sang trang thiết lập hồ sơ..."
          : "Registration successful! Redirecting to profile setup..."
      );
      setTimeout(() => {
        closeAuthModal();
        router.push(selectedRole === "recruiter" ? "/recruiter/dashboard" : "/profile?onboarding=true");
      }, 500);
    } else {
      if (result.error && result.error.includes("Không thể kết nối đến máy chủ")) {
        setErrorMsg(
          isVi
            ? "Không thể kết nối đến máy chủ Backend (cổng 8180). Vui lòng thử lại sau."
            : "Cannot connect to Backend server (port 8180). Please try again later."
        );
      } else {
        setErrorMsg(result.error || (isVi ? "Đăng ký thất bại" : "Registration failed"));
      }
    }
  };

  const resetForgotState = (nextStep: null | "email" | "otp" | "reset") => {
    setForgotStep(nextStep);
    setErrorMsg("");
    setInfoMsg("");
    setSuccessMsg("");
    if (nextStep === "email") {
      setForgotEmail(email.trim());
      setOtpCode("");
      setResetToken("");
      setNewPassword("");
      setConfirmNewPassword("");
      setOtpAttemptsRemaining(null);
    }
  };

  const handleForgotSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = forgotEmail.trim().toLowerCase();
    if (!targetEmail) {
      setErrorMsg(isVi ? "Vui lòng nhập địa chỉ email." : "Please enter your email address.");
      return;
    }
    setErrorMsg("");
    setInfoMsg("");
    setSuccessMsg("");
    setIsSubmitting(true);
    try {
      const resp = await forgotPasswordApi(targetEmail, language);
      setForgotEmail(targetEmail);
      setOtpCode("");
      setOtpExpiresIn(resp.otpExpirySeconds);
      setResendCooldown(resp.resendCooldownSeconds);
      setResendsRemaining(resp.resendsRemainingInWindow);
      setOtpAttemptsRemaining(resp.maxAttempts);
      setInfoMsg(resp.message);
      setForgotStep("otp");
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        const wait = Number(err.details?.retryAfterSeconds || 60);
        setResendCooldown(wait);
        setErrorMsg(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : isVi ? "Không thể gửi mã OTP." : "Failed to send OTP.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotResendOtp = async () => {
    if (resendCooldown > 0 || isSubmitting) return;
    setErrorMsg("");
    setInfoMsg("");
    setIsSubmitting(true);
    try {
      const resp = await resendForgotPasswordOtpApi(forgotEmail.trim().toLowerCase(), language);
      setOtpCode("");
      setOtpExpiresIn(resp.otpExpirySeconds);
      setResendCooldown(resp.resendCooldownSeconds);
      setResendsRemaining(resp.resendsRemainingInWindow);
      setOtpAttemptsRemaining(resp.maxAttempts);
      setInfoMsg(
        isVi
          ? "Đã gửi lại mã OTP mới qua email. Mã cũ trước đó đã được vô hiệu hóa."
          : "A new OTP has been sent to your email. Previous codes are invalidated."
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        const wait = Number(err.details?.retryAfterSeconds || 60);
        setResendCooldown(wait);
        setErrorMsg(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : isVi ? "Không thể gửi lại mã OTP." : "Failed to resend OTP.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedOtp = otpCode.replace(/\D/g, "").slice(0, 6);
    if (cleanedOtp.length !== 6) {
      setErrorMsg(isVi ? "Vui lòng nhập đủ 6 chữ số OTP." : "Please enter the 6-digit OTP code.");
      return;
    }
    setErrorMsg("");
    setInfoMsg("");
    setIsSubmitting(true);
    try {
      const resp = await verifyForgotPasswordOtpApi(forgotEmail.trim().toLowerCase(), cleanedOtp);
      if (resp.verified && resp.resetToken) {
        setResetToken(resp.resetToken);
        setNewPassword("");
        setConfirmNewPassword("");
        setForgotStep("reset");
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.details?.remainingAttempts !== undefined) {
          setOtpAttemptsRemaining(Number(err.details.remainingAttempts));
        }
        setErrorMsg(err.message);
      } else {
        setErrorMsg(isVi ? "Xác thực OTP thất bại." : "OTP verification failed.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setErrorMsg(isVi ? "Mật khẩu mới phải có ít nhất 8 ký tự." : "New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setErrorMsg(isVi ? "Mật khẩu xác nhận không khớp." : "Passwords do not match.");
      return;
    }
    setErrorMsg("");
    setInfoMsg("");
    setIsSubmitting(true);
    try {
      const resp = await resetPasswordApi(forgotEmail.trim().toLowerCase(), resetToken, newPassword);
      setEmail(forgotEmail.trim().toLowerCase());
      setPassword("");
      setForgotStep(null);
      setActiveTab("login");
      setSuccessMsg(
        resp.message ||
          (isVi ? "Đặt lại mật khẩu thành công! Vui lòng đăng nhập." : "Password reset successfully! Please sign in.")
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : isVi ? "Đặt lại mật khẩu thất bại." : "Password reset failed.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatMmSs = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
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

          {/* Bottom Security Trust Note */}
          <div className="relative z-10 mt-5 pt-4 border-t border-white/15">
            <div className="flex items-center gap-2 text-[11px] text-emerald-50/90">
              <ShieldCheck className="w-4 h-4 text-emerald-200 shrink-0" />
              <span>
                {isVi
                  ? "Xác thực bảo mật JWT + HttpOnly Refresh Token. Dữ liệu hồ sơ được mã hóa chuẩn doanh nghiệp."
                  : "Secured with JWT + HttpOnly Refresh Token authentication and enterprise-grade profile protection."}
              </span>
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
                    setForgotStep(null);
                    setErrorMsg("");
                    setInfoMsg("");
                    setSuccessMsg("");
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
                    setForgotStep(null);
                    setErrorMsg("");
                    setInfoMsg("");
                    setSuccessMsg("");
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

            {/* Role Switcher Pills (Only shown during Registration) */}
            {activeTab === "register" && (
              <div className="mb-4">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                    {isVi ? "Loại tài khoản:" : "Account type:"}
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
            )}

            {/* Error, Info & Success Messages */}
            {errorMsg && (
              <div className="p-2.5 mb-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl font-medium">
                {errorMsg}
              </div>
            )}
            {infoMsg && (
              <div className="p-2.5 mb-3 bg-blue-50 border border-blue-200 text-blue-700 text-xs rounded-xl font-medium">
                {infoMsg}
              </div>
            )}
            {successMsg && (
              <div className="p-2.5 mb-3 bg-emerald-50 border border-emerald-200 text-[#009951] text-xs rounded-xl font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#009951]" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Horizontal Form Content */}
            {forgotStep !== null ? (
              forgotStep === "email" ? (
                <form onSubmit={handleForgotSendOtp} className="space-y-3.5">
                  <div className="mb-1">
                    <button
                      type="button"
                      onClick={() => resetForgotState(null)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-[#009951] cursor-pointer mb-2"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>{isVi ? "Quay lại đăng nhập" : "Back to Sign In"}</span>
                    </button>
                    <h4 className="text-sm font-black text-slate-900">
                      {isVi ? "Khôi phục mật khẩu qua OTP" : "Reset Password via OTP"}
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {isVi
                        ? "Nhập email tài khoản của bạn để nhận mã OTP 6 chữ số (hiệu lực 5 phút)."
                        : "Enter your account email to receive a 6-digit OTP verification code (valid for 5 minutes)."}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isVi ? "Email tài khoản" : "Account Email"}
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="email"
                        required
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#009951] focus:ring-1 focus:ring-[#009951] outline-hidden transition"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-2.5 px-4 bg-[#009951] hover:bg-[#008043] disabled:opacity-60 text-white text-xs sm:text-sm font-bold rounded-xl shadow-md hover:shadow-lg transition-all duration-200 cursor-pointer flex items-center justify-center gap-2"
                  >
                    <span>{isSubmitting ? (isVi ? "Đang gửi OTP..." : "Sending OTP...") : isVi ? "Gửi mã OTP" : "Send OTP Code"}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              ) : forgotStep === "otp" ? (
                <form onSubmit={handleVerifyOtpSubmit} className="space-y-3.5">
                  <div>
                    <button
                      type="button"
                      onClick={() => resetForgotState("email")}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-[#009951] cursor-pointer mb-2"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>{isVi ? "Đổi email khác" : "Use another email"}</span>
                    </button>
                    <h4 className="text-sm font-black text-slate-900">
                      {isVi ? "Nhập mã xác thực OTP" : "Enter Verification OTP"}
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {isVi ? "Mã 6 chữ số đã được gửi tới " : "A 6-digit code was sent to "}
                      <span className="font-bold text-slate-800">{forgotEmail}</span>
                    </p>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-bold text-slate-700">
                        {isVi ? "Mã OTP (6 chữ số)" : "6-Digit OTP"}
                      </label>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                          otpExpiresIn > 0 ? "text-emerald-700" : "text-red-600"
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        {otpExpiresIn > 0
                          ? isVi
                            ? `Hết hạn sau ${formatMmSs(otpExpiresIn)}`
                            : `Expires in ${formatMmSs(otpExpiresIn)}`
                          : isVi
                          ? "Mã OTP đã hết hạn"
                          : "OTP expired"}
                      </span>
                    </div>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        placeholder="000000"
                        className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-bold tracking-[0.35em] text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#009951] focus:ring-1 focus:ring-[#009951] outline-hidden transition"
                      />
                    </div>
                    {otpAttemptsRemaining !== null && otpAttemptsRemaining < 5 && (
                      <p className="text-[11px] text-amber-700 font-medium mt-1">
                        {isVi
                          ? `Số lần nhập thử còn lại: ${otpAttemptsRemaining}/5`
                          : `Attempts remaining: ${otpAttemptsRemaining}/5`}
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting || otpCode.length !== 6}
                    className="w-full py-2.5 px-4 bg-[#009951] hover:bg-[#008043] disabled:opacity-60 text-white text-xs sm:text-sm font-bold rounded-xl shadow-md hover:shadow-lg transition-all duration-200 cursor-pointer flex items-center justify-center gap-2"
                  >
                    <span>{isSubmitting ? (isVi ? "Đang kiểm tra..." : "Verifying...") : isVi ? "Xác nhận mã OTP" : "Verify OTP"}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <div className="flex items-center justify-between pt-1 text-xs">
                    <button
                      type="button"
                      onClick={handleForgotResendOtp}
                      disabled={resendCooldown > 0 || isSubmitting || resendsRemaining === 0}
                      className="inline-flex items-center gap-1.5 font-semibold text-[#009951] hover:underline disabled:text-slate-400 disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isSubmitting ? "animate-spin" : ""}`} />
                      {resendCooldown > 0
                        ? isVi
                          ? `Gửi lại mã sau ${resendCooldown}s`
                          : `Resend in ${resendCooldown}s`
                        : isVi
                        ? "Gửi lại mã OTP"
                        : "Resend OTP"}
                    </button>
                    {resendsRemaining !== null && (
                      <span className="text-[11px] text-slate-400">
                        {isVi ? `Còn ${resendsRemaining} lượt/giờ` : `${resendsRemaining} left/hr`}
                      </span>
                    )}
                  </div>
                </form>
              ) : (
                <form onSubmit={handleResetPasswordSubmit} className="space-y-3">
                  <div>
                    <h4 className="text-sm font-black text-slate-900">
                      {isVi ? "Thiết lập mật khẩu mới" : "Create New Password"}
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {isVi ? "Đặt mật khẩu mới cho tài khoản " : "Set a new password for "}
                      <span className="font-bold text-slate-800">{forgotEmail}</span>
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isVi ? "Mật khẩu mới" : "New Password"} *
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showNewPassword ? "text" : "password"}
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder={isVi ? "Tối thiểu 8 ký tự" : "Min 8 characters"}
                        className="w-full pl-9 pr-9 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#009951] focus:ring-1 focus:ring-[#009951] outline-hidden transition"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showNewPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isVi ? "Xác nhận mật khẩu mới" : "Confirm New Password"} *
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showNewPassword ? "text" : "password"}
                        required
                        minLength={8}
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder={isVi ? "Nhập lại mật khẩu mới" : "Re-enter new password"}
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#009951] focus:ring-1 focus:ring-[#009951] outline-hidden transition"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-2.5 px-4 bg-[#009951] hover:bg-[#008043] disabled:opacity-60 text-white text-xs sm:text-sm font-bold rounded-xl shadow-md hover:shadow-lg transition-all duration-200 cursor-pointer flex items-center justify-center gap-2 mt-2"
                  >
                    <span>{isSubmitting ? (isVi ? "Đang cập nhật..." : "Updating...") : isVi ? "Đặt lại mật khẩu" : "Update Password"}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )
            ) : activeTab === "login" ? (
              <form onSubmit={handleLoginSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isVi ? "Email đăng nhập" : "Email address"}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#009951] focus:ring-1 focus:ring-[#009951] outline-hidden transition"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      {isVi ? "Mật khẩu" : "Password"}
                    </label>
                    <button
                      type="button"
                      onClick={() => resetForgotState("email")}
                      className="text-[11px] text-[#009951] hover:underline font-semibold cursor-pointer"
                    >
                      {isVi ? "Quên mật khẩu?" : "Forgot?"}
                    </button>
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
                    <span>JWT Auth</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-2.5 px-4 bg-[#009951] hover:bg-[#008043] disabled:opacity-60 text-white text-xs sm:text-sm font-bold rounded-xl shadow-md hover:shadow-lg transition-all duration-200 cursor-pointer flex items-center justify-center gap-2 mt-2"
                >
                  <span>{isSubmitting ? (isVi ? "Đang xác thực..." : "Signing in...") : isVi ? "Đăng nhập ngay" : "Sign In Now"}</span>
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
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={isVi ? "Tối thiểu 8 ký tự" : "Min 8 characters"}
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
                  disabled={isSubmitting}
                  className="w-full py-2.5 px-4 bg-[#009951] hover:bg-[#008043] disabled:opacity-60 text-white text-xs sm:text-sm font-bold rounded-xl shadow-md hover:shadow-lg transition-all duration-200 cursor-pointer flex items-center justify-center gap-2 mt-2"
                >
                  <span>{isSubmitting ? (isVi ? "Đang tạo tài khoản..." : "Creating account...") : isVi ? "Tạo tài khoản miễn phí" : "Create Free Account"}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}

            {/* Social OAuth Login / Register (hidden during Forgot Password OTP steps) */}
            {forgotStep === null && (
            <div className="mt-4">
              <div className="relative flex items-center justify-center mb-3">
                <div className="w-full border-t border-slate-200" />
                <span className="bg-white px-2.5 text-[11px] font-medium text-slate-400 whitespace-nowrap">
                  {isVi ? "Hoặc tiếp tục với" : "Or continue with"}
                </span>
                <div className="w-full border-t border-slate-200" />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={isSubmitting || oauthLoading !== null}
                  onClick={() => handleOAuthLogin("google")}
                  className="w-full py-2 px-3 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60 shadow-xs"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>{oauthLoading === "google" ? (isVi ? "Đang chuyển..." : "Redirecting...") : "Google"}</span>
                </button>

                <button
                  type="button"
                  disabled={isSubmitting || oauthLoading !== null}
                  onClick={() => handleOAuthLogin("github")}
                  className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 border border-slate-900 rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60 shadow-xs"
                >
                  <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12Z"
                    />
                  </svg>
                  <span>{oauthLoading === "github" ? (isVi ? "Đang chuyển..." : "Redirecting...") : "GitHub"}</span>
                </button>
              </div>
            </div>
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
