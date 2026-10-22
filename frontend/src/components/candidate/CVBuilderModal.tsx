"use client";

import React, { useState, useEffect } from "react";
import { CV } from "@/types";
import { useAppStore } from "@/store/useAppStore";
import { CVRenderView, CVTemplateId } from "./CVTemplates";
import {
  X,
  Sparkles,
  Printer,
  Save,
  Plus,
  Trash2,
  CheckCircle2,
  Palette,
  LayoutTemplate,
  FileText,
  User,
  Briefcase,
  GraduationCap,
  Layers,
  FolderGit2,
  ArrowRight,
  Eye,
  Edit3,
  ArrowLeft,
  Check,
  Star
} from "lucide-react";

interface CVBuilderModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCV?: CV | null;
  onSavedSuccess?: (newCv: CV) => void;
}

const COLOR_OPTIONS = [
  { name: "Obsidian Black", hex: "#18181b" },
  { name: "Executive Navy", hex: "#1E3A8A" },
  { name: "Classic Slate", hex: "#0F172A" },
  { name: "Burgundy Wine", hex: "#881337" },
  { name: "Royal Indigo", hex: "#4338CA" },
];

interface TemplateOption {
  id: CVTemplateId;
  name: string;
  category: "all" | "tech" | "business" | "creative" | "ats";
  tag: string;
  badge: string;
  icon: string;
  description: string;
  recommendedFor: string;
}

const TEMPLATE_OPTIONS: TemplateOption[] = [
  {
    id: "it-modern",
    name: "IT & Tech Modern",
    category: "tech",
    tag: "2 Cột • Kỹ thuật",
    badge: "Phổ biến nhất",
    icon: "💻",
    description: "Bố cục 2 cột cân xứng với thanh kỹ năng chuyên sâu và mục dự án công nghệ nổi bật.",
    recommendedFor: "Frontend, Backend, Fullstack, AI, DevOps",
  },
  {
    id: "executive",
    name: "Executive Elegance",
    category: "business",
    tag: "Doanh nghiệp • Quản lý",
    badge: "Chuyên gia",
    icon: "👔",
    description: "Phong cách chuẩn mực cổ điển, đường nét sắc sảo, tôn vinh kinh nghiệm công tác và thành tích quản lý.",
    recommendedFor: "Project Manager, Quản lý, Tài chính, Ngân hàng",
  },
  {
    id: "creative",
    name: "Creative Minimalist",
    category: "creative",
    tag: "Sáng tạo • UI/UX",
    badge: "Thị giác ấn tượng",
    icon: "🎨",
    description: "Phối màu cá tính, làm nổi bật Portfolio sản phẩm và năng lực tư duy thẩm mỹ thị giác.",
    recommendedFor: "UI/UX Designer, Graphic Design, Marketing",
  },
  {
    id: "harvard-ats",
    name: "Harvard ATS Standard",
    category: "ats",
    tag: "Chuẩn ATS Quốc Tế",
    badge: "Tỉ lệ đậu cao",
    icon: "🏛️",
    description: "Thiết kế tinh giản chuẩn mực Harvard Business School, tối ưu 100% cho bot lọc hồ sơ tự động.",
    recommendedFor: "Ứng tuyển tập đoàn đa quốc gia, Du học, Fresher",
  },
];

