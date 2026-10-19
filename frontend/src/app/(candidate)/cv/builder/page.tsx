"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CV } from "@/types";
import { useAppStore } from "@/store/useAppStore";
import { CVRenderView, CVTemplateId } from "@/components/candidate/CVTemplates";
import {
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
  ArrowLeft,
  Check,
  Star,
  Download,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Maximize2,
  ChevronRight,
  ShieldCheck,
  Clock,
  ChevronDown,
  X
} from "lucide-react";

const COLOR_OPTIONS = [
  { name: "Emerald Green", hex: "#009951" },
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
  highlights: string[];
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
    highlights: ["Hiển thị thanh kỹ năng trực quan", "Khu vực Dự án công nghệ độc lập", "Tối ưu hóa từ khóa kỹ thuật"],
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
    highlights: ["Phông chữ Serif trang trọng", "Tập trung đo lường thành tựu kinh doanh", "Bố cục lãnh đạo uy tín"],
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
    highlights: ["Phong cách hiện đại phóng khoáng", "Nổi bật portfolio & sản phẩm", "Điểm nhấn thị giác cá tính"],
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
    highlights: ["Tương thích 100% phần mềm ATS", "Bố cục 1 cột kinh điển", "Tối đa hóa từ khóa chuyên môn"],
  },
];

const DEFAULT_DEMO_CV: CV["extractedData"] = {
  fullName: "Lê Quang Thành",
  title: "Kỹ sư Kỹ thuật Phần mềm (React / Next.js / AI)",
  email: "quangthanh@jobmatch.ai",
  phone: "+84 987 654 321",
  location: "TP. Hồ Chí Minh, Việt Nam",
  website: "https://quangthanh.dev",
  summary:
    "Kỹ sư Kỹ thuật Phần mềm với 2+ năm kinh nghiệm xây dựng ứng dụng web hiện đại (React, Next.js, TypeScript). Thành thạo tối ưu hóa hiệu năng, tích hợp mô hình ngôn ngữ lớn (Gemini, Claude) và thiết kế giao diện trực quan, đạt chuẩn trải nghiệm người dùng cao cấp.",
  skills: [
    "React / Next.js",
    "TypeScript",
    "Tailwind CSS",
    "Node.js",
    "RESTful API",
    "PostgreSQL",
    "Git / GitHub",
    "Prompt Engineering",
    "UI/UX Design",
    "Docker Basics",
  ],
  experience: [
    {
      role: "Frontend Developer (Part-time)",
      company: "TechNova Innovation",
      duration: "06/2024 - Hiện tại",
      description: [
        "Phát triển giao diện web dashboard so khớp ứng viên và nhà tuyển dụng bằng Next.js 15 và Tailwind CSS.",
        "Tối ưu Core Web Vitals, giảm thời gian load trang từ 2.4s xuống 1.1s.",
        "Tích hợp real-time API gợi ý việc làm thông minh với Gemini 2.5 Flash.",
      ],
    },
    {
      role: "Web Developer Intern",
      company: "VinaSoftware Corp",
      duration: "01/2024 - 05/2024",
      description: [
        "Xây dựng các component UI dùng chung và viết Unit Test với Jest.",
        "Tham gia tối ưu hóa responsive cho hơn 15 trang web thương mại điện tử.",
      ],
    },
  ],
  education: [
    {
      degree: "Kỹ sư Kỹ thuật Phần mềm (GPA: 3.52/4.0)",
      institution: "Đại học Tôn Đức Thắng (TDTU)",
      year: "2022 - 2026",
    },
  ],
  certifications: [
    "Meta Frontend Developer Professional Certificate (Coursera)",
    "HackerRank React & JavaScript Verified Badge",
  ],
  languages: ["Tiếng Việt (Bản ngữ)", "Tiếng Anh (IELTS 6.5)"],
  projects: [
    {
      name: "JobMatch AI Platform",
      tech: "Next.js 15, TypeScript, Tailwind CSS, Gemini API",
      description:
        "Nền tảng tuyển dụng thông minh với tính năng phân tích CV tự động, phỏng vấn giả lập AI và phòng tạo CV trực tuyến.",
    },
    {
      name: "Smart Portfolio Studio",
      tech: "React, Framer Motion, Vite",
      description:
        "Trang giới thiệu năng lực cá nhân với hiệu ứng mượt mà và chế độ tối ưu cho thiết bị di động.",
    },
  ],
};

function CVBuilderContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { cvs, candidate, addCV } = useAppStore();

  const urlTemplate = searchParams.get("template") as CVTemplateId | null;
  const urlCvId = searchParams.get("id");

  // View mode: 'gallery' to browse templates, 'editor' to edit CV
  const [viewMode, setViewMode] = useState<"gallery" | "editor">(
    urlTemplate || urlCvId ? "editor" : "gallery"
  );

  const [selectedCategory, setSelectedCategory] = useState<"all" | "tech" | "business" | "creative" | "ats">("all");
  const [selectedTemplate, setSelectedTemplate] = useState<CVTemplateId>(urlTemplate || "it-modern");
  const [accentColor, setAccentColor] = useState<string>("#009951");
  const [activeTab, setActiveTab] = useState<"personal" | "summary" | "experience" | "education" | "skills" | "projects">("personal");
  const [mobileView, setMobileView] = useState<"form" | "preview">("form");

  // CV Data State
  const [cvTitle, setCvTitle] = useState("CV Kỹ Sư Phần Mềm - " + candidate.name);
  const [formData, setFormData] = useState<CV["extractedData"]>(DEFAULT_DEMO_CV);

  // Zoom modal state for gallery
  const [previewModalTemplate, setPreviewModalTemplate] = useState<TemplateOption | null>(null);

  // Success toast state
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isAIOptimizing, setIsAIOptimizing] = useState(false);

  // Skill input helper
  const [newSkill, setNewSkill] = useState("");
  const [newCert, setNewCert] = useState("");

  // Sync with URL params if an existing CV is passed
  useEffect(() => {
    if (urlCvId) {
      const existing = cvs.find((c) => c.id === urlCvId);
      if (existing) {
        setCvTitle(existing.title || "CV của tôi");
        setFormData({
          fullName: existing.extractedData?.fullName || candidate.name,
          email: existing.extractedData?.email || candidate.email,
          phone: existing.extractedData?.phone || "+84 987 654 321",
          title: existing.extractedData?.title || "Chuyên viên",
          location: existing.extractedData?.location || "Việt Nam",
          website: existing.extractedData?.website || "",
          summary: existing.extractedData?.summary || "",
          skills: existing.extractedData?.skills || [],
          experience: existing.extractedData?.experience || [],
          education: existing.extractedData?.education || [],
          certifications: existing.extractedData?.certifications || [],
          languages: existing.extractedData?.languages || ["Tiếng Việt"],
          projects: existing.extractedData?.projects || [],
        });
        setViewMode("editor");
      }
    } else if (urlTemplate) {
      setSelectedTemplate(urlTemplate);
      setViewMode("editor");
    }
  }, [urlCvId, urlTemplate, cvs, candidate]);

  // Filter templates
  const filteredTemplates = TEMPLATE_OPTIONS.filter(
    (t) => selectedCategory === "all" || t.category === selectedCategory
  );

  // Handlers
  const handleSelectTemplateAndEdit = (tplId: CVTemplateId) => {
    setSelectedTemplate(tplId);
    setViewMode("editor");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleFillDemo = () => {
    setFormData(DEFAULT_DEMO_CV);
    setCvTitle("CV Kỹ Sư Phần Mềm - " + candidate.name);
  };

  const handleAIOptimizeSummary = () => {
    setIsAIOptimizing(true);
    setTimeout(() => {
      setFormData((prev) => ({
        ...prev,
        summary: `Kỹ sư Phần mềm năng động và đam mê đổi mới sáng tạo, có nền tảng vững chắc về ${
          formData.skills.slice(0, 4).join(", ") || "phát triển ứng dụng hiện đại"
        }. Chuyên sâu xây dựng hệ thống quy mô lớn, tối ưu hóa giao diện người dùng và tích hợp giải pháp AI đột phá. Tinh thần trách nhiệm cao, thích ứng nhanh với công nghệ mới và luôn hướng tới việc tạo ra giá trị bền vững cho doanh nghiệp.`,
      }));
      setIsAIOptimizing(false);
    }, 800);
  };

  const handleAddSkill = () => {
    if (!newSkill.trim()) return;
    if (!formData.skills.includes(newSkill.trim())) {
      setFormData((prev) => ({
        ...prev,
        skills: [...prev.skills, newSkill.trim()],
      }));
    }
    setNewSkill("");
  };

  const handleRemoveSkill = (idx: number) => {
    setFormData((prev) => ({
      ...prev,
      skills: prev.skills.filter((_, i) => i !== idx),
    }));
  };

  const handleAddCert = () => {
    if (!newCert.trim()) return;
    setFormData((prev) => ({
      ...prev,
      certifications: [...(prev.certifications || []), newCert.trim()],
    }));
    setNewCert("");
  };

  const handleRemoveCert = (idx: number) => {
    setFormData((prev) => ({
      ...prev,
      certifications: (prev.certifications || []).filter((_, i) => i !== idx),
    }));
  };

  const handleAddExperience = () => {
    setFormData((prev) => ({
      ...prev,
      experience: [
        ...prev.experience,
        {
          role: "Vị trí công việc mới",
          company: "Tên công ty",
          duration: "2024 - Hiện tại",
          description: ["Mô tả trách nhiệm và thành tựu công việc."],
        },
      ],
    }));
  };

  const handleRemoveExperience = (idx: number) => {
    setFormData((prev) => ({
      ...prev,
      experience: prev.experience.filter((_, i) => i !== idx),
    }));
  };

  const handleAddEducation = () => {
    setFormData((prev) => ({
      ...prev,
      education: [
        ...prev.education,
        {
          degree: "Cử nhân / Kỹ sư",
          institution: "Tên trường đại học / cao đẳng",
          year: "2022 - 2026",
        },
      ],
    }));
  };

  const handleRemoveEducation = (idx: number) => {
    setFormData((prev) => ({
      ...prev,
      education: prev.education.filter((_, i) => i !== idx),
    }));
  };

  const handleAddProject = () => {
    setFormData((prev) => ({
      ...prev,
      projects: [
        ...(prev.projects || []),
        {
          name: "Dự án mới",
          tech: "React, Node.js",
          description: "Mô tả tính năng và vai trò của bạn trong dự án.",
        },
      ],
    }));
  };

  const handleRemoveProject = (idx: number) => {
    setFormData((prev) => ({
      ...prev,
      projects: (prev.projects || []).filter((_, i) => i !== idx),
    }));
  };

  const handleSaveCV = () => {
    const newCv: CV = {
      id: `cv-created-${Date.now()}`,
      candidateId: candidate.id,
      title: cvTitle || "CV Chuyên Nghiệp Mới",
      fileName: `${cvTitle.toLowerCase().replace(/\s+/g, "_")}.pdf`,
      fileSize: "1.2 MB",
      uploadedAt: new Date().toISOString(),
      isPrimary: cvs.length === 0,
      extractedData: {
        ...formData,
      },
    };

    addCV(newCv);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 4000);
  };

  const handlePrintPDF = () => {
    window.print();
  };

  return (
    <div className="w-full min-h-screen bg-slate-50 flex flex-col">
      {/* ------------------------------------------------------------- */}
      {/* 1. MÀN HÌNH THƯ VIỆN MẪU CV (GALLERY MODE) */}
      {/* ------------------------------------------------------------- */}
      {viewMode === "gallery" && (
        <div className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
          {/* Breadcrumb */}
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-6">
            <Link href="/" className="hover:text-emerald-700">Trang chủ</Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <Link href="/cv" className="hover:text-emerald-700">Quản lý CV</Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-emerald-800 font-semibold">Kho Mẫu CV & Tạo CV Chuyên Nghiệp</span>
          </div>

          {/* Hero Banner Header */}
          <div className="bg-gradient-to-br from-emerald-900 via-[#005a30] to-emerald-950 rounded-2xl p-6 sm:p-10 text-white shadow-xl relative overflow-hidden mb-10">
            {/* Background geometric accents */}
            <div className="absolute top-0 right-0 w-96 h-96 bg-white/5 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
            <div className="absolute bottom-0 right-1/4 w-64 h-64 bg-emerald-400/10 rounded-full blur-2xl pointer-events-none" />

            <div className="relative z-10 max-w-3xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-xs font-semibold mb-4 backdrop-blur-md">
                <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
                <span>Tiêu chuẩn Doanh nghiệp Quốc tế & 100% Vượt qua ATS</span>
                <span className="px-2 py-0.5 bg-red-600 text-white text-[10px] font-black rounded-full uppercase tracking-wider animate-pulse shadow-xs">
                  MOCK
                </span>
              </div>
              <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-tight">
                Kho Mẫu CV Chuyên Nghiệp & Studio Tạo CV Thông Minh
              </h1>
              <p className="mt-4 text-emerald-100/90 text-sm sm:text-base leading-relaxed">
                Khám phá bộ sưu tập mẫu CV đỉnh cao được thiết kế riêng cho từng ngành nghề. Tùy biến màu sắc trực tiếp, điền dữ liệu nhanh chóng và xuất file PDF sắc nét hoàn toàn miễn phí.
              </p>

              {/* Quick USP Highlights */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mt-8 pt-6 border-t border-white/10 text-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-emerald-100 font-medium">Chuẩn ATS 100%</span>
                </div>
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                  <span className="text-emerald-100 font-medium">AI Viết tóm tắt</span>
                </div>
                <div className="flex items-center gap-2">
                  <Download className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-emerald-100 font-medium">Xuất PDF miễn phí</span>
                </div>
                <div className="flex items-center gap-2">
                  <Palette className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-emerald-100 font-medium">Tùy biến 5 tông màu</span>
                </div>
              </div>
            </div>
          </div>

          {/* Controls Bar: Category Filter + Color Theme Selector */}
          <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200/80 flex flex-col md:flex-row items-center justify-between gap-4 mb-8">
            {/* Category tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 scrollbar-none">
              {[
                { id: "all", label: "Tất cả mẫu (4)" },
                { id: "tech", label: "Công nghệ & IT" },
                { id: "business", label: "Doanh nghiệp & Quản lý" },
                { id: "creative", label: "Sáng tạo & UI/UX" },
                { id: "ats", label: "Chuẩn ATS Quốc Tế" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setSelectedCategory(tab.id as any)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    selectedCategory === tab.id
                      ? "bg-[#009951] text-white shadow-sm shadow-emerald-600/30"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Global Accent Color Switcher */}
            <div className="flex items-center gap-3 w-full md:w-auto justify-end border-t md:border-t-0 pt-3 md:pt-0 border-slate-100">
              <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5 shrink-0">
                <Palette className="w-4 h-4 text-[#009951]" />
                <span>Xem thử màu:</span>
              </span>
              <div className="flex items-center gap-1.5">
                {COLOR_OPTIONS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setAccentColor(c.hex)}
                    title={c.name}
                    className={`w-7 h-7 rounded-full border-2 transition-all cursor-pointer flex items-center justify-center ${
                      accentColor === c.hex
                        ? "border-slate-800 scale-110 shadow-md ring-2 ring-emerald-400"
                        : "border-white hover:scale-105 shadow-sm"
                    }`}
                    style={{ backgroundColor: c.hex }}
                  >
                    {accentColor === c.hex && <Check className="w-3.5 h-3.5 text-white" />}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Template Gallery Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredTemplates.map((template) => {
              const isSelected = selectedTemplate === template.id;

              return (
                <div
                  key={template.id}
                  className={`bg-white rounded-2xl border-2 transition-all duration-300 flex flex-col overflow-hidden group shadow-sm hover:shadow-xl hover:-translate-y-1.5 ${
                    isSelected ? "border-[#009951] ring-2 ring-emerald-500/20" : "border-slate-200 hover:border-emerald-300"
                  }`}
                >
                  {/* Visual Scaled A4 Preview Box */}
                  <div className="relative h-[380px] bg-slate-100 overflow-hidden flex justify-center border-b border-slate-100 group/preview">
                    {/* Live rendered scaled CV */}
                    <div className="w-[660px] transform scale-[0.44] origin-top pt-3 pointer-events-none select-none transition-transform duration-300 group-hover/preview:scale-[0.45]">
                      <CVRenderView
                        data={DEFAULT_DEMO_CV}
                        templateId={template.id}
                        accentColor={accentColor}
                      />
                    </div>

                    {/* Badge on top corner */}
                    <div className="absolute top-3 left-3 z-10">
                      <span className="px-2.5 py-1 bg-white/95 backdrop-blur-md text-emerald-800 text-[10px] font-extrabold rounded-full shadow-sm border border-emerald-100 flex items-center gap-1">
                        <span>{template.icon}</span>
                        <span>{template.badge}</span>
                      </span>
                    </div>

                    {/* Hover action overlay */}
                    <div className="absolute inset-0 bg-slate-900/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-3 p-4 backdrop-blur-[2px]">
                      <button
                        onClick={() => handleSelectTemplateAndEdit(template.id)}
                        className="w-full max-w-[200px] py-2.5 px-4 bg-[#009951] hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-lg flex items-center justify-center gap-2 cursor-pointer transition transform hover:scale-105"
                      >
                        <Sparkles className="w-4 h-4 text-emerald-200" />
                        <span>Dùng mẫu này</span>
                      </button>

                      <button
                        onClick={() => setPreviewModalTemplate(template)}
                        className="w-full max-w-[200px] py-2 px-4 bg-white/90 hover:bg-white text-slate-800 rounded-xl text-xs font-bold shadow-md flex items-center justify-center gap-2 cursor-pointer transition hover:bg-white"
                      >
                        <Eye className="w-4 h-4 text-slate-600" />
                        <span>Xem trước phóng to</span>
                      </button>
                    </div>
                  </div>

                  {/* Template Info Content */}
                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <h3 className="font-black text-slate-900 text-base group-hover:text-[#009951] transition">
                          {template.name}
                        </h3>
                        <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md shrink-0">
                          {template.tag}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed mb-3">
                        {template.description}
                      </p>

                      {/* Highlights */}
                      <div className="space-y-1.5 mb-4">
                        {template.highlights.map((h, i) => (
                          <div key={i} className="flex items-center gap-1.5 text-[11px] text-slate-500">
                            <Check className="w-3 h-3 text-[#009951] shrink-0" />
                            <span className="truncate">{h}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Bottom action */}
                    <div className="pt-3 border-t border-slate-100">
                      <div className="text-[10px] text-slate-400 font-medium mb-2.5">
                        <span className="font-semibold text-slate-600">Phù hợp:</span> {template.recommendedFor}
                      </div>

                      <button
                        onClick={() => handleSelectTemplateAndEdit(template.id)}
                        className="w-full py-2.5 px-3 bg-emerald-50 hover:bg-[#009951] text-[#009951] hover:text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer group/btn"
                      >
                        <span>Tạo CV với mẫu này</span>
                        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover/btn:translate-x-1" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Quick FAQ / Guide Section */}
          <div className="mt-14 bg-white rounded-2xl p-6 sm:p-8 border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#009951]" />
              <span>Tại sao nên sử dụng Trình tạo CV của JobMatch AI?</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-slate-600">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <h4 className="font-bold text-slate-900 mb-1 text-sm">1. Chuẩn ATS Quốc Tế</h4>
                <p>Mã nguồn HTML và CSS của mẫu được xây dựng tinh gọn, đảm bảo không bị lỗi font hay mất dữ liệu khi các hệ thống lọc tự động của nhà tuyển dụng quét qua.</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <h4 className="font-bold text-slate-900 mb-1 text-sm">2. AI Gợi Ý Tối Ưu</h4>
                <p>Tích hợp công nghệ AI phân tích từ khóa và gợi ý câu từ chuyên nghiệp, nâng cấp phần tóm tắt sự nghiệp để gây ấn tượng mạnh trong 6 giây đầu tiên.</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <h4 className="font-bold text-slate-900 mb-1 text-sm">3. Đồng Bộ Hệ Sinh Thái</h4>
                <p>CV được lưu trực tiếp vào tài khoản ứng viên, cho phép nộp đơn 1-Click vào các vị trí tuyển dụng hot và kích hoạt ngay buổi Phỏng vấn giả lập AI.</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 2. MÀN HÌNH SOẠN THẢO CV STUDIO (EDITOR MODE) */}
      {/* ------------------------------------------------------------- */}
      {viewMode === "editor" && (
        <div className="flex-1 flex flex-col w-full">
          {/* Top Sticky Action Bar */}
          <header className="sticky top-16 z-30 bg-white border-b border-slate-200 shadow-xs px-4 sm:px-6 py-2.5">
            <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-3">
              {/* Left: Back to Gallery + Title */}
              <div className="flex items-center gap-3 w-full md:w-auto">
                <button
                  type="button"
                  onClick={() => setViewMode("gallery")}
                  className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer flex items-center gap-1 text-xs font-semibold shrink-0"
                  title="Quay lại Kho Mẫu"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span className="hidden sm:inline">Kho Mẫu</span>
                </button>

                <div className="h-4 w-px bg-slate-200 hidden sm:block" />

                <div className="flex items-center gap-2 flex-1">
                  <input
                    type="text"
                    value={cvTitle}
                    onChange={(e) => setCvTitle(e.target.value)}
                    className="font-bold text-slate-800 text-sm bg-transparent hover:bg-slate-100 focus:bg-white px-2 py-1 rounded border border-transparent focus:border-emerald-500 focus:outline-none transition w-full sm:w-64 md:w-80"
                    placeholder="Đặt tên cho CV..."
                  />
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-[#009951] border border-emerald-200 shrink-0 hidden lg:inline">
                    {TEMPLATE_OPTIONS.find((t) => t.id === selectedTemplate)?.name}
                  </span>
                  <span className="px-1.5 py-0.5 bg-red-600 text-white text-[9px] font-black rounded-full uppercase tracking-wider animate-pulse shadow-xs shrink-0">
                    MOCK
                  </span>
                </div>
              </div>

              {/* Right: Template switch, Colors, Demo autofill, Save & Export */}
              <div className="flex items-center gap-2 w-full md:w-auto justify-end flex-wrap">
                {/* Template quick switcher */}
                <div className="relative">
                  <select
                    value={selectedTemplate}
                    onChange={(e) => setSelectedTemplate(e.target.value as CVTemplateId)}
                    aria-label="Chọn mẫu CV"
                    className="text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg px-2.5 py-1.5 cursor-pointer focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    {TEMPLATE_OPTIONS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Color swatches */}
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
                  {COLOR_OPTIONS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => setAccentColor(c.hex)}
                      title={c.name}
                      className={`w-5 h-5 rounded-full transition cursor-pointer flex items-center justify-center ${
                        accentColor === c.hex ? "ring-2 ring-emerald-500 scale-110" : "hover:scale-105"
                      }`}
                      style={{ backgroundColor: c.hex }}
                    >
                      {accentColor === c.hex && <Check className="w-3 h-3 text-white" />}
                    </button>
                  ))}
                </div>

                {/* Demo Autofill */}
                <button
                  type="button"
                  onClick={handleFillDemo}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition cursor-pointer flex items-center gap-1"
                  title="Điền tự động dữ liệu mẫu chuẩn"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                  <span className="hidden sm:inline">Dữ liệu mẫu</span>
                </button>

                {/* Print / PDF Button */}
                <button
                  type="button"
                  onClick={handlePrintPDF}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 shadow-2xs transition cursor-pointer flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-600" />
                  <span>In / PDF</span>
                </button>

                {/* Save CV Button */}
                <button
                  type="button"
                  onClick={handleSaveCV}
                  className="px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-[#009951] hover:bg-emerald-700 shadow-sm shadow-emerald-600/30 transition cursor-pointer flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Lưu CV</span>
                </button>
              </div>
            </div>

            {/* Mobile View Toggle Bar */}
            <div className="flex lg:hidden items-center justify-center gap-2 mt-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setMobileView("form")}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
                  mobileView === "form" ? "bg-[#009951] text-white" : "bg-slate-100 text-slate-600"
                }`}
              >
                ✏️ Chỉnh sửa nội dung
              </button>
              <button
                type="button"
                onClick={() => setMobileView("preview")}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
                  mobileView === "preview" ? "bg-[#009951] text-white" : "bg-slate-100 text-slate-600"
                }`}
              >
                👁️ Xem trước A4
              </button>
            </div>
          </header>

          {/* Success Toast Notification */}
          {saveSuccess && (
            <div className="fixed bottom-6 right-6 z-50 bg-emerald-900 text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-3 border border-emerald-700 animate-in fade-in slide-in-from-bottom-4 duration-300">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <p className="text-xs font-bold">Đã lưu CV thành công vào danh sách quản lý!</p>
                <div className="flex items-center gap-3 mt-1 text-[11px] text-emerald-200">
                  <Link href="/cv" className="underline font-semibold hover:text-white">
                    Xem tại Quản lý CV
                  </Link>
                  <span>•</span>
                  <Link href="/jobs" className="underline font-semibold hover:text-white">
                    Ứng tuyển việc làm ngay
                  </Link>
                </div>
              </div>
            </div>
          )}

          {/* Main Studio Area: Form + Live Preview */}
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 w-full flex-1">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* --------------------------------------------------- */}
              {/* Left Column: Form Editor (5 cols on lg) */}
              {/* --------------------------------------------------- */}
              <div
                className={`lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden ${
                  mobileView === "preview" ? "hidden lg:block" : "block"
                }`}
              >
                {/* Form Navigation Tabs */}
                <div className="flex items-center overflow-x-auto bg-slate-50 border-b border-slate-200 p-1.5 scrollbar-none gap-1">
                  {[
                    { id: "personal", label: "Cá nhân", icon: User },
                    { id: "summary", label: "Mục tiêu", icon: Sparkles },
                    { id: "experience", label: "Kinh nghiệm", icon: Briefcase },
                    { id: "education", label: "Học vấn", icon: GraduationCap },
                    { id: "skills", label: "Kỹ năng", icon: Layers },
                    { id: "projects", label: "Dự án", icon: FolderGit2 },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id as any)}
                        className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                          isActive
                            ? "bg-white text-[#009951] shadow-xs"
                            : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Tab 1: Thông tin cá nhân */}
                {activeTab === "personal" && (
                  <div className="p-5 space-y-4">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <User className="w-4 h-4 text-[#009951]" />
                      <span>Thông tin liên hệ & Giới thiệu cơ bản</span>
                    </h3>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Họ và tên <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={formData.fullName}
                          onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                          className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Chức danh mục tiêu <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={formData.title}
                          onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                          className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Email <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="email"
                            value={formData.email}
                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                            className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Số điện thoại <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={formData.phone}
                            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                            className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Địa điểm (Tỉnh / Thành phố)
                          </label>
                          <input
                            type="text"
                            value={formData.location}
                            onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                            className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Website / GitHub / LinkedIn
                          </label>
                          <input
                            type="text"
                            value={formData.website || ""}
                            onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                            placeholder="https://github.com/username"
                            className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Link ảnh đại diện (Avatar URL)
                        </label>
                        <input
                          type="text"
                          value={formData.avatar || ""}
                          onChange={(e) => setFormData({ ...formData, avatar: e.target.value })}
                          placeholder="https://images.unsplash.com/..."
                          className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Tab 2: Mục tiêu sự nghiệp */}
                {activeTab === "summary" && (
                  <div className="p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-[#009951]" />
                        <span>Tóm tắt nghề nghiệp & Mục tiêu</span>
                      </h3>

                      <button
                        type="button"
                        onClick={handleAIOptimizeSummary}
                        disabled={isAIOptimizing}
                        className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-[#009951] rounded-lg text-xs font-bold border border-emerald-200 transition cursor-pointer flex items-center gap-1"
                      >
                        <Sparkles className={`w-3.5 h-3.5 ${isAIOptimizing ? "animate-spin" : ""}`} />
                        <span>{isAIOptimizing ? "Đang viết lại..." : "AI Tối ưu hóa"}</span>
                      </button>
                    </div>

                    <div>
                      <textarea
                        rows={6}
                        value={formData.summary}
                        onChange={(e) => setFormData({ ...formData, summary: e.target.value })}
                        className="w-full text-xs p-3 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 leading-relaxed"
                        placeholder="Giới thiệu điểm mạnh, kinh nghiệm cốt lõi và định hướng phát triển sự nghiệp..."
                      />
                      <p className="text-[11px] text-slate-400 mt-1.5">
                        💡 Mẹo: Viết súc tích từ 3-5 câu, tập trung vào kết quả định lượng và giá trị bạn đóng góp cho tổ chức.
                      </p>
                    </div>
                  </div>
                )}

                {/* Tab 3: Kinh nghiệm làm việc */}
                {activeTab === "experience" && (
                  <div className="p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <Briefcase className="w-4 h-4 text-[#009951]" />
                        <span>Kinh nghiệm công tác</span>
                      </h3>
                      <button
                        type="button"
                        onClick={handleAddExperience}
                        className="px-2.5 py-1 bg-[#009951] text-white rounded-lg text-xs font-bold hover:bg-emerald-700 transition cursor-pointer flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Thêm</span>
                      </button>
                    </div>

                    <div className="space-y-4">
                      {formData.experience.map((exp, idx) => (
                        <div key={idx} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5 relative">
                          <button
                            type="button"
                            onClick={() => handleRemoveExperience(idx)}
                            className="absolute top-3 right-3 text-slate-400 hover:text-rose-600 transition cursor-pointer p-1"
                            title="Xóa vị trí này"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pr-6">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Chức danh</label>
                              <input
                                type="text"
                                value={exp.role}
                                onChange={(e) => {
                                  const updated = [...formData.experience];
                                  updated[idx].role = e.target.value;
                                  setFormData({ ...formData, experience: updated });
                                }}
                                className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Công ty</label>
                              <input
                                type="text"
                                value={exp.company}
                                onChange={(e) => {
                                  const updated = [...formData.experience];
                                  updated[idx].company = e.target.value;
                                  setFormData({ ...formData, experience: updated });
                                }}
                                className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Thời gian</label>
                            <input
                              type="text"
                              value={exp.duration}
                              onChange={(e) => {
                                const updated = [...formData.experience];
                                updated[idx].duration = e.target.value;
                                setFormData({ ...formData, experience: updated });
                              }}
                              placeholder="06/2023 - Hiện tại"
                              className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Mô tả đóng góp & thành tựu (mỗi dòng 1 gạch đầu dòng)</label>
                            <textarea
                              rows={3}
                              value={exp.description.join("\n")}
                              onChange={(e) => {
                                const updated = [...formData.experience];
                                updated[idx].description = e.target.value.split("\n").filter((l) => l.trim() !== "");
                                setFormData({ ...formData, experience: updated });
                              }}
                              className="w-full text-xs p-2.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500 leading-relaxed"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Tab 4: Học vấn */}
                {activeTab === "education" && (
                  <div className="p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <GraduationCap className="w-4 h-4 text-[#009951]" />
                        <span>Học vấn & Bằng cấp</span>
                      </h3>
                      <button
                        type="button"
                        onClick={handleAddEducation}
                        className="px-2.5 py-1 bg-[#009951] text-white rounded-lg text-xs font-bold hover:bg-emerald-700 transition cursor-pointer flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Thêm</span>
                      </button>
                    </div>

                    <div className="space-y-4">
                      {formData.education.map((edu, idx) => (
                        <div key={idx} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5 relative">
                          <button
                            type="button"
                            onClick={() => handleRemoveEducation(idx)}
                            className="absolute top-3 right-3 text-slate-400 hover:text-rose-600 transition cursor-pointer p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Bằng cấp / Ngành học</label>
                            <input
                              type="text"
                              value={edu.degree}
                              onChange={(e) => {
                                const updated = [...formData.education];
                                updated[idx].degree = e.target.value;
                                setFormData({ ...formData, education: updated });
                              }}
                              className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Trường đào tạo</label>
                              <input
                                type="text"
                                value={edu.institution}
                                onChange={(e) => {
                                  const updated = [...formData.education];
                                  updated[idx].institution = e.target.value;
                                  setFormData({ ...formData, education: updated });
                                }}
                                className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Niên khóa / Tốt nghiệp</label>
                              <input
                                type="text"
                                value={edu.year}
                                onChange={(e) => {
                                  const updated = [...formData.education];
                                  updated[idx].year = e.target.value;
                                  setFormData({ ...formData, education: updated });
                                }}
                                className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Tab 5: Kỹ năng & Chứng chỉ */}
                {activeTab === "skills" && (
                  <div className="p-5 space-y-5">
                    {/* Skills list */}
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 mb-2.5">
                        <Layers className="w-4 h-4 text-[#009951]" />
                        <span>Kỹ năng chuyên môn</span>
                      </h3>

                      <div className="flex items-center gap-2 mb-3">
                        <input
                          type="text"
                          value={newSkill}
                          onChange={(e) => setNewSkill(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleAddSkill())}
                          placeholder="Nhập tên kỹ năng (vd: Next.js, Figma, SQL)..."
                          className="flex-1 text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={handleAddSkill}
                          className="px-3 py-2 bg-[#009951] text-white text-xs font-bold rounded-lg hover:bg-emerald-700 transition cursor-pointer"
                        >
                          Thêm
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto p-1 bg-slate-50 rounded-lg border border-slate-200">
                        {formData.skills.map((skill, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 text-slate-800 text-xs rounded-md shadow-2xs group"
                          >
                            <span>{skill}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveSkill(idx)}
                              className="text-slate-400 hover:text-rose-500 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Certifications */}
                    <div className="pt-4 border-t border-slate-100">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 mb-2.5">
                        <Star className="w-4 h-4 text-amber-500" />
                        <span>Chứng chỉ quốc tế</span>
                      </h3>

                      <div className="flex items-center gap-2 mb-3">
                        <input
                          type="text"
                          value={newCert}
                          onChange={(e) => setNewCert(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleAddCert())}
                          placeholder="Tên chứng chỉ (vd: AWS Solutions Architect)..."
                          className="flex-1 text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={handleAddCert}
                          className="px-3 py-2 bg-[#009951] text-white text-xs font-bold rounded-lg hover:bg-emerald-700 transition cursor-pointer"
                        >
                          Thêm
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        {(formData.certifications || []).map((cert, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700"
                          >
                            <span>{cert}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveCert(idx)}
                              className="text-slate-400 hover:text-rose-500 cursor-pointer p-0.5"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Tab 6: Dự án công nghệ */}
                {activeTab === "projects" && (
                  <div className="p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <FolderGit2 className="w-4 h-4 text-[#009951]" />
                        <span>Dự án thực tế & Portfolio</span>
                      </h3>
                      <button
                        type="button"
                        onClick={handleAddProject}
                        className="px-2.5 py-1 bg-[#009951] text-white rounded-lg text-xs font-bold hover:bg-emerald-700 transition cursor-pointer flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Thêm</span>
                      </button>
                    </div>

                    <div className="space-y-4">
                      {(formData.projects || []).map((proj, idx) => (
                        <div key={idx} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5 relative">
                          <button
                            type="button"
                            onClick={() => handleRemoveProject(idx)}
                            className="absolute top-3 right-3 text-slate-400 hover:text-rose-600 transition cursor-pointer p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Tên dự án</label>
                            <input
                              type="text"
                              value={proj.name}
                              onChange={(e) => {
                                const updated = [...(formData.projects || [])];
                                updated[idx].name = e.target.value;
                                setFormData({ ...formData, projects: updated });
                              }}
                              className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Công nghệ sử dụng</label>
                            <input
                              type="text"
                              value={proj.tech}
                              onChange={(e) => {
                                const updated = [...(formData.projects || [])];
                                updated[idx].tech = e.target.value;
                                setFormData({ ...formData, projects: updated });
                              }}
                              placeholder="React, Next.js, Node.js, AI..."
                              className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Mô tả & Đóng góp chính</label>
                            <textarea
                              rows={2}
                              value={proj.description}
                              onChange={(e) => {
                                const updated = [...(formData.projects || [])];
                                updated[idx].description = e.target.value;
                                setFormData({ ...formData, projects: updated });
                              }}
                              className="w-full text-xs p-2.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500 leading-relaxed"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* --------------------------------------------------- */}
              {/* Right Column: Live A4 Preview Studio (7 cols on lg) */}
              {/* --------------------------------------------------- */}
              <div
                className={`lg:col-span-7 bg-slate-200/70 p-4 sm:p-6 rounded-2xl border border-slate-300/80 sticky top-32 max-h-[calc(100vh-140px)] overflow-y-auto ${
                  mobileView === "form" ? "hidden lg:block" : "block"
                }`}
              >
                {/* Preview Header status */}
                <div className="flex items-center justify-between mb-4 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="font-bold text-slate-700">Khổ chuẩn A4 • Cập nhật trực tiếp</span>
                  </div>
                  <div className="text-[11px] text-slate-500 hidden sm:block">
                    Tỷ lệ in 100% không vỡ nét
                  </div>
                </div>

                {/* The A4 Canvas Sheet */}
                <div className="flex justify-center">
                  <div className="w-full max-w-[700px] shadow-2xl transition-all">
                    <CVRenderView
                      data={formData}
                      templateId={selectedTemplate}
                      accentColor={accentColor}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 3. ZOOM PREVIEW MODAL CHO GALLERY */}
      {/* ------------------------------------------------------------- */}
      {previewModalTemplate && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal header */}
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <span className="text-xl">{previewModalTemplate.icon}</span>
                <div>
                  <h3 className="text-base font-bold text-slate-900">{previewModalTemplate.name}</h3>
                  <p className="text-xs text-slate-500">{previewModalTemplate.tag} • Khuyên dùng cho {previewModalTemplate.recommendedFor}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPreviewModalTemplate(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 cursor-pointer transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal preview body */}
            <div className="p-6 bg-slate-200 overflow-y-auto flex justify-center flex-1">
              <div className="w-full max-w-[640px] shadow-xl">
                <CVRenderView
                  data={DEFAULT_DEMO_CV}
                  templateId={previewModalTemplate.id}
                  accentColor={accentColor}
                />
              </div>
            </div>

            {/* Modal footer */}
            <div className="p-4 border-t border-slate-200 bg-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-600">Màu sắc:</span>
                <div className="flex items-center gap-1.5">
                  {COLOR_OPTIONS.map((c) => (
                    <button
                      key={c.hex}
                      onClick={() => setAccentColor(c.hex)}
                      className={`w-6 h-6 rounded-full border transition cursor-pointer flex items-center justify-center ${
                        accentColor === c.hex ? "ring-2 ring-emerald-500 scale-110" : ""
                      }`}
                      style={{ backgroundColor: c.hex }}
                    >
                      {accentColor === c.hex && <Check className="w-3.5 h-3.5 text-white" />}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewModalTemplate(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const tId = previewModalTemplate.id;
                    setPreviewModalTemplate(null);
                    handleSelectTemplateAndEdit(tId);
                  }}
                  className="px-5 py-2 bg-[#009951] hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-500/25 transition cursor-pointer flex items-center gap-2"
                >
                  <Sparkles className="w-4 h-4 text-emerald-200" />
                  <span>Dùng mẫu này để tạo CV</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CVBuilderPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full min-h-[60vh] flex items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-slate-500 font-medium">Đang tải Kho Mẫu & Studio CV...</p>
          </div>
        </div>
      }
    >
      <CVBuilderContent />
    </Suspense>
  );
}
