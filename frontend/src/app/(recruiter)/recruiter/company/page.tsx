"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useAppStore } from "@/store/useAppStore";
import { getRecruiterProfileApi, updateRecruiterProfileApi } from "@/lib/api/recruiter";
import {
  createCompanyApi,
  getCompanyApi,
  listCompaniesApi,
  updateCompanyApi,
} from "@/lib/api/company";
import { listMyCompanyJobsApi, BackendJobResponse } from "@/lib/api/job";
import { resolveCompanyLogo } from "@/components/shared/RealtimeSearch";
import { formatDate } from "@/lib/utils";
import {
  ArrowLeft,
  Building2,
  Camera,
  CheckCircle2,
  Crown,
  ExternalLink,
  Globe,
  Loader2,
  Mail,
  Save,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Briefcase,
  AlertCircle,
  Plus,
} from "lucide-react";

const RECRUITER_TITLES = [
  "Trưởng phòng Tuyển dụng",
  "Talent Acquisition Manager",
  "HR Business Partner",
  "Technical Recruiter",
  "Senior IT Recruiter",
  "Head of People & Culture",
  "Talent Acquisition Specialist",
  "HR Director",
];

function normalizeWebsiteUrl(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export default function RecruiterCompanyProfilePage() {
  const {
    language,
    isAuthenticated,
    recruiter,
    subscription,
    updateRecruiter,
    openAuthModal,
  } = useAppStore();

  const isVi = language !== "en";
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(isAuthenticated);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Recruiter & Company fields
  const [fullName, setFullName] = useState(recruiter.name || "");
  const [email, setEmail] = useState(recruiter.email || "");
  const [recruiterTitle, setRecruiterTitle] = useState("Trưởng phòng Tuyển dụng");
  const [companyId, setCompanyId] = useState(recruiter.companyId || "");
  const [companyName, setCompanyName] = useState(recruiter.companyName || "");
  const [companyWebsite, setCompanyWebsite] = useState(recruiter.companyWebsite || "");
  const [companyDescription, setCompanyDescription] = useState("");
  const [companyUpdatedAt, setCompanyUpdatedAt] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState(
    recruiter.avatar && !recruiter.avatar.includes("ui-avatars.com") ? recruiter.avatar : ""
  );
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [companyJobs, setCompanyJobs] = useState<BackendJobResponse[]>([]);

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    let cancelled = false;
    const load = async () => {
      try {
        const [profileRes, jobsRes] = await Promise.allSettled([
          getRecruiterProfileApi(),
          listMyCompanyJobsApi(),
        ]);

        if (cancelled) return;

        if (jobsRes.status === "fulfilled" && Array.isArray(jobsRes.value)) {
          setCompanyJobs(jobsRes.value);
        }

        if (profileRes.status === "fulfilled" && profileRes.value) {
          const p = profileRes.value;
          setFullName(p.fullName || recruiter.name || "");
          setEmail(p.email || recruiter.email || "");
          if (p.title) setRecruiterTitle(p.title);
          if (p.companyId) {
            setCompanyId(p.companyId);
            try {
              const comp = await getCompanyApi(p.companyId);
              if (!cancelled && comp) {
                setCompanyName(comp.name || p.companyName || "");
                setCompanyWebsite(comp.website || "");
                setCompanyDescription(comp.description || "");
                setCompanyUpdatedAt(comp.updatedAt || comp.createdAt || null);
                updateRecruiter({
                  companyId: comp.id,
                  companyName: comp.name,
                  companyWebsite: comp.website || "",
                });
              }
            } catch {
              if (!cancelled && p.companyName) setCompanyName(p.companyName);
            }
          } else if (p.companyName) {
            setCompanyName(p.companyName);
          }
        }
      } catch {
        // Fallback to store state
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, recruiter.name, recruiter.email, updateRecruiter]);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("error", isVi ? "Vui lòng chọn tệp hình ảnh hợp lệ." : "Please select a valid image file.");
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = ev.target?.result as string;
      if (result) {
        setAvatarFailed(false);
        setAvatarUrl(result);
        updateRecruiter({ avatar: result });
        showToast("success", isVi ? "Đã cập nhật ảnh đại diện nhà tuyển dụng." : "Recruiter avatar updated.");
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCompany = companyName.trim();
    if (!trimmedCompany) {
      showToast("error", isVi ? "Vui lòng nhập tên doanh nghiệp." : "Company name is required.");
      return;
    }

    setSaving(true);
    try {
      const normalizedUrl = normalizeWebsiteUrl(companyWebsite);
      let resolvedId = companyId;
      let savedCompany;

      if (resolvedId) {
        savedCompany = await updateCompanyApi(resolvedId, {
          name: trimmedCompany,
          website: normalizedUrl,
          description: companyDescription.trim() || undefined,
        });
      } else {
        const existing = await listCompaniesApi();
        const found = existing.find(
          (c) => c.name.toLowerCase() === trimmedCompany.toLowerCase()
        );
        if (found) {
          resolvedId = found.id;
          await updateRecruiterProfileApi({
            companyId: found.id,
            title: recruiterTitle.trim() || "Trưởng phòng Tuyển dụng",
          });
          savedCompany = await updateCompanyApi(found.id, {
            name: trimmedCompany,
            website: normalizedUrl,
            description: companyDescription.trim() || undefined,
          });
        } else {
          savedCompany = await createCompanyApi({
            name: trimmedCompany,
            website: normalizedUrl,
            description: companyDescription.trim() || undefined,
          });
          resolvedId = savedCompany.id;
        }
      }

      if (resolvedId) {
        await updateRecruiterProfileApi({
          companyId: resolvedId,
          title: recruiterTitle.trim() || "Trưởng phòng Tuyển dụng",
        });
      }

      setCompanyId(resolvedId);
      setCompanyName(savedCompany.name);
      setCompanyWebsite(savedCompany.website || "");
      setCompanyDescription(savedCompany.description || "");
      setCompanyUpdatedAt(savedCompany.updatedAt || new Date().toISOString());

      updateRecruiter({
        name: fullName.trim() || recruiter.name,
        email: email.trim() || recruiter.email,
        avatar: avatarUrl || recruiter.avatar,
        companyId: resolvedId,
        companyName: savedCompany.name,
        companyWebsite: savedCompany.website || "",
      });

      showToast("success", isVi ? "Đã lưu hồ sơ doanh nghiệp & tài khoản!" : "Company profile saved!");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : undefined;
      showToast(
        "error",
        msg || (isVi ? "Không thể lưu hồ sơ doanh nghiệp lúc này." : "Failed to save company profile.")
      );
    } finally {
      setSaving(false);
    }
  };

  const publishedCount = useMemo(
    () => companyJobs.filter((j) => j.jobStatus === "PUBLISHED" && j.isActive).length,
    [companyJobs]
  );
  const draftCount = useMemo(
    () => companyJobs.filter((j) => j.jobStatus === "DRAFT").length,
    [companyJobs]
  );
  const totalApplicants = useMemo(
    () => companyJobs.reduce((acc, j) => acc + (j.applicantCount ?? 0), 0),
    [companyJobs]
  );

  const resolvedBrandLogo = useMemo(
    () => resolveCompanyLogo(companyName || recruiter.companyName || "Doanh nghiệp"),
    [companyName, recruiter.companyName]
  );

  const nameParts = (fullName || recruiter.name || "HR").trim().split(/\s+/).filter(Boolean);
  const initials =
    nameParts.length >= 2
      ? `${nameParts[0][0]}${nameParts[nameParts.length - 1][0]}`.toUpperCase()
      : (nameParts[0] || "HR").slice(0, 2).toUpperCase();
  const isFallbackBrandAvatar = resolvedBrandLogo.includes("ui-avatars.com");

  const completeness = useMemo(() => {
    let score = 20;
    if (companyName.trim().length >= 2) score += 30;
    if (recruiterTitle.trim().length >= 2) score += 15;
    if (companyWebsite.trim().length >= 5) score += 15;
    if (companyDescription.trim().length >= 20) score += 20;
    return Math.min(100, score);
  }, [companyName, recruiterTitle, companyWebsite, companyDescription]);

  return (
    <div className="bg-slate-50/70 min-h-screen flex-1">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Deep Emerald Aurora Header */}
        <div className="relative rounded-3xl bg-gradient-to-br from-[#041f18] via-[#06382b] to-[#0f172a] p-6 sm:p-8 text-white shadow-xl border border-emerald-800/40 overflow-hidden">
          <div className="absolute -right-12 -top-12 w-72 h-72 rounded-full bg-emerald-400/15 blur-3xl pointer-events-none" />
          <div className="absolute left-1/3 -bottom-16 w-64 h-64 rounded-full bg-teal-400/10 blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-start sm:items-center gap-5">
              <div className="relative group shrink-0">
                <div className="w-20 h-20 rounded-2xl overflow-hidden bg-emerald-950/90 border-2 border-emerald-400/40 flex items-center justify-center shadow-lg">
                  {avatarUrl && !avatarFailed ? (
                    <img
                      src={avatarUrl}
                      alt={fullName || "Recruiter"}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <span className="text-2xl font-black text-emerald-200 tracking-tight">
                      {initials}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="absolute inset-0 bg-slate-950/65 rounded-2xl flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer backdrop-blur-[2px]"
                  title="Đổi ảnh đại diện"
                >
                  <Camera className="w-4 h-4 mb-0.5 text-white" />
                  <span className="text-[10px] font-bold">Đổi ảnh</span>
                </button>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
              </div>

              <div className="space-y-1.5">
                <Link
                  href="/recruiter/dashboard"
                  className="inline-flex items-center gap-1.5 text-xs text-emerald-200/80 hover:text-white font-semibold transition"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{isVi ? "Quay lại Tổng quan Tuyển dụng" : "Back to Recruiter Dashboard"}</span>
                </Link>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                    {companyName || (isVi ? "Hồ sơ Doanh nghiệp" : "Company Profile")}
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-emerald-400/15 text-emerald-200 border border-emerald-400/30 rounded-full text-[11px] font-bold">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
                    {subscription?.planTier === "PRO" || subscription?.planTier === "BUSINESS"
                      ? subscription.planName || "Business Pro"
                      : isVi
                      ? "Tài khoản Doanh nghiệp"
                      : "Employer Account"}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-emerald-100/80">
                  {fullName || "Nhà tuyển dụng"} • {recruiterTitle} {email ? `• ${email}` : ""}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link
                href="/pricing"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold transition"
              >
                <Crown className="w-3.5 h-3.5 text-amber-300" />
                <span>{isVi ? "Gói dịch vụ & Hạn mức" : "Plans & Quotas"}</span>
              </Link>
              <Link
                href="/recruiter/jobs/new"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#009951] hover:bg-[#008043] text-white text-xs font-bold shadow-lg shadow-emerald-950/40 transition"
              >
                <Plus className="w-4 h-4" />
                <span>{isVi ? "Đăng tin tuyển dụng" : "Post New Job"}</span>
              </Link>
            </div>
          </div>

          {/* Completeness Bar inside Aurora Hero */}
          <div className="relative z-10 mt-6 pt-5 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs">
              <Sparkles className="w-4 h-4 text-emerald-300 shrink-0" />
              <span className="font-semibold text-white">
                {isVi
                  ? `Độ hoàn thiện thương hiệu nhà tuyển dụng: ${completeness}%`
                  : `Employer brand completeness: ${completeness}%`}
              </span>
              <span className="hidden md:inline text-emerald-200/75">
                — {isVi ? "Hồ sơ đầy đủ giúp tăng tỷ lệ ứng viên nộp CV" : "Complete profile boosts candidate apply rate"}
              </span>
            </div>
            <div className="w-full sm:w-56 h-2 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-300 transition-all duration-500"
                style={{ width: `${completeness}%` }}
              />
            </div>
          </div>
        </div>

        {!isAuthenticated ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-3 shadow-xs">
            <Building2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <h2 className="text-lg font-bold text-slate-900">Vui lòng đăng nhập tài khoản Nhà tuyển dụng</h2>
            <button
              type="button"
              onClick={() => openAuthModal("login")}
              className="px-5 py-2.5 bg-[#009951] hover:bg-[#008043] text-white text-xs font-bold rounded-xl transition cursor-pointer"
            >
              Đăng nhập ngay
            </button>
          </div>
        ) : loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 h-96 rounded-3xl bg-white border border-slate-200 animate-pulse" />
            <div className="lg:col-span-4 h-96 rounded-3xl bg-white border border-slate-200 animate-pulse" />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left 8 Cols: Company & Recruiter Settings Form */}
            <form onSubmit={handleSave} className="lg:col-span-8 space-y-6">
              {/* Card 1: Company Brand Information */}
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-6 sm:p-7 space-y-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#00875a] border border-emerald-200 flex items-center justify-center">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-900">Thông tin Thương hiệu Doanh nghiệp</h2>
                      <p className="text-xs text-slate-500">
                        Hiển thị công khai trên các tin tuyển dụng và trang tìm việc của ứng viên
                      </p>
                    </div>
                  </div>
                  {companyId && (
                    <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Đã liên kết hệ thống
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Tên Doanh nghiệp / Công ty <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Ví dụ: Công ty Công nghệ JobMatch Việt Nam"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 font-semibold text-slate-900"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Website chính thức
                    </label>
                    <div className="relative">
                      <Globe className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={companyWebsite}
                        onChange={(e) => setCompanyWebsite(e.target.value)}
                        placeholder="https://company.com.vn"
                        className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 text-slate-800"
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Giới thiệu doanh nghiệp, sản phẩm & văn hóa làm việc
                    </label>
                    <textarea
                      rows={5}
                      value={companyDescription}
                      onChange={(e) => setCompanyDescription(e.target.value)}
                      placeholder="Mô tả lĩnh vực hoạt động, quy mô đội ngũ, môi trường làm việc và giá trị mang lại cho nhân tài..."
                      className="w-full p-3.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 text-slate-700 leading-relaxed resize-y"
                    />
                  </div>
                </div>
              </div>

              {/* Card 2: Recruiter Personal Seat */}
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-6 sm:p-7 space-y-5">
                <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                  <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center">
                    <UserCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Thông tin Phụ trách Tuyển dụng</h2>
                    <p className="text-xs text-slate-500">
                      Vai trò đại diện khi quản lý quy trình phỏng vấn và trao đổi với ứng viên
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Họ và tên người phụ trách
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Nguyễn Văn A"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 font-medium text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Email tài khoản
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        value={email}
                        readOnly
                        className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-500 cursor-not-allowed"
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Chức danh tuyển dụng
                    </label>
                    <input
                      type="text"
                      list="recruiter-title-suggestions"
                      value={recruiterTitle}
                      onChange={(e) => setRecruiterTitle(e.target.value)}
                      placeholder="VD: Talent Acquisition Manager"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#009951] focus:ring-2 focus:ring-emerald-500/15 font-medium text-slate-900"
                    />
                    <datalist id="recruiter-title-suggestions">
                      {RECRUITER_TITLES.map((t) => (
                        <option key={t} value={t} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                  <span className="text-[11px] text-slate-400">
                    {companyUpdatedAt ? `Cập nhật gần nhất: ${formatDate(companyUpdatedAt)}` : "Sẵn sàng đồng bộ trực tiếp tới máy chủ"}
                  </span>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#009951] hover:bg-[#008043] text-white text-xs font-bold rounded-xl shadow-md shadow-emerald-600/20 transition cursor-pointer disabled:opacity-60"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    <span>{saving ? "Đang lưu..." : "Lưu hồ sơ doanh nghiệp"}</span>
                  </button>
                </div>
              </div>
            </form>

            {/* Right 4 Cols: Employer Brand Preview + Live Stats */}
            <div className="lg:col-span-4 space-y-5 lg:sticky lg:top-24">
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="h-20 bg-gradient-to-r from-[#041f18] via-[#06382b] to-[#0f172a] relative">
                  <div className="absolute right-4 bottom-3 text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-white/10 text-emerald-200 border border-white/15">
                    Xem trước công khai
                  </div>
                </div>
                <div className="relative z-10 px-6 pb-6 -mt-8 space-y-4">
                  <div className="w-16 h-16 rounded-2xl bg-white border-2 border-white shadow-md ring-1 ring-slate-200/80 overflow-hidden flex items-center justify-center">
                    {isFallbackBrandAvatar ? (
                      <div className="w-full h-full bg-gradient-to-br from-emerald-50 via-teal-50 to-emerald-100/70 flex items-center justify-center text-[#00875a]">
                        <Building2 className="w-7 h-7" />
                      </div>
                    ) : (
                      <img
                        src={resolvedBrandLogo}
                        alt={companyName || "Company Logo"}
                        className="w-full h-full object-contain p-2"
                      />
                    )}
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-slate-900">
                      {companyName || "Tên doanh nghiệp của bạn"}
                    </h3>
                    {companyWebsite && (
                      <a
                        href={normalizeWebsiteUrl(companyWebsite)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#00875a] hover:underline mt-0.5"
                      >
                        <span className="truncate max-w-[230px]">{companyWebsite}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    )}
                    <p className="text-xs text-slate-600 mt-2.5 leading-relaxed line-clamp-5">
                      {companyDescription ||
                        "Thêm mô tả về sản phẩm, quy mô và văn hóa doanh nghiệp để thu hút nhân tài phù hợp hơn."}
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 text-center">
                    <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-100">
                      <div className="text-base font-black text-emerald-700">{publishedCount}</div>
                      <div className="text-[10px] font-semibold text-emerald-800">Đang tuyển</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-100">
                      <div className="text-base font-black text-amber-700">{draftCount}</div>
                      <div className="text-[10px] font-semibold text-amber-800">Bản nháp</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-blue-50/70 border border-blue-100">
                      <div className="text-base font-black text-blue-700">{totalApplicants}</div>
                      <div className="text-[10px] font-semibold text-blue-800">Ứng viên</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Navigation Shortcuts */}
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Điều hướng nhanh Recruiter
                </h4>
                <div className="space-y-2 text-xs">
                  <Link
                    href="/recruiter/jobs"
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 hover:bg-emerald-50/70 border border-slate-200/70 hover:border-emerald-200 text-slate-800 hover:text-[#00875a] font-semibold transition"
                  >
                    <span className="flex items-center gap-2">
                      <Briefcase className="w-4 h-4 text-emerald-600" />
                      Quản lý tin tuyển dụng ({companyJobs.length})
                    </span>
                    <span>→</span>
                  </Link>
                  <Link
                    href="/recruiter/applicants"
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 hover:bg-emerald-50/70 border border-slate-200/70 hover:border-emerald-200 text-slate-800 hover:text-[#00875a] font-semibold transition"
                  >
                    <span className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-emerald-600" />
                      Xếp hạng & Sàng lọc AI
                    </span>
                    <span>→</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Toast Feedback */}
        {toast && (
          <div
            className={`fixed bottom-6 right-6 z-50 px-5 py-3 rounded-2xl shadow-xl text-xs font-bold flex items-center gap-2.5 text-white border ${
              toast.type === "success"
                ? "bg-emerald-950 border-emerald-700"
                : "bg-rose-600 border-rose-500"
            }`}
          >
            {toast.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-white shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
        )}
      </div>
    </div>
  );
}