export function CVBuilderModal({ isOpen, onClose, initialCV, onSavedSuccess }: CVBuilderModalProps) {
  const { addCV, candidate, language } = useAppStore();
  const isVi = language === "vi";

  // Mode: "gallery" (choosing template visually first) or "editor" (editing details)
  const [viewMode, setViewMode] = useState<"gallery" | "editor">("gallery");

  // Gallery Filter
  const [galleryFilter, setGalleryFilter] = useState<"all" | "tech" | "business" | "creative" | "ats">("all");

  // Active Template & Color
  const [selectedTemplate, setSelectedTemplate] = useState<CVTemplateId>("it-modern");
  const [accentColor, setAccentColor] = useState("#18181b");
  const [cvTitle, setCvTitle] = useState("CV Kỹ sư Phần mềm (Bản mới tạo)");

  // Mobile View Switcher (Edit vs Preview in Editor Mode)
  const [mobileTab, setMobileTab] = useState<"edit" | "preview">("edit");

  // Active form section tab in Editor Mode
  const [activeSection, setActiveSection] = useState<"personal" | "summary" | "experience" | "education" | "skills" | "projects">("personal");

  // CV Form Data
  const [formData, setFormData] = useState<CV["extractedData"]>({
    fullName: candidate.name || "Lê Quang Thành",
    email: candidate.email || "quangthanh@tdtu.edu.vn",
    phone: "+84 987 654 321",
    title: "Kỹ sư Phần mềm (React / Next.js / AI)",
    location: "TP. Hồ Chí Minh, Việt Nam",
    avatar: candidate.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
    summary:
      "Kỹ sư Kỹ thuật Phần mềm với 2+ năm kinh nghiệm xây dựng ứng dụng web hiện đại (React, Next.js, Node.js, TypeScript). Thành thạo tích hợp mô hình ngôn ngữ lớn (GenAI, LLM APIs) và tối ưu hóa hiệu năng ứng dụng cho trải nghiệm người dùng vượt trội.",
    skills: ["React", "Next.js", "TypeScript", "Tailwind CSS", "Node.js", "RESTful API", "Prompt Engineering", "Git"],
    experience: [
      {
        role: "Frontend Developer (Part-time)",
        company: "TechNova Innovation",
        duration: "06/2025 - Hiện tại",
        description: [
          "Phát triển giao diện web dashboard hiệu năng cao bằng Next.js 14 và Tailwind CSS.",
          "Tối ưu Core Web Vitals, giảm thời gian render FCP từ 2.4s xuống 1.1s.",
          "Tích hợp các widget AI gợi ý thông minh thông qua RESTful API.",
        ],
      },
      {
        role: "Web Developer Intern",
        company: "VinaSoftware Solutions",
        duration: "01/2025 - 05/2025",
        description: [
          "Phát triển reusable component library bằng React và TypeScript.",
          "Tham gia viết tài liệu API và tối ưu trải nghiệm người dùng.",
        ],
      },
    ],
    education: [
      {
        degree: "Kỹ sư Kỹ thuật Phần mềm",
        institution: "Đại học Tôn Đức Thắng (TDTU)",
        year: "2022 - 2026",
        gpa: "8.4 / 10.0",
      },
    ],
    certifications: ["Meta Front-End Developer Certificate", "Google Prompt Engineering Essentials"],
    languages: ["Tiếng Việt (Bản ngữ)", "Tiếng Anh (IELTS 6.5)"],
    projects: [
      {
        name: "JobMatch AI Platform",
        role: "Lead Frontend",
        technologies: "Next.js, TypeScript, Tailwind CSS, Gemini API",
        description: "Hệ thống so khớp CV - JD và luyện tập phỏng vấn giả lập thích ứng bằng AI.",
      },
    ],
  });

  const [skillInput, setSkillInput] = useState("");
  const [certInput, setCertInput] = useState("");
  const [saveToast, setSaveToast] = useState(false);

  // Sync initial CV if provided: opens directly in editor; otherwise opens gallery
  useEffect(() => {
    if (isOpen) {
      if (initialCV) {
        setViewMode("editor");
        setCvTitle(`Bản sao từ ${initialCV.title}`);
        setFormData(initialCV.extractedData);
      } else {
        setViewMode("gallery");
        setCvTitle("CV Kỹ sư Phần mềm (Bản mới tạo)");
      }
    }
  }, [isOpen, initialCV]);

  if (!isOpen) return null;

  // Filter templates
  const filteredTemplates = TEMPLATE_OPTIONS.filter((t) => {
    if (galleryFilter === "all") return true;
    return t.category === galleryFilter;
  });

  // Select template & enter editor
  const handleSelectTemplate = (templateId: CVTemplateId) => {
    setSelectedTemplate(templateId);
    setViewMode("editor");
  };

  // Autofill Demo Data
  const handleAutofillDemo = () => {
    setFormData({
      fullName: "Lê Quang Thành",
      email: "quangthanh@tdtu.edu.vn",
      phone: "+84 987 654 321",
      title: "Senior Fullstack & AI Engineer",
      location: "TP. Hồ Chí Minh",
      avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
      summary:
        "Kỹ sư phần mềm xuất sắc với kinh nghiệm thực chiến phát triển các giải pháp Web quy mô lớn và ứng dụng Generative AI. Đam mê thiết kế kiến trúc sạch, tối ưu trải nghiệm và dẫn dắt đội ngũ kỹ thuật đạt năng suất cao.",
      skills: ["React", "Next.js", "TypeScript", "Node.js", "PostgreSQL", "Docker", "Tailwind CSS", "Gemini API", "CI/CD"],
      experience: [
        {
          role: "Senior Frontend Engineer",
          company: "TechNova Solutions",
          duration: "2025 - Hiện tại",
          description: [
            "Chịu trách nhiệm kiến trúc Frontend cho nền tảng SaaS phục vụ hơn 200,000 người dùng hàng tháng.",
            "Triển khai Micro-frontend và Server Components, tăng tốc độ tải trang lên 45%.",
            "Cố vấn chuyên môn và review mã nguồn cho 6 kỹ sư phần mềm.",
          ],
        },
        {
          role: "Software Engineer",
          company: "VinaSoftware Group",
          duration: "2024 - 2025",
          description: [
            "Xây dựng RESTful API và các module giao diện quản trị với Next.js và Tailwind CSS.",
            "Tích hợp cổng thanh toán trực tuyến và hệ thống xác thực bảo mật OAuth2.",
          ],
        },
      ],
      education: [
        {
          degree: "Kỹ sư Kỹ thuật Phần mềm (Chương trình Chất lượng cao)",
          institution: "Đại học Tôn Đức Thắng (TDTU)",
          year: "2022 - 2026",
          gpa: "8.6 / 10.0 (Giỏi)",
        },
      ],
      certifications: ["Meta Certified Front-End Professional", "AWS Certified Cloud Practitioner"],
      languages: ["Tiếng Việt (Bản ngữ)", "Tiếng Anh (IELTS 7.0)"],
      projects: [
        {
          name: "JobMatch AI Ecosystem",
          role: "Technical Lead",
          technologies: "Next.js 14, Zustand, Gemini Pro, Tailwind",
          description: "Nền tảng tuyển dụng thông minh so khớp hồ sơ bằng Vector Embedding và phỏng vấn AI.",
        },
      ],
    });
  };

  // AI Polish Summary
  const handleAIPolishSummary = () => {
    setFormData((prev) => ({
      ...prev,
      summary:
        "Chuyên viên Kỹ thuật Phần mềm với tư duy giải pháp sắc bén và kinh nghiệm phát triển ứng dụng web hiện đại (React/Next.js). Tối ưu hóa hiệu năng, xây dựng kiến trúc có khả năng mở rộng cao và tích hợp thành thạo các mô hình AI/LLM để giải quyết bài toán kinh doanh cụ thể.",
    }));
  };

  // Add / Remove Skill
  const handleAddSkill = () => {
    if (!skillInput.trim()) return;
    if (!formData.skills.includes(skillInput.trim())) {
      setFormData((prev) => ({ ...prev, skills: [...prev.skills, skillInput.trim()] }));
    }
    setSkillInput("");
  };

  const handleRemoveSkill = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      skills: prev.skills.filter((_, i) => i !== index),
    }));
  };

  // Add / Remove Certification
  const handleAddCert = () => {
    if (!certInput.trim()) return;
    setFormData((prev) => ({
      ...prev,
      certifications: [...(prev.certifications || []), certInput.trim()],
    }));
    setCertInput("");
  };

  // Add Experience Entry
  const handleAddExperience = () => {
    setFormData((prev) => ({
      ...prev,
      experience: [
        ...prev.experience,
        {
          role: "Chức danh mới",
          company: "Tên công ty",
          duration: "2025 - Hiện tại",
          description: ["Mô tả trách nhiệm và kết quả đạt được."],
        },
      ],
    }));
  };

  // Remove Experience Entry
  const handleRemoveExperience = (idx: number) => {
    setFormData((prev) => ({
      ...prev,
      experience: prev.experience.filter((_, i) => i !== idx),
    }));
  };

  // Save to Store
  const handleSaveCV = () => {
    const newCv: CV = {
      id: `cv-custom-${Date.now()}`,
      candidateId: candidate.id,
      title: cvTitle || "CV Thiết kế trực tuyến",
      fileName: `${(formData.fullName || "CV").replace(/\s+/g, "_")}_CV.pdf`,
      fileSize: "1.2 MB",
      uploadedAt: new Date().toISOString(),
      isPrimary: false,
      extractedData: formData,
    };

    addCV(newCv);
    if (onSavedSuccess) onSavedSuccess(newCv);

    setSaveToast(true);
    setTimeout(() => {
      setSaveToast(false);
      onClose();
    }, 900);
  };

  // Print PDF via Browser Print
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-3 md:p-4 overflow-hidden">
      {/* Backdrop */}
      <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs transition-opacity" onClick={onClose} />

      {/* Main Studio Container */}
      <div className="relative w-full h-full sm:max-h-[96vh] sm:max-w-[96vw] xl:max-w-7xl bg-slate-100 sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden z-10">
        {/* ========================================================================= */}
        {/* VIEW 1: TEMPLATE GALLERY (HIỂN THỊ FULL MẪU TRỰC QUAN BAN ĐẦU)             */}
        {/* ========================================================================= */}
        {viewMode === "gallery" ? (
          <div className="flex-1 flex flex-col overflow-hidden bg-slate-50">
            {/* Gallery Header */}
            <div className="bg-white px-5 sm:px-8 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-4 shrink-0 shadow-2xs">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <div className="p-2 bg-zinc-100 text-zinc-900 rounded-xl">
                    <LayoutTemplate className="w-5 h-5" />
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    {isVi ? "Kho Mẫu CV Chuyên Nghiệp" : "Professional CV Template Gallery"}
                  </h2>
                </div>
                <p className="text-xs text-slate-500">
                  {isVi
                    ? "Xem trước trực quan và chọn mẫu CV phù hợp với ngành nghề của bạn để bắt đầu chỉnh sửa"
                    : "Visually preview and select the best CV template for your career to get started"}
                </p>
              </div>

              {/* Color & Close Controls */}
              <div className="flex items-center gap-4 flex-wrap">
                {/* Live Color Switcher */}
                <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-2xl border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 pl-1.5 flex items-center gap-1">
                    <Palette className="w-3.5 h-3.5 text-slate-400" /> Màu chủ đạo:
                  </span>
                  <div className="flex items-center gap-1.5 pr-1">
                    {COLOR_OPTIONS.map((c) => (
                      <button
                        key={c.hex}
                        onClick={() => setAccentColor(c.hex)}
                        className={`w-6 h-6 rounded-full transition cursor-pointer shadow-2xs ${
                          accentColor === c.hex
                            ? "ring-2 ring-offset-2 ring-slate-800 scale-110"
                            : "hover:scale-105"
                        }`}
                        style={{ backgroundColor: c.hex }}
                        title={c.name}
                      />
                    ))}
                  </div>
                </div>

                {/* Close Button */}
                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                  aria-label="Đóng"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Category Filter Pills */}
            <div className="bg-white px-5 sm:px-8 py-2.5 border-b border-slate-200 flex items-center gap-2 overflow-x-auto scrollbar-none shrink-0">
              {[
                { id: "all", label: "Tất cả mẫu (4)" },
                { id: "tech", label: "Công nghệ & IT" },
                { id: "business", label: "Doanh nghiệp & Quản lý" },
                { id: "creative", label: "Sáng tạo & UI/UX" },
                { id: "ats", label: "Chuẩn ATS Quốc Tế" },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setGalleryFilter(f.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                    galleryFilter === f.id
                      ? "bg-zinc-900 text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Templates Visual Grid (Full-bleed live scaled previews) */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-8">
              <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {filteredTemplates.map((template) => {
                  const isCurrent = selectedTemplate === template.id;
                  return (
                    <div
                      key={template.id}
                      className={`bg-white rounded-3xl border-2 transition-all duration-300 flex flex-col overflow-hidden group hover:shadow-xl hover:-translate-y-1 ${
                        isCurrent
                          ? "border-zinc-900 ring-2 ring-zinc-900/10 shadow-md"
                          : "border-slate-200/90 hover:border-zinc-400"
                      }`}
                    >
                      {/* Top Card Badge Bar */}
                      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                        <div className="flex items-center gap-1.5">
                          <span className="text-base">{template.icon}</span>
                          <span className="font-black text-xs text-slate-900 line-clamp-1">{template.name}</span>
                        </div>
                        <span className="px-2 py-0.5 bg-zinc-100 text-zinc-900 rounded-full text-[10px] font-extrabold shrink-0 border border-zinc-200">
                          {template.badge}
                        </span>
                      </div>

                      {/* Visual Live A4 Scaled Preview Container */}
                      <div className="relative w-full h-[360px] overflow-hidden bg-slate-100/70 p-3 flex justify-center items-start">
                        {/* Live Scaled CV rendering */}
                        <div className="w-[660px] transform scale-[0.44] origin-top-left pointer-events-none select-none shadow-sm rounded-lg overflow-hidden bg-white">
                          <CVRenderView
                            data={formData}
                            templateId={template.id}
                            accentColor={accentColor}
                          />
                        </div>

                        {/* Hover Overlay with Action Button */}
                        <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-xs opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center p-4 gap-2">
                          <button
                            type="button"
                            onClick={() => handleSelectTemplate(template.id)}
                            className="w-full py-3 px-4 bg-zinc-900 hover:bg-black text-white font-bold rounded-2xl text-xs shadow-lg flex items-center justify-center gap-2 transform translate-y-2 group-hover:translate-y-0 transition cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Dùng mẫu này</span>
                          </button>
                        </div>
                      </div>

                      {/* Card Footer Info */}
                      <div className="p-4 flex-1 flex flex-col justify-between bg-white border-t border-slate-100">
                        <div>
                          <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed mb-2">
                            {template.description}
                          </p>
                          <div className="text-[10px] font-semibold text-slate-400">
                            <span className="text-slate-600 font-bold">Phù hợp:</span> {template.recommendedFor}
                          </div>
                        </div>

                        {/* Primary Button */}
                        <button
                          type="button"
                          onClick={() => handleSelectTemplate(template.id)}
                          className="mt-3 w-full py-2.5 px-3 bg-zinc-100 hover:bg-zinc-900 text-zinc-900 hover:text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition duration-200 cursor-pointer border border-zinc-200 hover:border-transparent shadow-2xs"
                        >
                          <span>Chọn mẫu & Chỉnh sửa</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* ========================================================================= */
          /* VIEW 2: CV BUILDER STUDIO (CHỈNH SỬA THÔNG TIN & XEM TRƯỚC TRỰC TIẾP A4) */
          /* ========================================================================= */
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Top Studio Control Header */}
            <div className="bg-white px-4 sm:px-6 py-3 border-b border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-3 shrink-0">
              {/* Left: Back to Gallery & CV Title */}
              <div className="flex items-center gap-3 flex-wrap">
                {/* Back to Gallery Button */}
                <button
                  type="button"
                  onClick={() => setViewMode("gallery")}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                  title="Quay lại kho mẫu CV"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Đổi mẫu khác</span>
                </button>

                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-zinc-100 text-zinc-900 rounded-lg shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div>
                    <input
                      type="text"
                      value={cvTitle}
                      onChange={(e) => setCvTitle(e.target.value)}
                      className="font-black text-xs sm:text-sm text-slate-900 bg-transparent hover:bg-slate-50 focus:bg-white border-b border-dashed border-slate-300 focus:border-zinc-900 px-1 py-0.5 outline-hidden"
                      placeholder="Đặt tên cho CV..."
                    />
                  </div>
                </div>

                {/* Quick Template Switcher Pills */}
                <div className="hidden xl:flex items-center gap-1 pl-3 border-l border-slate-200">
                  {TEMPLATE_OPTIONS.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setSelectedTemplate(t.id)}
                      className={`px-2.5 py-1 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1 ${
                        selectedTemplate === t.id
                          ? "bg-zinc-100 text-zinc-900 border border-zinc-400 font-bold shadow-2xs"
                          : "bg-white text-slate-600 hover:bg-slate-50 border border-slate-200"
                      }`}
                    >
                      <span>{t.icon}</span>
                      <span>{t.name.split(" ")[0]}</span>
                    </button>
                  ))}
                </div>

                {/* Accent Color Picker */}
                <div className="hidden lg:flex items-center gap-1.5 pl-3 border-l border-slate-200">
                  {COLOR_OPTIONS.map((c) => (
                    <button
                      key={c.hex}
                      onClick={() => setAccentColor(c.hex)}
                      className={`w-5 h-5 rounded-full transition cursor-pointer shadow-2xs ${
                        accentColor === c.hex ? "ring-2 ring-offset-2 ring-slate-800 scale-110" : "hover:scale-105"
                      }`}
                      style={{ backgroundColor: c.hex }}
                      title={c.name}
                    />
                  ))}
                </div>
              </div>

              {/* Right: Actions (Autofill, Print, Save, Close) */}
              <div className="flex items-center gap-2 flex-wrap justify-between sm:justify-end">
                {/* Quick Demo Autofill */}
                <button
                  type="button"
                  onClick={handleAutofillDemo}
                  className="px-2.5 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-900 border border-zinc-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                  title="Điền dữ liệu mẫu đầy đủ 1-Click"
                >
                  <Sparkles className="w-3.5 h-3.5 text-zinc-900" />
                  <span>Mẫu 1-Click</span>
                </button>

                {/* Print / Download PDF */}
                <button
                  type="button"
                  onClick={handlePrint}
                  className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-500" />
                  <span className="hidden sm:inline">In / Tải PDF</span>
                </button>

                {/* Save to CV List */}
                <button
                  type="button"
                  onClick={handleSaveCV}
                  className="px-3.5 py-1.5 bg-zinc-900 hover:bg-black text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-md hover:shadow-lg"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Lưu CV này</span>
                </button>

                {/* Close */}
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                  aria-label="Đóng"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Mobile View Toggle Bar */}
            <div className="md:hidden bg-white px-4 py-2 border-b border-slate-200 flex gap-2">
              <button
                onClick={() => setMobileTab("edit")}
                className={`flex-1 py-1.5 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 ${
                  mobileTab === "edit" ? "bg-zinc-100 text-zinc-900 border border-zinc-200" : "text-slate-600"
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" /> Chỉnh sửa thông tin
              </button>
              <button
                onClick={() => setMobileTab("preview")}
                className={`flex-1 py-1.5 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 ${
                  mobileTab === "preview" ? "bg-zinc-100 text-zinc-900 border border-zinc-200" : "text-slate-600"
                }`}
              >
                <Eye className="w-3.5 h-3.5" /> Xem trước trực tiếp
              </button>
            </div>

            {/* Main Body Split: Left Editor (5 cols) | Right Live Preview (7 cols) */}
            <div className="flex-1 flex overflow-hidden">
              {/* Left: Interactive Editor */}
              <div
                className={`w-full md:w-5/12 lg:w-4/12 bg-white border-r border-slate-200 flex flex-col overflow-hidden ${
                  mobileTab === "preview" ? "hidden md:flex" : "flex"
                }`}
              >
                {/* Section Switcher Nav */}
                <div className="flex bg-slate-50 border-b border-slate-200 overflow-x-auto scrollbar-none p-1.5 gap-1 shrink-0">
                  {[
                    { id: "personal", label: "Cá nhân", icon: User },
                    { id: "summary", label: "Mục tiêu", icon: FileText },
                    { id: "experience", label: "Kinh nghiệm", icon: Briefcase },
                    { id: "education", label: "Học vấn", icon: GraduationCap },
                    { id: "skills", label: "Kỹ năng", icon: Layers },
                    { id: "projects", label: "Dự án", icon: FolderGit2 },
                  ].map((sec) => {
                    const Icon = sec.icon;
                    const isActive = activeSection === sec.id;
                    return (
                      <button
                        key={sec.id}
                        onClick={() => setActiveSection(sec.id as any)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition shrink-0 flex items-center gap-1.5 cursor-pointer ${
                          isActive
                            ? "bg-white text-zinc-950 font-black shadow-2xs border border-slate-200/80"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{sec.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Form Editor Body (Scrollable) */}
                <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
                  {/* SECTION: PERSONAL */}
                  {activeSection === "personal" && (
                    <div className="space-y-3">
                      <h4 className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                        <User className="w-4 h-4 text-zinc-900" /> Thông tin liên hệ cơ bản
                      </h4>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Họ và tên *</label>
                        <input
                          type="text"
                          value={formData.fullName}
                          onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-hidden"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Chức danh nghề nghiệp *</label>
                        <input
                          type="text"
                          value={formData.title}
                          onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-hidden"
                          placeholder="VD: Senior Frontend Developer"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Email *</label>
                          <input
                            type="email"
                            value={formData.email}
                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                            className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-hidden"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Số điện thoại *</label>
                          <input
                            type="text"
                            value={formData.phone}
                            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                            className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-hidden"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Địa điểm (Tỉnh/Thành phố)</label>
                        <input
                          type="text"
                          value={formData.location}
                          onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-hidden"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Ảnh đại diện (URL)</label>
                        <input
                          type="text"
                          value={formData.avatar || ""}
                          onChange={(e) => setFormData({ ...formData, avatar: e.target.value })}
                          placeholder="https://..."
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-hidden"
                        />
                      </div>
                    </div>
                  )}

                  {/* SECTION: SUMMARY */}
                  {activeSection === "summary" && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                          <FileText className="w-4 h-4 text-zinc-900" /> Mục tiêu & Tóm tắt năng lực
                        </h4>
                        <button
                          type="button"
                          onClick={handleAIPolishSummary}
                          className="px-2 py-1 bg-zinc-100 hover:bg-zinc-200 text-zinc-900 rounded-lg font-bold text-[10px] flex items-center gap-1 border border-zinc-200 cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3 text-zinc-900" /> AI Tối ưu hóa
                        </button>
                      </div>
                      <textarea
                        rows={6}
                        value={formData.summary}
                        onChange={(e) => setFormData({ ...formData, summary: e.target.value })}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-hidden leading-relaxed"
                        placeholder="Mô tả ngắn gọn về kinh nghiệm, điểm mạnh và định hướng nghề nghiệp..."
                      />
                      <p className="text-[11px] text-slate-500">
                        💡 <span className="font-semibold">Mẹo chuyên gia:</span> Viết từ 3-4 câu tập trung vào thế mạnh công nghệ và giá trị bạn có thể đóng góp cho doanh nghiệp.
                      </p>
                    </div>
                  )}

                  {/* SECTION: EXPERIENCE */}
                  {activeSection === "experience" && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h4 className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                          <Briefcase className="w-4 h-4 text-zinc-900" /> Quá trình làm việc
                        </h4>
                        <button
                          type="button"
                          onClick={handleAddExperience}
                          className="px-2.5 py-1 bg-zinc-100 hover:bg-zinc-200 text-zinc-900 rounded-lg font-bold text-xs flex items-center gap-1 border border-zinc-200 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Thêm công việc
                        </button>
                      </div>

                      <div className="space-y-3">
                        {formData.experience?.map((exp, idx) => (
                          <div key={idx} className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2 relative">
                            <button
                              type="button"
                              onClick={() => handleRemoveExperience(idx)}
                              className="absolute top-2.5 right-2.5 p-1 text-slate-400 hover:text-red-500 rounded transition cursor-pointer"
                              title="Xóa công việc này"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                            <div className="grid grid-cols-2 gap-2 pr-6">
                              <div>
                                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Vị trí / Chức vụ</label>
                                <input
                                  type="text"
                                  value={exp.role}
                                  onChange={(e) => {
                                    const next = [...formData.experience];
                                    next[idx].role = e.target.value;
                                    setFormData({ ...formData, experience: next });
                                  }}
                                  className="w-full p-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Thời gian</label>
                                <input
                                  type="text"
                                  value={exp.duration}
                                  onChange={(e) => {
                                    const next = [...formData.experience];
                                    next[idx].duration = e.target.value;
                                    setFormData({ ...formData, experience: next });
                                  }}
                                  className="w-full p-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Tên công ty</label>
                              <input
                                type="text"
                                value={exp.company}
                                onChange={(e) => {
                                  const next = [...formData.experience];
                                  next[idx].company = e.target.value;
                                  setFormData({ ...formData, experience: next });
                                }}
                                className="w-full p-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                Mô tả công việc & Thành tựu (Mỗi dòng một ý)
                              </label>
                              <textarea
                                rows={3}
                                value={exp.description?.join("\n")}
                                onChange={(e) => {
                                  const next = [...formData.experience];
                                  next[idx].description = e.target.value.split("\n").filter(Boolean);
                                  setFormData({ ...formData, experience: next });
                                }}
                                className="w-full p-1.5 bg-white border border-slate-200 rounded-lg text-xs leading-relaxed"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* SECTION: EDUCATION */}
                  {activeSection === "education" && (
                    <div className="space-y-3">
                      <h4 className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                        <GraduationCap className="w-4 h-4 text-zinc-900" /> Học vấn & Đào tạo
                      </h4>
                      {formData.education?.map((edu, idx) => (
                        <div key={idx} className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Chuyên ngành / Bằng cấp</label>
                            <input
                              type="text"
                              value={edu.degree}
                              onChange={(e) => {
                                const next = [...formData.education];
                                next[idx].degree = e.target.value;
                                setFormData({ ...formData, education: next });
                              }}
                              className="w-full p-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Trường / Học viện</label>
                            <input
                              type="text"
                              value={edu.institution}
                              onChange={(e) => {
                                const next = [...formData.education];
                                next[idx].institution = e.target.value;
                                setFormData({ ...formData, education: next });
                              }}
                              className="w-full p-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Niên khóa</label>
                              <input
                                type="text"
                                value={edu.year}
                                onChange={(e) => {
                                  const next = [...formData.education];
                                  next[idx].year = e.target.value;
                                  setFormData({ ...formData, education: next });
                                }}
                                className="w-full p-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">GPA / Xếp loại</label>
                              <input
                                type="text"
                                value={edu.gpa || ""}
                                onChange={(e) => {
                                  const next = [...formData.education];
                                  next[idx].gpa = e.target.value;
                                  setFormData({ ...formData, education: next });
                                }}
                                className="w-full p-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* SECTION: SKILLS & CERTS */}
                  {activeSection === "skills" && (
                    <div className="space-y-4">
                      <div>
                        <h4 className="font-bold text-slate-800 text-sm mb-2 flex items-center gap-1.5">
                          <Layers className="w-4 h-4 text-zinc-900" /> Kỹ năng chuyên môn
                        </h4>
                        <div className="flex gap-2 mb-2">
                          <input
                            type="text"
                            value={skillInput}
                            onChange={(e) => setSkillInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleAddSkill();
                              }
                            }}
                            placeholder="Nhập kỹ năng (VD: Docker, Python)..."
                            className="flex-1 p-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-hidden text-xs"
                          />
                          <button
                            type="button"
                            onClick={handleAddSkill}
                            className="px-3 py-2 bg-zinc-900 hover:bg-black text-white rounded-xl font-bold text-xs cursor-pointer"
                          >
                            Thêm
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {formData.skills?.map((s, idx) => (
                            <span
                              key={idx}
                              className="px-2 py-1 bg-zinc-100 text-zinc-900 border border-zinc-200 rounded-lg font-semibold flex items-center gap-1.5"
                            >
                              {s}
                              <button
                                type="button"
                                onClick={() => handleRemoveSkill(idx)}
                                className="text-zinc-500 hover:text-red-500 cursor-pointer"
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Chứng chỉ */}
                      <div className="pt-2 border-t border-slate-100">
                        <h4 className="font-bold text-slate-800 text-xs mb-2">Chứng chỉ quốc tế</h4>
                        <div className="flex gap-2 mb-2">
                          <input
                            type="text"
                            value={certInput}
                            onChange={(e) => setCertInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleAddCert();
                              }
                            }}
                            placeholder="VD: AWS Solutions Architect..."
                            className="flex-1 p-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 outline-hidden text-xs"
                          />
                          <button
                            type="button"
                            onClick={handleAddCert}
                            className="px-3 py-2 bg-slate-800 text-white rounded-xl font-bold text-xs cursor-pointer"
                          >
                            Thêm
                          </button>
                        </div>
                        <ul className="space-y-1">
                          {formData.certifications?.map((c, idx) => (
                            <li key={idx} className="flex items-center justify-between p-1.5 bg-slate-50 rounded-lg text-slate-700">
                              <span>• {c}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setFormData({
                                    ...formData,
                                    certifications: formData.certifications?.filter((_, i) => i !== idx),
                                  });
                                }}
                                className="text-slate-400 hover:text-red-500"
                              >
                                ×
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}

                  {/* SECTION: PROJECTS */}
                  {activeSection === "projects" && (
                    <div className="space-y-3">
                      <h4 className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                        <FolderGit2 className="w-4 h-4 text-zinc-900" /> Dự án tiêu biểu
                      </h4>
                      {formData.projects?.map((proj, idx) => (
                        <div key={idx} className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Tên dự án</label>
                            <input
                              type="text"
                              value={proj.name}
                              onChange={(e) => {
                                const next = [...(formData.projects || [])];
                                next[idx].name = e.target.value;
                                setFormData({ ...formData, projects: next });
                              }}
                              className="w-full p-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Công nghệ sử dụng</label>
                            <input
                              type="text"
                              value={proj.technologies || ""}
                              onChange={(e) => {
                                const next = [...(formData.projects || [])];
                                next[idx].technologies = e.target.value;
                                setFormData({ ...formData, projects: next });
                              }}
                              className="w-full p-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                              placeholder="Next.js, Python, PostgreSQL..."
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Mô tả dự án</label>
                            <textarea
                              rows={2}
                              value={proj.description}
                              onChange={(e) => {
                                const next = [...(formData.projects || [])];
                                next[idx].description = e.target.value;
                                setFormData({ ...formData, projects: next });
                              }}
                              className="w-full p-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Live A4 Interactive Preview */}
              <div
                className={`w-full md:w-7/12 lg:w-8/12 bg-slate-200/70 p-4 sm:p-6 lg:p-8 overflow-y-auto flex items-start justify-center ${
                  mobileTab === "edit" ? "hidden md:flex" : "flex"
                }`}
              >
                {/* A4 Sheet Container */}
                <div className="w-full max-w-3xl transition-all duration-300">
                  <CVRenderView
                    data={formData}
                    templateId={selectedTemplate}
                    accentColor={accentColor}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Success Toast */}
        {saveToast && (
          <div className="absolute bottom-5 right-5 bg-zinc-900 text-white px-4 py-2.5 rounded-2xl shadow-xl font-bold text-xs flex items-center gap-2 animate-in slide-in-from-bottom-3 z-50">
            <CheckCircle2 className="w-4 h-4" />
            <span>Đã lưu CV thành công vào danh sách quản lý!</span>
          </div>
        )}
      </div>
    </div>
  );
}
