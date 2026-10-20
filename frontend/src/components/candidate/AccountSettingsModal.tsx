"use client";

import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useAppStore } from "@/store/useAppStore";
import {
  X,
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
} from "lucide-react";

interface AccountSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AccountSettingsModal({ isOpen, onClose }: AccountSettingsModalProps) {
  const { currentRole, candidate, recruiter, updateCandidate, updateRecruiter, language } = useAppStore();
  const isVi = language === "vi";
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Candidate fields state
  const [name, setName] = useState(candidate.name);
  const [email, setEmail] = useState(candidate.email);
  const [phone, setPhone] = useState(candidate.phone || "+84 987 654 321");
  const [avatar, setAvatar] = useState(candidate.avatar);
  const [title, setTitle] = useState(candidate.title || "");
  const [location, setLocation] = useState(candidate.location || "");
  const [bio, setBio] = useState(candidate.bio || "");

  // Recruiter fields state
  const [companyName, setCompanyName] = useState(recruiter.companyName || "");
  const [companyWebsite, setCompanyWebsite] = useState(recruiter.companyWebsite || "");

  // Status feedback
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Sync state when modal opens
  useEffect(() => {
    if (isOpen) {
      if (currentRole === "candidate") {
        setName(candidate.name);
        setEmail(candidate.email);
        setPhone(candidate.phone || "+84 987 654 321");
        setAvatar(candidate.avatar);
        setTitle(candidate.title || "");
        setLocation(candidate.location || "");
        setBio(candidate.bio || "");
      } else {
        setName(recruiter.name);
        setEmail(recruiter.email);
        setAvatar(recruiter.avatar);
        setCompanyName(recruiter.companyName || "");
        setCompanyWebsite(recruiter.companyWebsite || "");
      }
      setSavedSuccess(false);
      setErrorMessage(null);
    }
  }, [isOpen, currentRole, candidate, recruiter]);

  if (!isOpen || !mounted) return null;

  // Handle local image file upload and convert to base64 Data URL
  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setErrorMessage(isVi ? "Kích thước ảnh vượt quá 5MB. Vui lòng chọn ảnh nhỏ hơn." : "File exceeds 5MB limit.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      if (base64) {
        setAvatar(base64);
        setErrorMessage(null);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMessage(isVi ? "Vui lòng nhập họ và tên" : "Please enter your full name");
      return;
    }
    if (!email.trim()) {
      setErrorMessage(isVi ? "Vui lòng nhập địa chỉ email" : "Please enter your email");
      return;
    }

    if (currentRole === "candidate") {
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

    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 1200);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-[#009951] flex items-center justify-center shadow-2xs">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {isVi ? "Thông tin tài khoản" : "Account Settings"}
              </h2>
              <p className="text-xs text-slate-500">
                {currentRole === "candidate"
                  ? isVi
                    ? "Hồ sơ ứng viên • Cập nhật thông tin định danh"
                    : "Candidate Profile • Update personal info"
                  : isVi
                  ? "Tài khoản nhà tuyển dụng • Thông tin công ty"
                  : "Recruiter Account • Company info"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Success Message Banner */}
          {savedSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center gap-2 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{isVi ? "Đã lưu thay đổi thông tin tài khoản thành công!" : "Profile updated successfully!"}</span>
            </div>
          )}

          {/* Error Message */}
          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-semibold animate-in fade-in">
              {errorMessage}
            </div>
          )}

          {/* Avatar Upload Section */}
          <div className="flex items-center gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="relative group shrink-0">
              <div className="w-20 h-20 rounded-2xl overflow-hidden border-2 border-emerald-500 shadow-sm bg-white flex items-center justify-center">
                {avatar ? (
                  <img src={avatar} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                  <User className="w-10 h-10 text-slate-300" />
                )}
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute inset-0 bg-black/40 text-white rounded-2xl flex items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer"
                title="Thay ảnh đại diện"
              >
                <Camera className="w-6 h-6" />
              </button>
            </div>

            <div className="flex-1 min-w-0">
              <input
                type="file"
                ref={fileInputRef}
                accept="image/*"
                onChange={handleAvatarFile}
                className="hidden"
              />
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 bg-[#009951] hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-2xs transition cursor-pointer flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isVi ? "Tải ảnh từ máy" : "Upload photo"}</span>
                </button>

                {avatar && (
                  <button
                    type="button"
                    onClick={() => setAvatar("")}
                    className="px-2.5 py-1.5 bg-white border border-slate-300 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 text-slate-600 text-xs font-semibold rounded-lg transition cursor-pointer flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isVi ? "Xóa" : "Remove"}</span>
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                {isVi ? "Hỗ trợ ảnh JPG, PNG, WebP (Tối đa 5MB). Hiển thị trên thanh điều hướng và CV của bạn." : "JPG, PNG, WebP up to 5MB."}
              </p>
            </div>
          </div>

          {/* Form Fields Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isVi ? "Họ và tên" : "Full Name"} <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder="Lê Quang Thành"
                  className="w-full text-xs pl-8 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 bg-white"
                />
                <User className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isVi ? "Địa chỉ Email" : "Email Address"} <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="name@domain.com"
                  className="w-full text-xs pl-8 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 bg-white"
                />
                <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              </div>
            </div>
          </div>

          {/* Candidate specific fields */}
          {currentRole === "candidate" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isVi ? "Số điện thoại" : "Phone Number"}
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+84 987 654 321"
                      className="w-full text-xs pl-8 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 bg-white"
                    />
                    <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isVi ? "Địa điểm (Tỉnh / Thành phố)" : "Location"}
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="TP. Hồ Chí Minh"
                      className="w-full text-xs pl-8 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 bg-white"
                    />
                    <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isVi ? "Chức danh chuyên môn / Vị trí mục tiêu" : "Professional Title"}
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Kỹ sư Kỹ thuật phần mềm (React / Next.js / AI)"
                    className="w-full text-xs pl-8 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 bg-white"
                  />
                  <Briefcase className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isVi ? "Giới thiệu bản thân (Bio)" : "About me"}
                </label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Kỹ sư phần mềm đam mê xây dựng ứng dụng web hiện đại..."
                  className="w-full text-xs p-3 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 leading-relaxed bg-white"
                />
              </div>
            </>
          )}

          {/* Recruiter specific fields */}
          {currentRole === "recruiter" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isVi ? "Tên doanh nghiệp / Công ty" : "Company Name"}
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="FPT Software & AI Hub"
                    className="w-full text-xs pl-8 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 bg-white"
                  />
                  <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isVi ? "Website công ty" : "Company Website"}
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={companyWebsite}
                    onChange={(e) => setCompanyWebsite(e.target.value)}
                    placeholder="https://company.com"
                    className="w-full text-xs pl-8 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 bg-white"
                  />
                  <Globe className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                </div>
              </div>
            </div>
          )}

          {/* Footer Controls */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
            <span className="text-[11px] text-slate-400 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              {isVi ? "Dữ liệu được bảo mật an toàn trên JobMatch" : "Secure profile data"}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition cursor-pointer"
              >
                {isVi ? "Hủy" : "Cancel"}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#009951] hover:bg-emerald-700 shadow-sm shadow-emerald-600/30 transition cursor-pointer flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isVi ? "Lưu thay đổi" : "Save Changes"}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
