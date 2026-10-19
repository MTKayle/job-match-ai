"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  ArrowRight,
  X,
  Briefcase,
  MapPin,
  DollarSign,
  Bookmark,
  CheckCircle2,
  ExternalLink,
  ChevronRight
} from "lucide-react";
import { formatSalary } from "@/lib/utils";

interface JobPreview {
  id: string;
  title: string;
  company: string;
  companyLogo: string;
  location: string;
  salary: string;
  matchScore: number;
  tags: string[];
}

interface CategoryItem {
  id: string;
  name: string;
  count: string;
  tag: string;
  image: string;
  query: string;
  description: string;
  jobs: JobPreview[];
}

const CATEGORIES: CategoryItem[] = [
  {
    id: "branding",
    name: "Branding",
    count: "38+ việc làm",
    tag: "Brand Identity",
    image: "https://images.unsplash.com/photo-1626785774573-4b799315345d?w=500&auto=format&fit=crop&q=80",
    query: "Branding",
    description: "Thiết kế nhận diện thương hiệu, hệ thống hình ảnh và chiến lược thương hiệu doanh nghiệp.",
    jobs: [
      {
        id: "job-brand-1",
        title: "Senior Brand Identity Designer",
        company: "TechNova Brand Studio",
        companyLogo: "https://images.unsplash.com/photo-1549923746-c502d488b3ea?w=100&auto=format&fit=crop&q=80",
        location: "TP. Hồ Chí Minh (Hybrid)",
        salary: "20 - 35 triệu VND",
        matchScore: 82,
        tags: ["Brand Guidelines", "Figma", "Illustrator", "Design Systems"],
      },
      {
        id: "job-brand-2",
        title: "Visual & Creative Lead",
        company: "VNG Studio",
        companyLogo: "https://images.unsplash.com/photo-1551836022-deb4988cc6c0?w=100&auto=format&fit=crop&q=80",
        location: "Quận 7, TP. HCM",
        salary: "30 - 50 triệu VND",
        matchScore: 78,
        tags: ["Creative Direction", "Typography", "Branding"],
      },
    ],
  },
  {
    id: "mobile",
    name: "Mobile",
    count: "65+ việc làm",
    tag: "iOS / Android / Flutter",
    image: "https://images.unsplash.com/photo-1551650975-87deedd944c3?w=500&auto=format&fit=crop&q=80",
    query: "Mobile",
    description: "Phát triển ứng dụng di động native và đa nền tảng với hàng triệu lượt tải.",
    jobs: [
      {
        id: "job-mobile-1",
        title: "Senior Mobile Engineer (React Native / Flutter)",
        company: "MoMo (M_Service)",
        companyLogo: "https://images.unsplash.com/photo-1557804506-669a67965ba0?w=100&auto=format&fit=crop&q=80",
        location: "TP. Hồ Chí Minh (Hybrid)",
        salary: "28 - 45 triệu VND",
        matchScore: 89,
        tags: ["React Native", "Flutter", "TypeScript", "Mobile UI"],
      },
      {
        id: "job-mobile-2",
        title: "iOS Swift Developer (Fintech App)",
        company: "TechNova Mobile",
        companyLogo: "https://images.unsplash.com/photo-1549923746-c502d488b3ea?w=100&auto=format&fit=crop&q=80",
        location: "TP. Hồ Chí Minh",
        salary: "25 - 40 triệu VND",
        matchScore: 84,
        tags: ["Swift", "SwiftUI", "Combine", "iOS SDK"],
      },
    ],
  },
  {
    id: "typography",
    name: "Typography",
    count: "25+ việc làm",
    tag: "Lettering & Editorial",
    image: "https://images.unsplash.com/photo-1541701494587-cb58502866ab?w=500&auto=format&fit=crop&q=80",
    query: "Typography",
    description: "Thiết kế kiểu chữ, bố cục biên tập nghệ thuật và xuất bản kỹ thuật số cao cấp.",
    jobs: [
      {
        id: "job-typo-1",
        title: "Editorial & Typography Designer",
        company: "Creative Media House",
        companyLogo: "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=100&auto=format&fit=crop&q=80",
        location: "Hà Nội / Remote",
        salary: "18 - 28 triệu VND",
        matchScore: 75,
        tags: ["Typography", "Layout Design", "InDesign", "Font Design"],
      },
    ],
  },
  {
    id: "product-design",
    name: "Product Design",
    count: "80+ việc làm",
    tag: "UI/UX & Design Systems",
    image: "https://images.unsplash.com/photo-1581291518857-4e27b48ff24e?w=500&auto=format&fit=crop&q=80",
    query: "Design",
    description: "Nghiên cứu trải nghiệm người dùng, thiết kế Design System và giao diện sản phẩm số.",
    jobs: [
      {
        id: "job-5",
        title: "Product UI/UX Designer (Design System & Web App)",
        company: "MoMo (M_Service)",
        companyLogo: "https://images.unsplash.com/photo-1557804506-669a67965ba0?w=100&auto=format&fit=crop&q=80",
        location: "TP. Hồ Chí Minh (Hybrid)",
        salary: "22 - 38 triệu VND",
        matchScore: 72,
        tags: ["Figma", "UI/UX", "Design Systems", "Prototyping"],
      },
      {
        id: "job-pd-2",
        title: "Lead Product Designer (SaaS Platform)",
        company: "TechNova Innovation",
        companyLogo: "https://images.unsplash.com/photo-1549923746-c502d488b3ea?w=100&auto=format&fit=crop&q=80",
        location: "TP. Hồ Chí Minh",
        salary: "35 - 55 triệu VND",
        matchScore: 86,
        tags: ["Figma", "User Research", "Web App UI", "Analytics"],
      },
    ],
  },
  {
    id: "print",
    name: "Print",
    count: "30+ việc làm",
    tag: "Packaging & Print Production",
    image: "https://images.unsplash.com/photo-1527061011665-3652c757a4d4?w=500&auto=format&fit=crop&q=80",
    query: "Print",
    description: "Bao bì sản phẩm, ấn phẩm in ấn thương mại và quy trình chế bản hiện đại.",
    jobs: [
      {
        id: "job-print-1",
        title: "Packaging & Production Graphic Designer",
        company: "VinaBeverage Innovation",
        companyLogo: "https://images.unsplash.com/photo-1551836022-deb4988cc6c0?w=100&auto=format&fit=crop&q=80",
        location: "Bình Dương / TP. HCM",
        salary: "16 - 25 triệu VND",
        matchScore: 70,
        tags: ["Packaging", "Print Production", "Illustrator", "3D Mockup"],
      },
    ],
  },
  {
    id: "illustration",
    name: "Illustration",
    count: "45+ việc làm",
    tag: "2D / 3D Vector & Character",
    image: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=500&auto=format&fit=crop&q=80",
    query: "Illustration",
    description: "Minh họa nhân vật 2D/3D, concept art và đồ họa tương tác cho game và ứng dụng web.",
    jobs: [
      {
        id: "job-illu-1",
        title: "2D/3D Concept Artist & Illustrator",
        company: "VNG Games Studio",
        companyLogo: "https://images.unsplash.com/photo-1551836022-deb4988cc6c0?w=100&auto=format&fit=crop&q=80",
        location: "Quận 7, TP. HCM",
        salary: "20 - 36 triệu VND",
        matchScore: 81,
        tags: ["Digital Art", "Blender", "Photoshop", "Character Design"],
      },
    ],
  },
  {
    id: "animation",
    name: "Animation",
    count: "40+ việc làm",
    tag: "Motion Graphics & Three.js",
    image: "https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?w=500&auto=format&fit=crop&q=80",
    query: "Animation",
    description: "Hiệu ứng chuyển động vi mô (Micro-interactions), Motion Graphic và trải nghiệm web 3D.",
    jobs: [
      {
        id: "job-anim-1",
        title: "Motion Designer & 3D Interactive Web",
        company: "TechNova Labs",
        companyLogo: "https://images.unsplash.com/photo-1549923746-c502d488b3ea?w=100&auto=format&fit=crop&q=80",
        location: "TP. Hồ Chí Minh (Hybrid)",
        salary: "22 - 38 triệu VND",
        matchScore: 85,
        tags: ["After Effects", "Three.js", "Lottie", "Framer Motion"],
      },
    ],
  },
  {
    id: "web-design",
    name: "Web Design & Frontend",
    count: "140+ việc làm",
    tag: "React / Next.js / Tailwind",
    image: "https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?w=500&auto=format&fit=crop&q=80",
    query: "Frontend",
    description: "Lập trình giao diện web hiện đại, tối ưu hiệu năng Core Web Vitals và tích hợp API.",
    jobs: [
      {
        id: "job-1",
        title: "Senior / Middle Frontend Engineer (React, Next.js)",
        company: "TechNova Solutions",
        companyLogo: "https://images.unsplash.com/photo-1549923746-c502d488b3ea?w=100&auto=format&fit=crop&q=80",
        location: "TP. Hồ Chí Minh (Hybrid)",
        salary: "25 - 42 triệu VND",
        matchScore: 94,
        tags: ["React", "Next.js", "TypeScript", "Tailwind CSS"],
      },
      {
        id: "job-2",
        title: "AI Web Application Engineer (GenAI & LLM Integration)",
        company: "FPT Software & AI Hub",
        companyLogo: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=100&auto=format&fit=crop&q=80",
        location: "TP. Hồ Chí Minh (Hybrid)",
        salary: "20 - 35 triệu VND",
        matchScore: 89,
        tags: ["React", "Next.js", "Gemini API", "LLM"],
      },
    ],
  },
];

