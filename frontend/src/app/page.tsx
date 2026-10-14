"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { CompanyMarquee } from "@/components/shared/CompanyMarquee";
import {
  Search,
  MapPin,
  Sparkles,
  ArrowRight,
  Briefcase,
  UploadCloud,
  CheckCircle2,
  Users,
  Building2,
  Calendar,
  Clock,
  Laptop,
  Palette,
  Calculator,
  TrendingUp,
  Scale,
  Landmark,
  Paintbrush,
  Send,
  SlidersHorizontal,
  ChevronRight,
  ArrowDown
} from "lucide-react";

export default function HomePage() {
  const router = useRouter();
  const { language } = useAppStore();
  const isVi = language === "vi";

  const [searchTitle, setSearchTitle] = useState("");
  const [searchLocation, setSearchLocation] = useState("TP. Hồ Chí Minh");
  const [selectedFilter, setSelectedFilter] = useState("all");

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(
      `/jobs?query=${encodeURIComponent(searchTitle)}&location=${encodeURIComponent(
        searchLocation === "Tất cả" ? "" : searchLocation
      )}`
    );
  };

  // 8 Categories with vibrant, accurate, fresh photographic images
  const categories = [
    {
      name: isVi ? "Kỹ sư CNTT & Lập trình" : "IT & Software Engineering",
      count: isVi ? "140+ Việc làm" : "140+ Jobs",
      image: "https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=600&auto=format&fit=crop&q=80",
      query: "Engineer",
      tag: isVi ? "Công nghệ cao" : "Tech",
    },
    {
      name: isVi ? "Quản lý & Điều hành" : "Management & Executive",
      count: isVi ? "65+ Việc làm" : "65+ Jobs",
      image: "https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=600&auto=format&fit=crop&q=80",
      query: "Manager",
      tag: isVi ? "Lãnh đạo" : "Leadership",
    },
    {
      name: isVi ? "Sáng tạo & Thiết kế số" : "Digital & UI/UX Creative",
      count: isVi ? "80+ Việc làm" : "80+ Jobs",
      image: "https://images.unsplash.com/photo-1581291518655-9523c93269c3?w=600&auto=format&fit=crop&q=80",
      query: "Creative",
      tag: isVi ? "Thiết kế số" : "UI/UX",
    },
    {
      name: isVi ? "Kế toán & Kiểm toán" : "Accounting & Financial Audit",
      count: isVi ? "45+ Việc làm" : "45+ Jobs",
      image: "https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=600&auto=format&fit=crop&q=80",
      query: "Accounting",
      tag: isVi ? "Tài chính" : "Audit",
    },
    {
      name: isVi ? "Kinh doanh & Tiếp thị" : "Sales & Growth Marketing",
      count: isVi ? "75+ Việc làm" : "75+ Jobs",
      image: "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=600&auto=format&fit=crop&q=80",
      query: "Marketing",
      tag: isVi ? "Tăng trưởng" : "Growth",
    },
    {
      name: isVi ? "Pháp chế & Luật Doanh nghiệp" : "Corporate Legal & Law",
      count: isVi ? "25+ Việc làm" : "25+ Jobs",
      image: "https://images.unsplash.com/photo-1589829545856-d10d557cf95f?w=600&auto=format&fit=crop&q=80",
      query: "Legal",
      tag: isVi ? "Pháp chế" : "Legal",
    },
    {
      name: isVi ? "Tài chính & Fintech số" : "Fintech & Digital Banking",
      count: isVi ? "90+ Việc làm" : "90+ Jobs",
      image: "https://images.unsplash.com/photo-1563986768609-322da13575f3?w=600&auto=format&fit=crop&q=80",
      query: "Fintech",
      tag: isVi ? "Fintech" : "Fintech",
    },
    {
      name: isVi ? "Thiết kế & Nghệ thuật Thị giác" : "Visual Arts & Brand Design",
      count: isVi ? "60+ Việc làm" : "60+ Jobs",
      image: "https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=600&auto=format&fit=crop&q=80",
      query: "Design",
      tag: isVi ? "Nghệ thuật" : "Art",
    },
  ];

  // 8 Popular Jobs from design mockup
  const popularJobs = [
    {
      id: "job-1",
      title: isVi ? "Kỹ sư Lập trình Frontend Cao cấp" : "Senior Frontend Engineer",
      company: "TechNova Solutions",
      companyLogo: "https://images.unsplash.com/photo-1549923746-c502d488b3ea?w=100&auto=format&fit=crop&q=80",
      location: "TP. Hồ Chí Minh",
      date: isVi ? "Hạn nộp: 15/10/2026" : "Deadline: 15/10/2026",
      type: "Full Time",
      salary: isVi ? "25 - 42 triệu" : "$1,000 - $1,800",
      matchScore: 94,
      skills: ["React", "Next.js", "TypeScript"],
    },
    {
      id: "job-2",
      title: isVi ? "Kỹ sư Ứng dụng Web AI & LLM" : "AI Web App Engineer",
      company: "FPT Software & AI Hub",
      companyLogo: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=100&auto=format&fit=crop&q=80",
      location: "TP. Hồ Chí Minh",
      date: isVi ? "Hạn nộp: 30/10/2026" : "Deadline: 30/10/2026",
      type: "Full Time",
      salary: isVi ? "20 - 35 triệu" : "$800 - $1,500",
      matchScore: 89,
      skills: ["LLM", "Next.js", "Gemini API"],
    },
    {
      id: "job-3",
      title: isVi ? "Lập trình viên Web Fullstack" : "Fullstack Web Developer",
      company: "VNG Corporation",
      companyLogo: "https://images.unsplash.com/photo-1551836022-deb4988cc6c0?w=100&auto=format&fit=crop&q=80",
      location: isVi ? "Quận 7, TP. HCM" : "District 7, HCMC",
      date: isVi ? "Hạn nộp: 05/10/2026" : "Deadline: 05/10/2026",
      type: "Full Time",
      salary: isVi ? "28 - 45 triệu" : "$1,200 - $1,900",
      matchScore: 88,
      skills: ["React", "Node.js", "PostgreSQL"],
    },
    {
      id: "job-5",
      title: isVi ? "Chuyên viên Thiết kế Giao diện UI/UX" : "Product UI/UX Designer",
      company: "MoMo (M_Service)",
      companyLogo: "https://images.unsplash.com/photo-1557804506-669a67965ba0?w=100&auto=format&fit=crop&q=80",
      location: "TP. Hồ Chí Minh",
      date: isVi ? "Hạn nộp: 10/10/2026" : "Deadline: 10/10/2026",
      type: "Hybrid",
      salary: isVi ? "22 - 38 triệu" : "$900 - $1,600",
      matchScore: 72,
      skills: ["Figma", "UI/UX", "Design Systems"],
    },
    {
      id: "job-4",
      title: isVi ? "Kỹ sư Học máy & Dữ liệu lớn" : "Machine Learning / Data Engineer",
      company: "VinAI Research",
      companyLogo: "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=100&auto=format&fit=crop&q=80",
      location: isVi ? "Hà Nội / Làm từ xa" : "Hanoi / Remote",
      date: isVi ? "Hạn nộp: 30/09/2026" : "Deadline: 30/09/2026",
      type: "Remote",
      salary: isVi ? "40 - 70 triệu" : "$1,600 - $2,800",
      matchScore: 58,
      skills: ["Python", "Vector DB", "MLOps"],
    },
    {
      id: "job-6",
      title: isVi ? "Kỹ sư Lập trình Di động React Native" : "Mobile React Native Engineer",
      company: "Shopee Tech Hub",
      companyLogo: "https://images.unsplash.com/photo-1551650975-87deedd944c3?w=100&auto=format&fit=crop&q=80",
      location: "TP. Hồ Chí Minh",
      date: isVi ? "Hạn nộp: 25/10/2026" : "Deadline: 25/10/2026",
      type: "Full Time",
      salary: isVi ? "26 - 42 triệu" : "$1,100 - $1,750",
      matchScore: 91,
      skills: ["React Native", "TypeScript", "iOS/Android"],
    },
    {
      id: "job-7",
      title: isVi ? "Chuyên viên Đám mây & DevOps" : "Cloud & DevOps Specialist",
      company: "Viettel AI & Cyber",
      companyLogo: "https://images.unsplash.com/photo-1563986768609-322da13575f3?w=100&auto=format&fit=crop&q=80",
      location: "TP. Hồ Chí Minh",
      date: isVi ? "Hạn nộp: 18/10/2026" : "Deadline: 18/10/2026",
      type: "Hybrid",
      salary: isVi ? "24 - 40 triệu" : "$1,000 - $1,700",
      matchScore: 85,
      skills: ["Docker", "Kubernetes", "AWS CI/CD"],
    },
    {
      id: "job-8",
      title: isVi ? "Chuyên viên Thiết kế Nhận diện Thương hiệu" : "Brand Identity & Visual Designer",
      company: "Creative Studio",
      companyLogo: "https://images.unsplash.com/photo-1626785774573-4b799315345d?w=100&auto=format&fit=crop&q=80",
      location: "TP. Hồ Chí Minh",
      date: isVi ? "Hạn nộp: 20/10/2026" : "Deadline: 20/10/2026",
      type: "Full Time",
      salary: isVi ? "18 - 30 triệu" : "$750 - $1,250",
      matchScore: 80,
      skills: ["Brand Guidelines", "Illustrator", "Figma"],
    },
  ];

  return (
    <div className="flex-1 flex flex-col bg-[#F9FBFA] text-slate-900">
      {/* 1. HERO SECTION (DesignCrafe Style) */}
      <section className="relative pt-8 sm:pt-14 pb-16 px-4 sm:px-6 lg:px-8 overflow-hidden">
        {/* Soft Background Tint Blur */}
        <div className="absolute top-0 right-0 w-[550px] h-[550px] bg-emerald-100/40 rounded-full blur-3xl pointer-events-none -z-10" />
        <div className="absolute top-1/3 left-0 w-[400px] h-[400px] bg-amber-100/30 rounded-full blur-3xl pointer-events-none -z-10" />

        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left Column: Heading & Search Box (7 cols) */}
          <div className="lg:col-span-7 space-y-6">
            {/* Top Pill Badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
              <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                {isVi ? "Mới" : "New"}
              </span>
              <span>{isVi ? "Kết nối việc làm thông minh cùng JobMatch" : "Smart job matching powered by JobMatch"}</span>
            </div>

            {/* Main Headline with Highlight Accent */}
            <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.12]">
              {isVi ? (
                <>
                  Tìm Kiếm <span className="text-emerald-600">Công Việc Tốt Nhất</span> <br />
                  Dành Cho Bạn Tại Đây.
                </>
              ) : (
                <>
                  Find The <span className="text-emerald-600">Best Job</span> <br />
                  For You Here.
                </>
              )}
            </h1>

            {/* Description */}
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-xl">
              {isVi
                ? "Hệ thống so khớp hồ sơ ứng viên và yêu cầu tuyển dụng thông minh bằng trí tuệ nhân tạo. Đánh giá mức độ tương thích đa chiều, phân tích khoảng cách kỹ năng và rèn luyện phỏng vấn thích ứng chuyên sâu."
                : "Intelligent CV & JD semantic matching powered by LLMs. Multi-criteria compatibility scoring, skill gap diagnostics, and adaptive mock interview training."}
            </p>

            {/* Unified Search Pill Bar */}
            <form
              onSubmit={handleSearch}
              className="bg-white p-2 sm:p-2.5 rounded-2xl sm:rounded-full border border-slate-200 shadow-xl shadow-slate-200/50 flex flex-col sm:flex-row items-center gap-2 max-w-2xl"
            >
              {/* Job Title Input */}
              <div className="flex items-center gap-2 px-4 py-2 w-full sm:w-1/2">
                <Briefcase className="w-4 h-4 text-emerald-600 shrink-0" />
                <input
                  type="text"
                  value={searchTitle}
                  onChange={(e) => setSearchTitle(e.target.value)}
                  placeholder={isVi ? "Vị trí, kỹ năng: UI/UX, React, AI..." : "Job title, skill: UI/UX, React, AI..."}
                  className="w-full text-xs sm:text-sm bg-transparent outline-hidden text-slate-800 placeholder-slate-400"
                />
              </div>

              <div className="hidden sm:block w-px h-8 bg-slate-200" />

              {/* Location Select */}
              <div className="flex items-center gap-2 px-4 py-2 w-full sm:w-2/5">
                <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
                <select
                  value={searchLocation}
                  onChange={(e) => setSearchLocation(e.target.value)}
                  className="w-full text-xs sm:text-sm bg-transparent outline-hidden text-slate-700 cursor-pointer"
                >
                  <option value="TP. Hồ Chí Minh">TP. Hồ Chí Minh</option>
                  <option value="Hà Nội">Hà Nội</option>
                  <option value="Remote">{isVi ? "Làm việc từ xa" : "Remote Only"}</option>
                  <option value="Tất cả">{isVi ? "Tất cả địa điểm" : "All Locations"}</option>
                </select>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                className="w-full sm:w-auto px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold rounded-xl sm:rounded-full shadow-md shadow-emerald-600/25 transition flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Search className="w-4 h-4" />
                <span>{isVi ? "Tìm kiếm" : "Search"}</span>
              </button>
            </form>

            {/* Popular Search Tags */}
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              <span className="text-slate-400 font-medium">{isVi ? "Từ khóa phổ biến:" : "Popular Searches:"}</span>
              {[
                { vi: "Thiết kế UI/UX", en: "UI/UX Design" },
                { vi: "Lập trình React", en: "Frontend React" },
                { vi: "Kỹ sư AI", en: "AI Engineer" },
                { vi: "Lập trình Node.js", en: "Node.js" },
                { vi: "Lập trình Di động Flutter", en: "Flutter Mobile" },
              ].map((tag) => (
                <button
                  key={tag.en}
                  type="button"
                  onClick={() => router.push(`/jobs?query=${encodeURIComponent(isVi ? tag.vi : tag.en)}`)}
                  className="px-3 py-1 bg-white hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 rounded-full border border-slate-200 text-[11px] font-medium transition cursor-pointer"
                >
                  {isVi ? tag.vi : tag.en}
                </button>
              ))}
            </div>
          </div>

          {/* Right Column: Hero Visual Graphic with Organic Shapes (5 cols) */}
          <div className="lg:col-span-5 relative flex items-center justify-center pt-4 lg:pt-0">
            {/* Background Organic Shapes */}
            <div className="relative w-full max-w-[300px] sm:max-w-[380px] h-[390px] sm:h-[480px]">
              {/* Back Green Arch Shape */}
              <div className="absolute top-6 right-0 w-56 sm:w-72 h-72 sm:h-96 rounded-t-full bg-emerald-500 -z-10 transform translate-x-2 sm:translate-x-4" />

              {/* Warm Peach/Orange Crescent Accent Shape */}
              <div className="absolute -bottom-4 -left-4 w-36 sm:w-44 h-36 sm:h-44 rounded-full bg-gradient-to-tr from-orange-500 to-amber-400 -z-10" />
              <div className="absolute -top-4 left-4 sm:left-6 w-16 sm:w-20 h-16 sm:h-20 rounded-full bg-amber-400/80 -z-10" />

              {/* Professional Character Image with Rounded Frame */}
              <div className="w-full h-full rounded-[36px] sm:rounded-[40px] overflow-hidden border-4 border-white shadow-2xl relative bg-emerald-100">
                <img
                  src="https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=700&auto=format&fit=crop&q=80"
                  alt="Professional candidate"
                  className="w-full h-full object-cover object-top"
                />
              </div>

              {/* Floating Profile Card: "Lê Quang Thành • Software Engineer" */}
              <div className="absolute -bottom-4 right-0 sm:-bottom-5 sm:-right-6 bg-white rounded-2xl p-3 sm:p-4 shadow-xl border border-slate-100 flex items-center gap-2.5 sm:gap-3 animate-in fade-in slide-in-from-bottom duration-500 max-w-[calc(100%+16px)] sm:max-w-none">
                <img
                  src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80"
                  alt="Candidate avatar"
                  className="w-9 h-9 sm:w-11 sm:h-11 rounded-full object-cover border border-emerald-300 shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="font-bold text-xs text-slate-900 truncate">Lê Quang Thành</h3>
                  <p className="text-[10px] text-slate-500 truncate">{isVi ? "Kỹ sư Phần mềm" : "Software Engineer"}</p>
                  <span className="inline-block mt-0.5 px-2 py-0.2 rounded-full text-[9px] font-black bg-emerald-100 text-emerald-800">
                    {isVi ? "94% Điểm AI" : "94% Match"}
                  </span>
                </div>
                <Link
                  href="/jobs"
                  className="ml-auto px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] font-bold transition shadow-xs shrink-0"
                >
                  {isVi ? "Tuyển" : "Hire"}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. INFINITE COMPANY MARQUEE */}
      <CompanyMarquee />

      {/* 3. BROWSE JOBS CATEGORY (8 Rounded Cards with Mint/Emerald Icon Containers) */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">
        <div className="text-left mb-10">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            {isVi ? (
              <>Danh Mục <span className="text-emerald-600">Ngành Nghề</span> Tuyển Dụng</>
            ) : (
              <>Browse Jobs <span className="text-emerald-600">Category</span></>
            )}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            {isVi
              ? "Khám phá các vị trí công việc theo danh mục nghề nghiệp phổ biến nhất hiện nay"
              : "Explore career opportunities across the most in-demand professional sectors"}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6">
          {categories.map((cat, idx) => {
            return (
              <div
                key={idx}
                onClick={() => router.push(`/jobs?query=${encodeURIComponent(cat.query)}`)}
                className="bg-white hover:bg-emerald-50/30 rounded-3xl border border-slate-200/80 hover:border-emerald-300 shadow-xs hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer group flex flex-col overflow-hidden p-3.5 sm:p-4"
              >
                {/* Vibrant Career Photo Container */}
                <div className="relative w-full h-32 sm:h-36 rounded-2xl overflow-hidden mb-3.5 bg-slate-100 shadow-2xs">
                  <img
                    src={cat.image}
                    alt={cat.name}
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = "https://images.unsplash.com/photo-1542744094-3a31f272c490?w=600&auto=format&fit=crop&q=80";
                    }}
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                  />
                  {/* Subtle Gradient Shadow for Readability */}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent opacity-85 group-hover:opacity-65 transition-opacity" />
                  
                  {/* Top-Left Category Pill Tag */}
                  <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/95 text-slate-900 backdrop-blur-xs shadow-2xs">
                    {cat.tag}
                  </span>

                  {/* Bottom-Left Job Count Badge */}
                  <span className="absolute bottom-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#009951] text-white shadow-xs">
                    {cat.count}
                  </span>
                </div>

                {/* Content Details */}
                <div className="flex-1 flex flex-col justify-between">
                  <h3 className="font-bold text-xs sm:text-sm text-slate-900 group-hover:text-[#009951] transition-colors leading-snug line-clamp-2">
                    {cat.name}
                  </h3>
                  <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-semibold text-[#009951]">
                    <span>{isVi ? "Xem việc làm" : "Explore"}</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. POPULAR JOB HERE (Grid of 8 Job Cards) */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full bg-white rounded-3xl border border-slate-200/80 shadow-xs mb-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {isVi ? (
                <>Việc Làm <span className="text-emerald-600">Thịnh Hành</span> Hôm Nay</>
              ) : (
                <>Popular <span className="text-emerald-600">Job</span> Here</>
              )}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              {isVi
                ? "Các vị trí tuyển dụng nhận được nhiều lượt quan tâm và có điểm tương thích cao"
                : "Top opportunities with high candidate compatibility scores and active hiring"}
            </p>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-full text-xs font-semibold">
            {[
              { id: "all", label: isVi ? "Tất cả" : "All" },
              { id: "Full Time", label: isVi ? "Toàn thời gian" : "Full Time" },
              { id: "Remote", label: isVi ? "Làm từ xa" : "Remote" },
              { id: "Match ≥ 85%", label: isVi ? "Độ phù hợp ≥ 85%" : "Match ≥ 85%" },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelectedFilter(f.id)}
                className={`px-3.5 py-1.5 rounded-full transition cursor-pointer ${
                  selectedFilter === f.id
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* 8 Job Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {popularJobs
            .filter((j) => {
              if (selectedFilter === "Full Time") return j.type === "Full Time";
              if (selectedFilter === "Remote") return j.type === "Remote";
              if (selectedFilter === "Match ≥ 85%") return j.matchScore >= 85;
              return true;
            })
            .map((job) => (
              <div
                key={job.id}
                className="bg-slate-50/50 hover:bg-white p-5 rounded-3xl border border-slate-200 hover:border-emerald-300 hover:shadow-md transition-all duration-200 flex flex-col justify-between space-y-4 group"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <img
                      src={job.companyLogo}
                      alt={job.company}
                      className="w-12 h-12 rounded-2xl object-cover border border-slate-200 shadow-2xs"
                    />
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200">
                      {job.matchScore}% {isVi ? "Tương thích" : "Match"}
                    </span>
                  </div>

                  <h3 className="font-bold text-sm text-slate-900 group-hover:text-emerald-600 transition-colors mt-3 line-clamp-1">
                    {job.title}
                  </h3>
                  <p className="text-xs text-slate-600 font-medium">{job.company}</p>
                  <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                    <MapPin className="w-3 h-3" />
                    <span>{job.location}</span>
                  </p>
                </div>

                <div className="space-y-3 pt-3 border-t border-slate-200/60">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-emerald-600">{job.salary}</span>
                    <span className="px-2 py-0.5 bg-slate-200/70 text-slate-700 text-[10px] font-semibold rounded">
                      {isVi ? (job.type === "Full Time" ? "Toàn thời gian" : job.type === "Remote" ? "Làm từ xa" : "Linh hoạt") : job.type}
                    </span>
                  </div>

                  <Link
                    href={`/jobs`}
                    className="w-full py-2 bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white font-bold text-xs rounded-xl transition text-center block shadow-2xs"
                  >
                    {isVi ? "Ứng tuyển ngay" : "Apply Now"}
                  </Link>
                </div>
              </div>
            ))}
        </div>

        {/* View All & Pagination */}
        <div className="mt-10 flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t border-slate-100">
          <Link
            href="/jobs"
            className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1.5"
          >
            <span>{isVi ? "Xem toàn bộ việc làm trên hệ thống" : "Explore all open jobs"}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>

          <div className="flex items-center gap-1 text-xs font-bold">
            <span className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
              1
            </span>
            <span className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center hover:bg-slate-200 cursor-pointer">
              2
            </span>
            <span className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center hover:bg-slate-200 cursor-pointer">
              3
            </span>
            <span className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center hover:bg-slate-200 cursor-pointer">
              4
            </span>
          </div>
        </div>
      </section>

      {/* 5. FOLLOW OUR STEPS, WE WILL HELP YOU (3 Simple Steps) */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full mb-16">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight leading-tight">
            {isVi ? (
              <>3 Bước Đơn Giản, <br />Chúng Tôi Đồng Hành Cùng Bạn</>
            ) : (
              <>Follow our Steps, We <br />Will Help You</>
            )}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-2">
            {isVi
              ? "Hành trình 3 bước thông minh cùng JobMatch để chạm tới công việc mơ ước đúng năng lực"
              : "Our 3-step smart pipeline helps you land your dream opportunity with confidence"}
          </p>
        </div>

        {/* Relative Container for Steps and Connection Arrows */}
        <div className="relative">
          {/* Desktop connecting dashed line behind cards */}
          <div className="hidden md:block absolute top-1/2 left-[16%] right-[16%] h-0.5 border-t-2 border-dashed border-emerald-200/90 -translate-y-1/2 z-0 pointer-events-none" />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-6 lg:gap-8 relative z-10">
            {/* Step 1 */}
            <div className="relative group bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-300 text-center flex flex-col items-center">
              {/* Large Background Watermark in Bottom Corner (Never collides with header or text) */}
              <span className="absolute bottom-3 right-4 text-6xl font-black text-slate-100/60 select-none pointer-events-none group-hover:text-emerald-50/80 transition-colors -z-0">
                01
              </span>

              {/* Step Pill Badge */}
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/80 text-xs font-black mb-3 shadow-2xs whitespace-nowrap">
                <span className="w-5 h-5 rounded-full bg-[#009951] text-white flex items-center justify-center text-[10px] font-black shrink-0">
                  1
                </span>
                <span>{isVi ? "Bước 01" : "Step 01"}</span>
              </div>

              {/* Icon */}
              <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-[#009951] flex items-center justify-center shadow-2xs border border-emerald-100 my-2 group-hover:scale-105 transition-transform">
                <UploadCloud className="w-8 h-8" />
              </div>

              {/* Title */}
              <h3 className="font-bold text-base text-slate-900 mt-1">
                {isVi ? "Tạo Hồ Sơ & Tải CV" : "Create Your Resume"}
              </h3>

              {/* Description */}
              <p className="text-xs text-slate-500 leading-relaxed max-w-xs flex-1 my-2 relative z-10">
                {isVi
                  ? "Tải lên tệp CV của bạn, hệ thống AI sẽ tự động phân tích và trích xuất kinh nghiệm cùng toàn bộ kỹ năng."
                  : "Upload your resume in PDF/DOCX. AI automatically extracts verified competencies."}
              </p>

              {/* Action Link */}
              <Link href="/cv" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#009951] hover:underline pt-2 relative z-10">
                <span>{isVi ? "Quản lý CV ngay" : "Manage CVs now"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>

              {/* Desktop Arrow to Step 2 */}
              <div className="hidden md:flex absolute -right-3.5 lg:-right-4.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 lg:w-9 lg:h-9 rounded-full bg-white border-2 border-[#009951] shadow-md items-center justify-center text-[#009951] group-hover:scale-110 transition-transform">
                <ArrowRight className="w-4 h-4 stroke-[2.5]" />
              </div>
            </div>

            {/* Mobile Arrow 1 -> 2 */}
            <div className="md:hidden flex justify-center -my-2 z-20">
              <div className="w-8 h-8 rounded-full bg-white border-2 border-[#009951] text-[#009951] flex items-center justify-center shadow-sm">
                <ArrowDown className="w-4 h-4 stroke-[2.5]" />
              </div>
            </div>

            {/* Step 2 */}
            <div className="relative group bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-300 text-center flex flex-col items-center">
              {/* Large Background Watermark in Bottom Corner */}
              <span className="absolute bottom-3 right-4 text-6xl font-black text-slate-100/60 select-none pointer-events-none group-hover:text-teal-50/80 transition-colors -z-0">
                02
              </span>

              {/* Step Pill Badge */}
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200/80 text-xs font-black mb-3 shadow-2xs whitespace-nowrap">
                <span className="w-5 h-5 rounded-full bg-teal-600 text-white flex items-center justify-center text-[10px] font-black shrink-0">
                  2
                </span>
                <span>{isVi ? "Bước 02" : "Step 02"}</span>
              </div>

              {/* Icon */}
              <div className="w-16 h-16 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center shadow-2xs border border-teal-100 my-2 group-hover:scale-105 transition-transform">
                <Sparkles className="w-8 h-8" />
              </div>

              {/* Title */}
              <h3 className="font-bold text-base text-slate-900 mt-1">
                {isVi ? "So Khớp AI & Phỏng Vấn Thử" : "Apply For Your Jobs"}
              </h3>

              {/* Description */}
              <p className="text-xs text-slate-500 leading-relaxed max-w-xs flex-1 my-2 relative z-10">
                {isVi
                  ? "Xem điểm tương thích năng lực, kiểm tra các kỹ năng còn thiếu và nộp hồ sơ trực tuyến chỉ với một chạm."
                  : "Evaluate multi-criteria Match Score, analyze skill gaps, and apply online in 1 click."}
              </p>

              {/* Action Link */}
              <Link href="/jobs" className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 hover:underline pt-2 relative z-10">
                <span>{isVi ? "Khám phá việc làm" : "Explore open jobs"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>

              {/* Desktop Arrow to Step 3 */}
              <div className="hidden md:flex absolute -right-3.5 lg:-right-4.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 lg:w-9 lg:h-9 rounded-full bg-white border-2 border-[#009951] shadow-md items-center justify-center text-[#009951] group-hover:scale-110 transition-transform">
                <ArrowRight className="w-4 h-4 stroke-[2.5]" />
              </div>
            </div>

            {/* Mobile Arrow 2 -> 3 */}
            <div className="md:hidden flex justify-center -my-2 z-20">
              <div className="w-8 h-8 rounded-full bg-white border-2 border-[#009951] text-[#009951] flex items-center justify-center shadow-sm">
                <ArrowDown className="w-4 h-4 stroke-[2.5]" />
              </div>
            </div>

            {/* Step 3 */}
            <div className="relative group bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-300 text-center flex flex-col items-center">
              {/* Large Background Watermark in Bottom Corner */}
              <span className="absolute bottom-3 right-4 text-6xl font-black text-slate-100/60 select-none pointer-events-none group-hover:text-cyan-50/80 transition-colors -z-0">
                03
              </span>

              {/* Step Pill Badge */}
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-50 text-cyan-800 border border-cyan-200/80 text-xs font-black mb-3 shadow-2xs whitespace-nowrap">
                <span className="w-5 h-5 rounded-full bg-cyan-600 text-white flex items-center justify-center text-[10px] font-black shrink-0">
                  3
                </span>
                <span>{isVi ? "Bước 03" : "Step 03"}</span>
              </div>

              {/* Icon */}
              <div className="w-16 h-16 rounded-2xl bg-cyan-50 text-cyan-600 flex items-center justify-center shadow-2xs border border-cyan-100 my-2 group-hover:scale-105 transition-transform">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              {/* Title */}
              <h3 className="font-bold text-base text-slate-900 mt-1">
                {isVi ? "Chinh Phục Phỏng Vấn & Nhận Offer" : "Hired Now & Interview"}
              </h3>

              {/* Description */}
              <p className="text-xs text-slate-500 leading-relaxed max-w-xs flex-1 my-2 relative z-10">
                {isVi
                  ? "Tham gia các buổi phỏng vấn giả lập thích ứng, nhận phản hồi tức thì và tự tin nhận lời mời nhận việc."
                  : "Practice with adaptive AI mock interviews, get instant feedback, and secure offers."}
              </p>

              {/* Action Link */}
              <Link href="/interview" className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-700 hover:underline pt-2 relative z-10">
                <span>{isVi ? "Luyện phỏng vấn ngay" : "Practice interview"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 6. GET CANDIDATES PEOPLE (Mindmap Talent Network) */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full bg-white rounded-3xl border border-slate-200/80 shadow-xs mb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 space-y-4">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight leading-tight">
              {isVi ? (
                <>Mạng Lưới <span className="text-emerald-600">Ứng Viên Tài Năng</span></>
              ) : (
                <>Get <span className="text-emerald-600">Candidates People</span></>
              )}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {isVi
                ? "Dành cho các nhà tuyển dụng và doanh nghiệp: Tiếp cận mạng lưới hơn 10,000+ nhân sự tài năng đã được AI thẩm định và xếp hạng theo năng lực thực chiến."
                : "For recruiters and companies: Access 10,000+ talent profiles pre-screened and ranked by AI."}
            </p>
            <div className="pt-2 flex items-center gap-3">
              <Link
                href="/recruiter/applicants"
                className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-bold shadow-md shadow-emerald-600/20 transition"
              >
                {isVi ? "Khám phá kho ứng viên ngay" : "Explore Talent Network"}
              </Link>
            </div>
          </div>

          {/* Interactive Mindmap Visual */}
          <div className="lg:col-span-7 bg-slate-50/70 p-6 sm:p-8 rounded-3xl border border-slate-200 relative overflow-hidden flex items-center justify-center min-h-[300px]">
            <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 relative z-10">
              {[
                { name: isVi ? "Thiết kế Đồ họa" : "Graphic Designer", img: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100" },
                { name: isVi ? "Thiết kế UI/UX" : "UI/UX Designer", img: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100" },
                { name: isVi ? "Biên tập Nội dung" : "Content Writer", img: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100" },
                { name: isVi ? "Quản lý Dự án" : "Product Manager", img: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100" },
                { name: isVi ? "Lập trình Frontend" : "Frontend Dev", img: "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100" },
              ].map((c, i) => (
                <div key={i} className="flex flex-col items-center bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs hover:scale-105 transition">
                  <img src={c.img} alt={c.name} className="w-12 h-12 rounded-full object-cover border-2 border-emerald-400" />
                  <span className="mt-2 text-[10px] font-bold text-slate-800">{c.name}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 7. LET'S BUILD OUR DREAM TOGETHER (Bottom CTA Section) */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full mb-16">
        <div className="bg-gradient-to-br from-emerald-50 via-teal-50/40 to-white rounded-3xl border-2 border-emerald-200/80 p-8 sm:p-14 shadow-lg grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5 relative flex justify-center">
            <div className="w-64 sm:w-72 h-80 sm:h-96 rounded-[36px] overflow-hidden border-4 border-white shadow-xl relative bg-emerald-200">
              <img
                src="https://images.unsplash.com/photo-1522202176988-66273c2fd55f?w=600&auto=format&fit=crop&q=80"
                alt="Students & Candidates"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <h2 className="text-3xl sm:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight">
              {isVi ? (
                <>
                  Cùng Nhau Xây Dựng <span className="text-emerald-600">Sự Nghiệp</span> <br />
                  Mơ Ước Của Bạn.
                </>
              ) : (
                <>
                  Let&apos;s Build Our <span className="text-emerald-600">Dream</span> <br />
                  Together.
                </>
              )}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-lg">
              {isVi
                ? "Đồng hành cùng nền tảng JobMatch để bứt phá sự nghiệp trong kỷ nguyên trí tuệ nhân tạo. Trải nghiệm hệ thống kết nối việc làm và luyện phỏng vấn thế hệ mới ngay hôm nay."
                : "Partner with JobMatch to accelerate your career in the AI era. Experience next-generation job matching and adaptive interview training today."}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Link
                href="/jobs"
                className="px-6 py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs sm:text-sm font-bold shadow-lg shadow-emerald-600/25 transition"
              >
                {isVi ? "Đăng ký tài khoản ngay" : "Create Free Account"}
              </Link>
              <Link
                href="/recruiter/dashboard"
                className="px-5 py-3.5 bg-white hover:bg-slate-100 text-slate-800 rounded-2xl text-xs sm:text-sm font-semibold border border-slate-200 transition"
              >
                {isVi ? "Dành cho Nhà tuyển dụng" : "For Recruiters"}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
