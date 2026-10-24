"use client";

import React, { useState, useRef, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { getProfileApi, updateProfileApi } from "@/lib/api/candidate";
import {
  User,
  Mail,
  Phone,
  MapPin,
  Briefcase,
  Camera,
  Upload,
  Trash2,
  CheckCircle2,
  Save,
  Building2,
  Globe,
  Sparkles,
  ShieldCheck,
  FileText,
  MessageSquareCode,
  ArrowRight,
  Award,
  Plus,
  X,
  Bell,
  Eye,
  Check,
  AlertCircle
} from "lucide-react";

function LinkedinIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 8.76a1.64 1.64 0 1 0-.02-3.28 1.64 1.64 0 0 0 .02 3.28m1.39 9.74v-8.37H5.07v8.37h2.78z" />
    </svg>
  );
}

function GithubIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
    </svg>
  );
}

function ProfileContent() {
  const {
    currentRole,
    candidate,
    recruiter,
    updateCandidate,
    updateRecruiter,
    language,
    cvs
  } = useAppStore();

  const searchParams = useSearchParams();
  const isOnboarding = searchParams?.get("onboarding") === "true" || searchParams?.get("newAccount") === "true";

  const isVi = language === "vi";
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Active section tab
  const [activeTab, setActiveTab] = useState<"personal" | "skills" | "links" | "preferences">("personal");

  // Form State - Candidate
  const [name, setName] = useState(candidate.name || "");
  const [email, setEmail] = useState(candidate.email || "");
  const [phone, setPhone] = useState(candidate.phone || "");
  const [avatar, setAvatar] = useState(candidate.avatar || "");
  const [title, setTitle] = useState(candidate.title || "");
  const [location, setLocation] = useState(candidate.location || "");
  const [bio, setBio] = useState(candidate.bio || "");

  // Career & skills preferences
  const [skills, setSkills] = useState<string[]>([]);
  const [newSkill, setNewSkill] = useState("");
  const [experienceLevel, setExperienceLevel] = useState("");
  const [salaryExpectation, setSalaryExpectation] = useState("");
  const [workPreference, setWorkPreference] = useState("Toàn thời gian (Full-time)");

  // Social links
  const [linkedin, setLinkedin] = useState("");
  const [github, setGithub] = useState("");
  const [portfolio, setPortfolio] = useState("");

  // Job Preferences & Toggles
  const [isOpenToWork, setIsOpenToWork] = useState(true);
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [aiInterviewInvites, setAiInterviewInvites] = useState(true);

  // Recruiter fields
  const [companyName, setCompanyName] = useState(recruiter.companyName || "");
  const [companyWebsite, setCompanyWebsite] = useState(recruiter.companyWebsite || "");

  // UI Toast
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // Synchronize state with store candidate / recruiter updates
  useEffect(() => {
    if (currentRole === "candidate" && candidate.id) {
      if (candidate.name) setName(candidate.name);
      if (candidate.email) setEmail(candidate.email);
      if (candidate.phone) setPhone(candidate.phone);
      if (candidate.avatar) setAvatar(candidate.avatar);
      if (candidate.title) setTitle(candidate.title);
      if (candidate.location) setLocation(candidate.location);
      if (candidate.bio) setBio(candidate.bio);
    } else if (currentRole === "recruiter" && recruiter.id) {
      if (recruiter.name) setName(recruiter.name);
      if (recruiter.email) setEmail(recruiter.email);
      if (recruiter.companyName) setCompanyName(recruiter.companyName);
      if (recruiter.companyWebsite) setCompanyWebsite(recruiter.companyWebsite);
      if (recruiter.avatar) setAvatar(recruiter.avatar);
    }
  }, [candidate, recruiter, currentRole]);

  // Fetch real candidate profile from backend on mount
  useEffect(() => {
    if (currentRole === "candidate") {
      getProfileApi()
        .then((p) => {
          if (p) {
            if (p.headline) setTitle(p.headline);
            if (p.location) setLocation(p.location);
            if (p.summary) setBio(p.summary);
          }
        })
        .catch(() => {});
    }
  }, [currentRole]);

  // Handle local image file upload and convert to base64 Data URL
  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      alert(isVi ? "Kích thước ảnh vượt quá 5MB. Vui lòng chọn ảnh nhỏ hơn." : "File exceeds 5MB limit.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      if (base64) {
        setAvatar(base64);
        if (currentRole === "candidate") {
          updateCandidate({ avatar: base64 });
        } else {
          updateRecruiter({ avatar: base64 });
        }
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleAddSkill = (e: React.FormEvent) => {
    e.preventDefault();
    if (newSkill.trim() && !skills.includes(newSkill.trim())) {
      setSkills([...skills, newSkill.trim()]);
      setNewSkill("");
    }
  };

  const handleRemoveSkill = (skillToRemove: string) => {
    setSkills(skills.filter((s) => s !== skillToRemove));
  };

  // Dynamic Completeness Calculation
  const calculateCompleteness = () => {
    let score = 0;
    if (name?.trim()) score += 20;
    if (email?.trim()) score += 20;
    if (phone?.trim()) score += 15;
    if (title?.trim()) score += 15;
    if (location?.trim()) score += 15;
    if (bio?.trim()) score += 15;
    return Math.min(score, 100);
  };
  const completeness = calculateCompleteness();
  const needsProfileCompletion = isOnboarding || completeness < 70;

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSaving(true);

    try {
      if (currentRole === "candidate") {
        try {
          await updateProfileApi({
            headline: title.trim(),
            location: location.trim(),
            summary: bio.trim(),
          });
        } catch (apiErr) {
          console.warn("Backend updateProfileApi error:", apiErr);
        }

        updateCandidate({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          avatar: avatar || candidate.avatar,
          title: title.trim(),
          location: location.trim(),
          bio: bio.trim(),
        });
      } else {
        updateRecruiter({
          name: name.trim(),
          email: email.trim(),
          avatar: avatar || recruiter.avatar,
          companyName: companyName.trim(),
          companyWebsite: companyWebsite.trim(),
        });
      }

      setSaveSuccess(true);
      setSaveMessage(isVi ? "Đã lưu thông tin tài khoản thành công!" : "Account settings saved successfully!");
      setTimeout(() => {
        setSaveSuccess(false);
      }, 3000);
    } finally {
      setIsSaving(false);
    }
  };

  const primaryCv = cvs.find((c) => c.isPrimary) || cvs[0];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1">
      {/* Toast Notification */}
      {saveSuccess && (
        <div className="fixed bottom-6 right-6 z-50 bg-zinc-900 text-white px-5 py-3 rounded-2xl shadow-xl flex items-center gap-3 animate-in fade-in slide-in-from-bottom-5 duration-300">
          <div className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center">
            <Check className="w-4 h-4 text-white" />
          </div>
          <span className="text-sm font-bold">{saveMessage}</span>
        </div>
      )}

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-slate-400 mb-4 font-medium">
        <Link href="/" className="hover:text-zinc-900 transition">Trang chủ</Link>
        <span>/</span>
        <span className="text-zinc-700 font-semibold">Thông tin tài khoản</span>
      </div>

      {/* Hero Profile Banner Card */}
      <div className="relative rounded-3xl bg-white border border-zinc-200/80 shadow-md overflow-hidden mb-8">
        {/* Cover Background with modern gradient */}
        <div className="h-40 sm:h-48 w-full bg-gradient-to-r from-zinc-900 via-zinc-950 to-black relative">
          <div className="absolute inset-0 bg-[radial-gradient(#ffffff15_1px,transparent_1px)] [background-size:16px_16px] opacity-40" />
          <div className="absolute top-4 right-4 flex items-center gap-2">
            <span className="px-3 py-1 bg-white/20 backdrop-blur-md text-white text-xs font-semibold rounded-full border border-white/30 flex items-center gap-1.5 shadow-2xs">
              <ShieldCheck className="w-3.5 h-3.5 text-zinc-200" />
              {currentRole === "candidate" ? "Tài khoản Ứng viên Xác thực" : "Tài khoản Nhà tuyển dụng Pro"}
            </span>
          </div>
        </div>

        {/* Profile Info Row */}
        <div className="px-6 pb-6 pt-2 relative flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-center sm:items-end gap-5">
            {/* Avatar with Camera upload trigger */}
            <div className="relative group shrink-0 -mt-16 sm:-mt-20">
              <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl overflow-hidden ring-4 ring-white bg-zinc-100 shadow-xl border border-zinc-200">
                <img
                  src={avatar}
                  alt={name}
                  className="w-full h-full object-cover object-top"
                />
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute inset-0 bg-zinc-950/70 rounded-2xl flex flex-col items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer backdrop-blur-2xs"
                title="Thay đổi ảnh đại diện"
              >
                <Camera className="w-6 h-6 mb-1 text-zinc-200" />
                <span className="text-[11px] font-bold">Đổi ảnh</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarFile}
                className="hidden"
              />
            </div>

            {/* Profile Meta Info */}
            <div className="text-center sm:text-left space-y-1">
              <div className="flex items-center gap-2 justify-center sm:justify-start flex-wrap">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-900 tracking-tight">
                  {name || (currentRole === "candidate" ? "Ứng viên mới" : "Nhà tuyển dụng")}
                </h1>
                <span className="px-2 py-0.5 bg-zinc-100 text-zinc-900 text-xs font-bold rounded-md border border-zinc-200">
                  Active
                </span>
              </div>

              <p className="text-sm font-semibold text-zinc-700">
                {currentRole === "candidate"
                  ? title || "Chưa cập nhật chức danh chuyên môn"
                  : companyName || "Chưa cập nhật doanh nghiệp"}
              </p>

              <div className="flex items-center gap-3 text-xs text-slate-500 justify-center sm:justify-start flex-wrap pt-1">
                <span className="flex items-center gap-1 font-medium">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  {email || "Chưa cập nhật email"}
                </span>
                <span>•</span>
                <span className="flex items-center gap-1 font-medium">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  {phone || "Chưa cập nhật SĐT"}
                </span>
                <span>•</span>
                <span className="flex items-center gap-1 font-medium">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  {location || "Chưa cập nhật địa điểm"}
                </span>
              </div>
            </div>
          </div>

          {/* Quick Header Actions */}
          <div className="flex items-center gap-2.5 justify-center sm:justify-end flex-wrap">
            <Link
              href="/cv"
              className="inline-flex items-center gap-2 px-4 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-bold rounded-xl transition shadow-2xs"
            >
              <FileText className="w-3.5 h-3.5 text-zinc-900" />
              <span>Quản lý CV ({cvs.length})</span>
            </Link>

            <button
              onClick={() => handleSave()}
              disabled={isSaving}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-zinc-900 hover:bg-black text-white text-xs font-bold rounded-xl shadow-md transition cursor-pointer hover:-translate-y-0.5 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? "Đang lưu..." : "Lưu thay đổi"}</span>
            </button>
          </div>
        </div>

        {/* Dynamic Profile Strength Bar */}
        <div className="bg-zinc-50 border-t border-zinc-200 px-6 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <div
              className={`p-1.5 rounded-lg shadow-2xs text-white ${
                completeness >= 80 ? "bg-emerald-600" : completeness >= 50 ? "bg-amber-600" : "bg-red-500"
              }`}
            >
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <span className="font-bold text-zinc-950">
                Độ hoàn thiện hồ sơ: {completeness}% (
                {completeness >= 80
                  ? "Rất tốt - Sẵn sàng ứng tuyển"
                  : completeness >= 50
                  ? "Khá tốt - Cần bổ sung thêm"
                  : "Chưa hoàn tất - Cần điền thông tin"}
                )
              </span>
              <p className="text-[11px] text-zinc-500">
                {completeness < 70
                  ? "Vui lòng hoàn tất Số điện thoại, Chức danh, Địa điểm và Giới thiệu để mở khóa toàn bộ gợi ý việc làm chuẩn xác từ AI."
                  : "Hồ sơ chi tiết giúp thuật toán JobMatch AI gợi ý công việc chuẩn xác và xếp hạng ứng viên cao hơn."}
              </p>
            </div>
          </div>

          <div className="w-full sm:w-48 bg-white rounded-full h-2.5 overflow-hidden border border-zinc-200">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                completeness >= 80 ? "bg-emerald-600" : completeness >= 50 ? "bg-amber-500" : "bg-red-500"
              }`}
              style={{ width: `${Math.max(completeness, 5)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Onboarding Notice for New Account or Incomplete Profile */}
      {needsProfileCompletion && (
        <div
          id="profile-onboarding-banner"
          className="mb-8 p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-amber-500/10 via-amber-50 to-orange-500/10 border-2 border-amber-300 shadow-sm animate-in fade-in slide-in-from-top-4"
        >
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="p-3 rounded-2xl bg-amber-500 text-white shadow-sm shrink-0">
                <Sparkles className="w-5 h-5 animate-pulse" />
              </div>
              <div>
                <h3 className="font-extrabold text-sm sm:text-base text-zinc-900 flex items-center gap-2 flex-wrap">
                  Chào mừng bạn gia nhập JobMatch AI!
                  <span className="px-2.5 py-0.5 bg-amber-200 text-amber-900 text-[11px] font-bold rounded-full">
                    Yêu cầu hoàn tất thông tin tài khoản
                  </span>
                </h3>
                <p className="text-xs text-zinc-600 mt-1 leading-relaxed">
                  Để các nhà tuyển dụng và AI có thể so khớp việc làm chuẩn xác nhất, bạn vui lòng điền đầy đủ các thông tin:{" "}
                  <strong>Số điện thoại</strong>, <strong>Chức danh chuyên môn</strong>,{" "}
                  <strong>Địa điểm làm việc</strong> và <strong>Giới thiệu bản thân</strong> bên dưới.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById("profile-form-section");
                el?.scrollIntoView({ behavior: "smooth" });
              }}
              className="px-4 py-2.5 bg-zinc-900 hover:bg-black text-white text-xs font-bold rounded-xl shadow-xs transition shrink-0 cursor-pointer"
            >
              Điền thông tin ngay ↓
            </button>
          </div>
        </div>
      )}

      {/* Main Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Navigation Tabs (4 cols) */}
        <div className="lg:col-span-4 space-y-5">
          {/* Navigation Card */}
          <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm p-3 space-y-1">
            {[
              {
                id: "personal" as const,
                label: "Thông tin cá nhân & Liên hệ",
                icon: User,
                desc: "Họ tên, email, điện thoại, giới thiệu"
              },
              {
                id: "skills" as const,
                label: "Kỹ năng & Nghề nghiệp",
                icon: Briefcase,
                desc: "Bộ kỹ năng, số năm kinh nghiệm, mức lương"
              },
              {
                id: "links" as const,
                label: "Liên kết & Dự án",
                icon: Globe,
                desc: "LinkedIn, GitHub, Portfolio cá nhân"
              },
              {
                id: "preferences" as const,
                label: "Cài đặt & Tùy chọn",
                icon: Bell,
                desc: "Chế độ tìm việc, thông báo cơ hội"
              }
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full text-left p-3.5 rounded-xl transition flex items-start gap-3 cursor-pointer ${
                    isActive
                      ? "bg-zinc-100 border border-zinc-200 text-zinc-950 font-bold shadow-2xs"
                      : "hover:bg-zinc-50 text-zinc-700"
                  }`}
                >
                  <div
                    className={`p-2 rounded-lg shrink-0 mt-0.5 ${
                      isActive ? "bg-zinc-900 text-white" : "bg-zinc-100 text-zinc-500"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={`text-xs font-bold ${isActive ? "text-zinc-950 font-extrabold" : "text-zinc-800"}`}>
                      {tab.label}
                    </p>
                    <p className="text-[11px] text-zinc-400 mt-0.5 truncate">{tab.desc}</p>
                  </div>
                  {isActive && <div className="w-1.5 h-6 bg-zinc-900 rounded-full my-auto" />}
                </button>
              );
            })}
          </div>

          {/* CV & Quick Summary Box */}
          <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              CV Đang Hoạt Động
            </h3>

            {primaryCv && (
              <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200/80 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-zinc-900" />
                    <span className="text-xs font-bold text-zinc-900 line-clamp-1">{primaryCv.title}</span>
                  </div>
                  <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-bold">
                    Bản chính
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500">
                  {primaryCv.fileName} ({primaryCv.fileSize})
                </p>
                <div className="pt-2 border-t border-zinc-200/60 flex items-center justify-between">
                  <Link
                    href="/cv"
                    className="text-xs font-bold text-zinc-900 hover:underline flex items-center gap-1"
                  >
                    Quản lý toàn bộ CV <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            )}

            <div className="pt-2 space-y-2.5 text-xs text-zinc-600">
              <div className="flex items-center justify-between">
                <span>Trạng thái tài khoản:</span>
                <span className="font-bold text-zinc-900 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-zinc-900" /> Đã xác thực
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Tham gia JobMatch AI:</span>
                <span className="font-semibold text-zinc-800">Tháng 9, 2026</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Main Form Content (8 cols) */}
        <div className="lg:col-span-8">
          <form id="profile-form-section" onSubmit={handleSave} className="space-y-6">
            {/* TAB 1: Personal Info */}
            {activeTab === "personal" && (
              <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm p-6 sm:p-7 space-y-6">
                <div>
                  <h2 className="text-base font-bold text-zinc-900 flex items-center gap-2">
                    <User className="w-5 h-5 text-zinc-900" />
                    <span>Thông tin cá nhân & Định danh</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Thông tin hiển thị khi gửi hồ sơ cho các nhà tuyển dụng và sử dụng trong buổi phỏng vấn AI.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Full Name */}
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Họ và tên <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Nguyễn Văn A"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
                        required
                      />
                    </div>
                  </div>

                  {/* Title */}
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Chức danh chuyên môn / Vị trí mục tiêu <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Briefcase className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="VD: Kỹ sư Phần mềm (React / Next.js / AI)"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
                        required
                      />
                    </div>
                  </div>

                  {/* Email */}
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Địa chỉ Email <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="email@example.com"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
                        required
                      />
                    </div>
                  </div>

                  {/* Phone */}
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Số điện thoại <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="VD: +84 912 345 678"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
                      />
                    </div>
                  </div>

                  {/* Location */}
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Địa điểm làm việc (Tỉnh / Thành phố)
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="VD: TP. Hồ Chí Minh, Hà Nội, Đà Nẵng..."
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900"
                      />
                    </div>
                  </div>

                  {/* Bio */}
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Giới thiệu ngắn bản thân (Summary / Bio)
                    </label>
                    <textarea
                      rows={4}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Mô tả về kinh nghiệm, điểm mạnh và định hướng nghề nghiệp của bạn..."
                      className="w-full p-3.5 rounded-xl border border-zinc-200 text-xs sm:text-sm text-zinc-700 focus:outline-none focus:ring-2 focus:ring-zinc-900/10 focus:border-zinc-900 leading-relaxed resize-y"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: Skills & Career */}
            {activeTab === "skills" && (
              <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm p-6 sm:p-7 space-y-6">
                <div>
                  <h2 className="text-base font-bold text-zinc-900 flex items-center gap-2">
                    <Briefcase className="w-5 h-5 text-zinc-900" />
                    <span>Kỹ năng & Mục tiêu nghề nghiệp</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Hệ thống sẽ dùng các kỹ năng này để gợi ý công việc có Match Score cao và tạo câu hỏi phỏng vấn.
                  </p>
                </div>

                {/* Skills Tags */}
                <div>
                  <label className="block text-xs font-bold text-zinc-700 mb-2">
                    Kỹ năng cốt lõi ({skills.length})
                  </label>
                  <div className="flex flex-wrap gap-2 mb-3">
                    {skills.map((skill) => (
                      <span
                        key={skill}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-zinc-100 text-zinc-800 text-xs font-semibold rounded-xl border border-zinc-200 shadow-2xs group"
                      >
                        {skill}
                        <button
                          type="button"
                          onClick={() => handleRemoveSkill(skill)}
                          className="text-slate-400 hover:text-red-500 rounded-full p-0.5"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>

                  {/* Add skill input */}
                  <div className="flex items-center gap-2 max-w-md">
                    <input
                      type="text"
                      value={newSkill}
                      onChange={(e) => setNewSkill(e.target.value)}
                      placeholder="Thêm kỹ năng mới (ví dụ: Docker, GraphQL...)"
                      className="flex-1 px-3.5 py-2 rounded-xl border border-zinc-200 text-xs focus:outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddSkill(e);
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={handleAddSkill}
                      className="px-3.5 py-2 bg-zinc-100 hover:bg-zinc-200 hover:text-zinc-950 text-zinc-700 text-xs font-bold rounded-xl transition cursor-pointer flex items-center gap-1 border border-zinc-200"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm</span>
                    </button>
                  </div>
                </div>

                {/* Experience & Salary Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-zinc-200">
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Kinh nghiệm làm việc
                    </label>
                    <select
                      value={experienceLevel}
                      onChange={(e) => setExperienceLevel(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-semibold bg-white focus:outline-none focus:border-zinc-900"
                    >
                      <option>Mới tốt nghiệp / Chưa có kinh nghiệm</option>
                      <option>Dưới 1 năm kinh nghiệm</option>
                      <option>1 - 2 năm kinh nghiệm</option>
                      <option>2 - 3 năm kinh nghiệm</option>
                      <option>3 - 5 năm kinh nghiệm</option>
                      <option>Trên 5 năm kinh nghiệm (Senior)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Mức lương mong muốn
                    </label>
                    <input
                      type="text"
                      value={salaryExpectation}
                      onChange={(e) => setSalaryExpectation(e.target.value)}
                      placeholder="20,000,000 - 30,000,000 VNĐ"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-semibold focus:outline-none focus:border-zinc-900"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Hình thức làm việc ưu tiên
                    </label>
                    <input
                      type="text"
                      value={workPreference}
                      onChange={(e) => setWorkPreference(e.target.value)}
                      placeholder="Toàn thời gian (Full-time) / Hybrid / Remote"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-semibold focus:outline-none focus:border-zinc-900"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: Social & Links */}
            {activeTab === "links" && (
              <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm p-6 sm:p-7 space-y-6">
                <div>
                  <h2 className="text-base font-bold text-zinc-900 flex items-center gap-2">
                    <Globe className="w-5 h-5 text-zinc-900" />
                    <span>Mạng xã hội & Hồ sơ trực tuyến</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Các liên kết này sẽ được AI gắn vào bản CV tự động và gửi cho nhà tuyển dụng để họ tham khảo dự án của bạn.
                  </p>
                </div>

                <div className="space-y-4">
                  {/* LinkedIn */}
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Hồ sơ LinkedIn
                    </label>
                    <div className="relative">
                      <LinkedinIcon className="w-4 h-4 text-[#0077b5] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="url"
                        value={linkedin}
                        onChange={(e) => setLinkedin(e.target.value)}
                        placeholder="https://linkedin.com/in/username"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-medium focus:outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
                      />
                    </div>
                  </div>

                  {/* GitHub */}
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Hồ sơ GitHub
                    </label>
                    <div className="relative">
                      <GithubIcon className="w-4 h-4 text-zinc-800 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="url"
                        value={github}
                        onChange={(e) => setGithub(e.target.value)}
                        placeholder="https://github.com/username"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-medium focus:outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
                      />
                    </div>
                  </div>

                  {/* Portfolio */}
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Trang web / Portfolio cá nhân
                    </label>
                    <div className="relative">
                      <Globe className="w-4 h-4 text-zinc-900 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="url"
                        value={portfolio}
                        onChange={(e) => setPortfolio(e.target.value)}
                        placeholder="https://yourportfolio.dev"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 text-xs sm:text-sm font-medium focus:outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: Preferences & Security */}
            {activeTab === "preferences" && (
              <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm p-6 sm:p-7 space-y-6">
                <div>
                  <h2 className="text-base font-bold text-zinc-900 flex items-center gap-2">
                    <Bell className="w-5 h-5 text-zinc-900" />
                    <span>Cài đặt & Tùy chọn tìm việc</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Kiểm soát quyền riêng tư và tần suất nhận đề xuất từ thuật toán JobMatch AI.
                  </p>
                </div>

                <div className="space-y-4">
                  {/* Open to work toggle */}
                  <div className="p-4 rounded-xl border border-zinc-200 bg-zinc-50 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs sm:text-sm font-bold text-zinc-900">
                        Bật chế độ tìm việc (Open to Work)
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Cho phép các nhà tuyển dụng hàng đầu tìm kiếm và chủ động gửi lời mời ứng tuyển đến bạn.
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={isOpenToWork}
                        onChange={(e) => setIsOpenToWork(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-zinc-900"></div>
                    </label>
                  </div>

                  {/* Email job alerts */}
                  <div className="p-4 rounded-xl border border-zinc-200 bg-white flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs sm:text-sm font-bold text-zinc-900">
                        Thông báo việc làm phù hợp qua Email
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Nhận báo cáo hàng ngày về các vị trí mới khớp từ 85% trở lên với hồ sơ của bạn.
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={emailAlerts}
                        onChange={(e) => setEmailAlerts(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-zinc-900"></div>
                    </label>
                  </div>

                  {/* AI Interview invites */}
                  <div className="p-4 rounded-xl border border-zinc-200 bg-white flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs sm:text-sm font-bold text-zinc-900">
                        Tự động mời tham gia Giả lập Phỏng vấn AI
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Khi ứng tuyển, hệ thống tự động chuẩn bị phòng phỏng vấn thử nghiệm để bạn rèn luyện trước.
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={aiInterviewInvites}
                        onChange={(e) => setAiInterviewInvites(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-zinc-900"></div>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* Bottom Save Bar */}
            <div className="p-4 rounded-2xl bg-white border border-zinc-200 shadow-sm flex items-center justify-between">
              <span className="text-xs text-slate-500 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-zinc-900" />
                Dữ liệu tài khoản được mã hóa và bảo mật an toàn
              </span>

              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-zinc-900 hover:bg-black text-white text-xs font-bold rounded-xl shadow-md transition cursor-pointer hover:-translate-y-0.5 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{isSaving ? "Đang lưu..." : "Lưu thông tin"}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-xs text-slate-500">Đang tải trang hồ sơ...</div>}>
      <ProfileContent />
    </Suspense>
  );
}