export function CategoryCarousel() {
  const [selectedCategory, setSelectedCategory] = useState<CategoryItem | null>(null);

  // Duplicate list to create smooth infinite marquee track
  const marqueeItems = [...CATEGORIES, ...CATEGORIES];

  const handleCardClick = (cat: CategoryItem) => {
    if (selectedCategory?.id === cat.id) {
      setSelectedCategory(null); // toggle close if clicked again
    } else {
      setSelectedCategory(cat);
    }
  };

  return (
    <section className="py-12 bg-slate-50/70 border-b border-slate-200/80 overflow-hidden relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-6 gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-blue-600 uppercase tracking-wider mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Khám phá Cơ hội Nghề nghiệp</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900">
              Tuyển dụng theo Lĩnh vực & Chuyên môn
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Bấm vào bất kỳ lĩnh vực nào bên dưới để khám phá ngay các việc làm phù hợp và điểm tương thích AI
            </p>
          </div>

          {selectedCategory && (
            <button
              onClick={() => setSelectedCategory(null)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 flex items-center gap-1 self-start sm:self-auto"
            >
              <X className="w-3.5 h-3.5" />
              <span>Đóng xem việc làm</span>
            </button>
          )}
        </div>
      </div>

      {/* Running Marquee Cards Track */}
      <div className="relative w-full overflow-hidden mb-2">
        {/* Left Fade Mask */}
        <div className="absolute left-0 top-0 bottom-0 w-16 sm:w-32 bg-gradient-to-r from-slate-50/90 via-slate-50/50 to-transparent z-10 pointer-events-none" />
        {/* Right Fade Mask */}
        <div className="absolute right-0 top-0 bottom-0 w-16 sm:w-32 bg-gradient-to-l from-slate-50/90 via-slate-50/50 to-transparent z-10 pointer-events-none" />

        {/* Animated Marquee Flex Container */}
        <div className="animate-marquee-cards flex items-center gap-6 py-4 px-2">
          {marqueeItems.map((item, index) => {
            const isSelected = selectedCategory?.id === item.id;
            return (
              <div
                key={`${item.id}-${index}`}
                onClick={() => handleCardClick(item)}
                className="group shrink-0 w-[210px] sm:w-[230px] flex flex-col cursor-pointer transition-all duration-300"
              >
                {/* Stacked Card Outline Effect */}
                <div className="relative">
                  {/* Secondary Layer Behind (Stacked effect as in screenshot) */}
                  <div
                    className={`absolute -top-1.5 -right-1.5 w-full h-full rounded-2xl border transition-all duration-300 -z-10 ${
                      isSelected
                        ? "bg-blue-600 border-blue-600 -top-2 -right-2 ring-4 ring-blue-500/20"
                        : "bg-gradient-to-tr from-slate-200 to-indigo-100/50 border-slate-200/80 group-hover:-top-2 group-hover:-right-2"
                    }`}
                  />

                  {/* Main Card */}
                  <div
                    className={`aspect-[4/3] w-full rounded-2xl overflow-hidden bg-slate-900 border transition-all duration-300 relative shadow-sm ${
                      isSelected
                        ? "border-blue-600 ring-2 ring-blue-500 shadow-md scale-102"
                        : "border-slate-200 group-hover:border-blue-400 group-hover:shadow-md"
                    }`}
                  >
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-full h-full object-cover group-hover:scale-108 transition-transform duration-500"
                    />

                    {/* Gradient Overlay */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/10 opacity-70 group-hover:opacity-40 transition-opacity" />

                    {/* Tag badge */}
                    <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md text-[9px] font-bold bg-black/50 backdrop-blur-md text-white border border-white/20">
                      {item.tag}
                    </span>

                    {/* Action Icon */}
                    <div
                      className={`absolute bottom-2.5 right-2.5 w-7 h-7 rounded-full flex items-center justify-center transition-all duration-200 shadow-sm ${
                        isSelected
                          ? "bg-blue-600 text-white scale-110"
                          : "bg-white text-slate-900 opacity-0 group-hover:opacity-100 transform translate-y-1 group-hover:translate-y-0"
                      }`}
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </div>
                  </div>
                </div>

                {/* Name & Count */}
                <div className="mt-2.5 px-1 flex items-center justify-between">
                  <div>
                    <h3
                      className={`font-extrabold text-xs sm:text-sm tracking-tight transition-colors ${
                        isSelected ? "text-blue-600 font-black" : "text-slate-900 group-hover:text-blue-600"
                      }`}
                    >
                      {item.name}
                    </h3>
                    <p className="text-[10px] text-slate-400 font-medium">{item.count}</p>
                  </div>
                  {isSelected && (
                    <span className="w-2 h-2 rounded-full bg-blue-600 animate-ping" />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* EXPANDABLE RELATED JOBS PANEL (Appears when user clicks any card) */}
      {selectedCategory && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-6 animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="bg-white rounded-3xl border-2 border-blue-500/30 p-6 sm:p-8 shadow-xl shadow-blue-500/5 relative">
            {/* Close button */}
            <button
              onClick={() => setSelectedCategory(null)}
              className="absolute top-5 right-5 p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Panel Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100 mb-6">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-black text-xl border border-blue-100 shadow-2xs">
                  <Briefcase className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg sm:text-xl font-bold text-slate-900">
                      Việc làm nổi bật: {selectedCategory.name}
                    </h3>
                    <span className="px-2.5 py-0.5 bg-blue-100 text-blue-800 text-[11px] font-bold rounded-full">
                      {selectedCategory.count}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">{selectedCategory.description}</p>
                </div>
              </div>

              <Link
                href={`/jobs?query=${encodeURIComponent(selectedCategory.query)}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 transition self-start sm:self-auto"
              >
                <span>Xem tất cả trên trang Việc làm</span>
                <ChevronRight className="w-4 h-4" />
              </Link>
            </div>

            {/* Matching Jobs Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {selectedCategory.jobs.map((job) => (
                <div
                  key={job.id}
                  className="bg-slate-50/60 hover:bg-white p-5 rounded-2xl border border-slate-200/90 hover:border-blue-400 hover:shadow-md transition-all duration-200 flex flex-col justify-between gap-4 group"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <img
                        src={job.companyLogo}
                        alt={job.company}
                        className="w-12 h-12 rounded-xl object-cover border border-slate-200 shadow-2xs shrink-0"
                      />
                      <div>
                        <h4 className="font-bold text-sm text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-1">
                          {job.title}
                        </h4>
                        <p className="text-xs text-slate-600 font-medium">{job.company}</p>
                        <p className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            {job.location}
                          </span>
                          <span>•</span>
                          <span className="text-emerald-600 font-bold">{job.salary}</span>
                        </p>
                      </div>
                    </div>

                    {/* Match Score Badge */}
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0 shadow-2xs">
                      <Sparkles className="w-3 h-3" />
                      {job.matchScore}% Match
                    </span>
                  </div>

                  {/* Tags */}
                  <div className="flex flex-wrap gap-1.5">
                    {job.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 bg-white text-slate-600 text-[10px] font-medium rounded-md border border-slate-200 shadow-2xs"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  {/* Bottom Actions */}
                  <div className="flex items-center justify-between pt-3 border-t border-slate-200/60">
                    <Link
                      href={`/interview/new?jobId=job-1`}
                      className="text-xs text-purple-700 hover:text-purple-900 font-semibold flex items-center gap-1"
                    >
                      <Sparkles className="w-3 h-3 text-purple-600" />
                      <span>Luyện phỏng vấn AI</span>
                    </Link>

                    <Link
                      href={`/jobs`}
                      className="flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-800 hover:underline"
                    >
                      <span>Xem & Ứng tuyển</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
