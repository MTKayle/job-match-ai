"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  X,
  Briefcase,
  Sparkles,
  Building2,
  MapPin,
  ArrowRight,
  Tag,
  TrendingUp,
  CheckCircle2,
  Flame,
  ShieldCheck,
  ExternalLink,
  Layers
} from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { formatSalary } from "@/lib/utils";
import { listPublicJobsApi } from "@/lib/api/job";

// Official Brand Logos
export const BRAND_LOGOS: Record<string, string> = {
  fpt: "/images/companies/fpt.svg",
  shopee: "/images/companies/shopee.svg",
  viettel: "/images/companies/viettel.svg",
  vinfast: "/images/companies/vinfast.svg",
  vinai: "/images/companies/vinfast.svg",
  techcombank: "/images/companies/techcombank.png",
  mbbank: "/images/companies/mbbank.png",
  vng: "/images/companies/vng.svg",
  momo: "/images/companies/momo.svg",
  samsung: "/images/companies/samsung.svg",
  grab: "/images/companies/grab.svg",
  vietcombank: "/images/companies/vietcombank.svg",
  vpbank: "/images/companies/vpbank.svg",
  mwg: "/images/companies/mwg.png",
  tiki: "/images/companies/tiki.png",
  highlands: "/images/companies/highlands.svg",
  pharmacity: "/images/companies/pharmacity.svg",
  unilever: "/images/companies/unilever.svg",
  honda: "/images/companies/honda.svg",
};

export function resolveCompanyLogo(companyName: string, brand?: string, fallback?: string): string {
  if (brand && BRAND_LOGOS[brand.toLowerCase()]) {
    return BRAND_LOGOS[brand.toLowerCase()];
  }
  const lower = companyName.toLowerCase();
  for (const [key, logoPath] of Object.entries(BRAND_LOGOS)) {
    if (lower.includes(key)) {
      return logoPath;
    }
  }
  if (fallback && fallback.startsWith("data:image")) {
    return fallback;
  }
  return "/images/companies/fpt.svg";
}

// Top hiring enterprises with authentic logo images
export const TOP_SEARCH_COMPANIES = [
  { name: "FPT Software", brand: "fpt", logo: "/images/companies/fpt.svg", jobsCount: 38, field: "Công nghệ thông tin" },
  { name: "Shopee Vietnam", brand: "shopee", logo: "/images/companies/shopee.svg", jobsCount: 24, field: "E-Commerce & Tech" },
  { name: "Ví MoMo", brand: "momo", logo: "/images/companies/momo.svg", jobsCount: 19, field: "Fintech & Smart Wallet" },
  { name: "VNG Corporation", brand: "vng", logo: "/images/companies/vng.svg", jobsCount: 31, field: "Internet & Gaming" },
  { name: "Viettel Group", brand: "viettel", logo: "/images/companies/viettel.svg", jobsCount: 45, field: "Viễn thông & An ninh mạng" },
  { name: "MBBank", brand: "mbbank", logo: "/images/companies/mbbank.png", jobsCount: 22, field: "Ngân hàng số" },
  { name: "Techcombank", brand: "techcombank", logo: "/images/companies/techcombank.png", jobsCount: 20, field: "Ngân hàng & Tài chính" },
  { name: "Grab Vietnam", brand: "grab", logo: "/images/companies/grab.svg", jobsCount: 17, field: "Siêu ứng dụng vận tải" },
];

// Hot career categories with authentic .webp images
export const HOT_SEARCH_CATEGORIES = [
  { name: "IT & Phần mềm", image: "/images/categories/cat_it.webp", query: "IT Phần mềm", count: "1,200+ việc" },
  { name: "Tài chính & Fintech", image: "/images/categories/cat_fintech.webp", query: "Fintech Ngân hàng", count: "850+ việc" },
  { name: "Kinh doanh & Sales", image: "/images/categories/cat_sales.webp", query: "Kinh doanh Sales", count: "920+ việc" },
  { name: "Thiết kế & UI/UX", image: "/images/categories/cat_creative.webp", query: "UI UX Design", count: "430+ việc" },
];

// Popular keywords with emoji / icon badges
export const POPULAR_KEYWORDS = [
  { label: "React", icon: "⚛️", query: "React" },
  { label: "Next.js", icon: "▲", query: "Next.js" },
  { label: "AI Engineer", icon: "🤖", query: "AI Engineer" },
  { label: "Frontend", icon: "💻", query: "Frontend" },
  { label: "Node.js", icon: "🟢", query: "Node.js" },
  { label: "UI/UX", icon: "🎨", query: "UI/UX" },
  { label: "FPT Software", icon: "🏢", query: "FPT Software" },
  { label: "Shopee", icon: "🛍️", query: "Shopee" },
  { label: "Ví MoMo", icon: "💳", query: "MoMo" },
];

// Unified job model for realtime search pool
export interface UnifiedSearchJob {
  id: string;
  title: string;
  company: string;
  brand?: string;
  logo: string;
  salary: string;
  location: string;
  workplaceType: string;
  skills: string[];
  isHot?: boolean;
  isAiMatch?: boolean;
}

// Pool of jobs combining top enterprises and mock data
export const SEARCH_JOBS_POOL: UnifiedSearchJob[] = [
  {
    id: "f0000000-0000-0000-0000-000000000001",
    title: "Senior Data Analyst - Growth & E-Commerce Campaign Analytics",
    company: "Shopee Vietnam Pte. Ltd.",
    brand: "shopee",
    logo: "/images/companies/shopee.svg",
    salary: "32 - 48 triệu",
    location: "Hồ Chí Minh",
    workplaceType: "Hybrid",
    skills: ["SQL Optimization", "Python", "Tableau", "E-Commerce Metrics"],
    isHot: true,
  },
  {
    id: "f0000000-0000-0000-0000-000000000002",
    title: "Senior UI/UX Designer - Smart Wallet & FinTech Ecosystem",
    company: "Ví Điện Tử MoMo (M-Service)",
    brand: "momo",
    logo: "/images/companies/momo.svg",
    salary: "28 - 42 triệu",
    location: "Hồ Chí Minh",
    workplaceType: "Hybrid",
    skills: ["Figma Design System", "User Research", "Interaction Design", "Fintech Mobile"],
    isHot: true,
    isAiMatch: true,
  },
  {
    id: "f0000000-0000-0000-0000-000000000003",
    title: "Senior Fullstack AI Engineer (Next.js 15, Python & LLM Pipelines)",
    company: "Tập Đoàn FPT - FPT Software Global",
    brand: "fpt",
    logo: "/images/companies/fpt.svg",
    salary: "35 - 55 triệu",
    location: "Hà Nội",
    workplaceType: "Hybrid",
    skills: ["Next.js", "React", "Python", "GenAI", "LangChain"],
    isHot: true,
    isAiMatch: true,
  },
  {
    id: "f0000000-0000-0000-0000-000000000004",
    title: "Chuyên Viên Giải Pháp Cloud & An Ninh Mạng SOC L2",
    company: "Tập Đoàn Công Nghiệp - Viễn Thông Quân Đội (Viettel)",
    brand: "viettel",
    logo: "/images/companies/viettel.svg",
    salary: "28 - 45 triệu",
    location: "Hà Nội",
    workplaceType: "On-site",
    skills: ["Cloud Architecture", "SOC Analysis", "Kubernetes", "Linux Security"],
    isHot: false,
  },
  {
    id: "f0000000-0000-0000-0000-000000000005",
    title: "Giám Đốc Khách Hàng Ưu Tiên (Priority Banking Relationship Manager)",
    company: "Ngân Hàng TMCP Kỹ Thương Việt Nam (Techcombank)",
    brand: "techcombank",
    logo: "/images/companies/techcombank.png",
    salary: "30 - 50 triệu",
    location: "Hà Nội",
    workplaceType: "On-site",
    skills: ["Quản lý gia sản", "Chứng khoán", "Bảo hiểm nhân thọ", "Tư vấn đầu tư"],
    isHot: true,
  },
  {
    id: "f0000000-0000-0000-0000-000000000006",
    title: "Kỹ Sư Nghiên Cứu & Phát Triển Xe Điện Thông Minh (Smart EV Systems)",
    company: "VinFast Auto Global - Tập Đoàn Vingroup",
    brand: "vinfast",
    logo: "/images/companies/vinfast.svg",
    salary: "35 - 65 triệu",
    location: "Hải Phòng / Hà Nội",
    workplaceType: "On-site",
    skills: ["Embedded C++", "CAN Bus", "Battery Management", "IoT Telematics"],
    isHot: true,
  },
  {
    id: "f0000000-0000-0000-0000-000000000007",
    title: "Trưởng Nhóm Phát Triển Sản Phẩm Số (Digital Product Owner)",
    company: "Ngân Hàng TMCP Quân Đội (MBBank)",
    brand: "mbbank",
    logo: "/images/companies/mbbank.png",
    salary: "35 - 50 triệu",
    location: "Hà Nội",
    workplaceType: "Hybrid",
    skills: ["Agile/Scrum", "Product Roadmap", "Mobile Banking", "Data Driven"],
    isHot: false,
  },
  {
    id: "f0000000-0000-0000-0000-000000000008",
    title: "Senior Backend Game Engineer (Golang, Microservices & High-Load)",
    company: "VNG Corporation - Zalo & ZingPlay Studios",
    brand: "vng",
    logo: "/images/companies/vng.svg",
    salary: "35 - 58 triệu",
    location: "Hồ Chí Minh",
    workplaceType: "On-site",
    skills: ["Golang", "Microservices", "Kafka", "Redis", "Distributed System"],
    isHot: true,
    isAiMatch: true,
  },
  {
    id: "job-1",
    title: "Senior / Middle Frontend Engineer (React, Next.js)",
    company: "TechNova Solutions",
    logo: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80' width='80' height='80'><rect width='80' height='80' rx='18' fill='%230F172A'/><path d='M22 28L40 18L58 28V52L40 62L22 52Z' stroke='%23009951' stroke-width='4' fill='none'/><path d='M30 35H50M40 35V52' stroke='%2334D399' stroke-width='4' stroke-linecap='round'/><circle cx='40' cy='26' r='3' fill='%2310B981'/></svg>",
    salary: "25 - 42 triệu",
    location: "TP. Hồ Chí Minh",
    workplaceType: "Hybrid",
    skills: ["React", "Next.js", "TypeScript", "Tailwind CSS"],
    isHot: true,
  },
  {
    id: "job-2",
    title: "AI Web Application Engineer (GenAI & LLM Integration)",
    company: "FPT Software & AI Hub",
    brand: "fpt",
    logo: "/images/companies/fpt.svg",
    salary: "20 - 35 triệu",
    location: "TP. Hồ Chí Minh",
    workplaceType: "Hybrid",
    skills: ["React", "Next.js", "TypeScript", "Node.js", "LLM"],
    isHot: true,
  },
];

// Helper to highlight matched query substring
function HighlightText({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return <span>{text}</span>;
  const parts = text.split(new RegExp(`(${query.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")})`, "gi"));
  return (
    <span>
      {parts.map((part, idx) =>
        part.toLowerCase() === query.toLowerCase() ? (
          <span key={idx} className="text-zinc-900 bg-emerald-100/70 font-black rounded-xs px-0.5">
            {part}
          </span>
        ) : (
          part
        )
      )}
    </span>
  );
}

/**
 * Reusable Dropdown Panel displaying Realtime Search Results with Rich Images
 */
export function RealtimeSearchDropdownContent({
  query,
  onSelectJob,
  onSelectKeyword,
  onSelectCompany,
  onSelectCategory,
  onViewAll,
  isVi,
}: {
  query: string;
  onSelectJob: (id: string, title: string) => void;
  onSelectKeyword: (kw: string) => void;
  onSelectCompany: (company: string) => void;
  onSelectCategory: (catQuery: string) => void;
  onViewAll: (term: string) => void;
  isVi: boolean;
}) {
  const cleanQuery = query.toLowerCase().trim();

  // Live PostgreSQL Jobs via Debounced API
  const [dbJobs, setDbJobs] = useState<UnifiedSearchJob[]>([]);

  useEffect(() => {
    if (!cleanQuery) {
      setDbJobs([]);
      return;
    }

    const timer = setTimeout(() => {
      listPublicJobsApi({ keyword: cleanQuery, size: 8 })
        .then((res) => {
          if (!res?.content) return;
          const mapped: UnifiedSearchJob[] = res.content.map((j) => {
            const compLower = j.companyName.toLowerCase();
            let brand = "shopee";
            if (compLower.includes("momo")) brand = "momo";
            else if (compLower.includes("fpt")) brand = "fpt";
            else if (compLower.includes("viettel")) brand = "viettel";
            else if (compLower.includes("techcombank")) brand = "techcombank";
            else if (compLower.includes("vng")) brand = "vng";
            else if (compLower.includes("vinfast")) brand = "vinfast";
            else if (compLower.includes("samsung")) brand = "samsung";
            else if (compLower.includes("grab")) brand = "grab";
            else if (compLower.includes("mbbank")) brand = "mbbank";
            else if (compLower.includes("vietcombank")) brand = "vietcombank";
            else if (compLower.includes("vpbank")) brand = "vpbank";
            else if (compLower.includes("mwg") || compLower.includes("thế giới di động")) brand = "mwg";
            else if (compLower.includes("tiki")) brand = "tiki";

            const minM = j.salaryMin ? Math.round(j.salaryMin / 1000000) : 0;
            const maxM = j.salaryMax ? Math.round(j.salaryMax / 1000000) : 0;
            const salaryStr = minM > 0 && maxM > 0 ? `${minM} - ${maxM} triệu` : minM > 0 ? `Từ ${minM} triệu` : "Thỏa thuận";

            return {
              id: j.id,
              title: j.title,
              company: j.companyName,
              brand,
              logo: BRAND_LOGOS[brand] || "/images/companies/shopee.svg",
              salary: salaryStr,
              location: j.location || "Toàn quốc",
              workplaceType: j.jobType === "FULL_TIME" ? "Toàn thời gian" : "Linh hoạt",
              skills: [j.jobLevel || "Kỹ năng chuyên môn"],
              isHot: true,
            };
          });
          setDbJobs(mapped);
        })
        .catch(() => {
          // Fallback to local pool if network issue
          const fallback = SEARCH_JOBS_POOL.filter((job) => {
            const matchTitle = job.title.toLowerCase().includes(cleanQuery);
            const matchCompany = job.company.toLowerCase().includes(cleanQuery);
            return matchTitle || matchCompany;
          }).slice(0, 5);
          setDbJobs(fallback);
        });
    }, 200);

    return () => clearTimeout(timer);
  }, [cleanQuery]);

  const filteredJobs = dbJobs;

  // Realtime Filtered Companies
  const matchingCompanies = useMemo(() => {
    if (!cleanQuery) return [];
    return TOP_SEARCH_COMPANIES.filter(
      (c) => c.name.toLowerCase().includes(cleanQuery) || c.field.toLowerCase().includes(cleanQuery)
    );
  }, [cleanQuery]);

  // Realtime Filtered Categories
  const matchingCategories = useMemo(() => {
    if (!cleanQuery) return [];
    return HOT_SEARCH_CATEGORIES.filter(
      (cat) => cat.name.toLowerCase().includes(cleanQuery) || cat.query.toLowerCase().includes(cleanQuery)
    );
  }, [cleanQuery]);

  // Realtime Filtered Skills
  const matchingSkills = useMemo(() => {
    if (!cleanQuery) return [];
    const allSkills = Array.from(new Set(dbJobs.flatMap((j) => j.skills)));
    return allSkills.filter((s) => s.toLowerCase().includes(cleanQuery)).slice(0, 5);
  }, [cleanQuery, dbJobs]);

  if (cleanQuery.length > 0) {
    // =========================================================================
    // STATE 2: ACTIVE REALTIME SEARCH RESULTS (WITH REAL COMPANY LOGOS & IMAGES)
    // =========================================================================
    return (
      <div className="text-slate-800">
        {/* Realtime Live Header Status */}
        <div className="px-3.5 py-2 bg-gradient-to-r from-zinc-100 to-zinc-50 border-b border-zinc-200 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-950 uppercase tracking-wider">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600"></span>
            </span>
            <span>{isVi ? "Kết quả tìm kiếm trực tiếp" : "Realtime Search Results"}</span>
          </div>
          <span className="text-[11px] font-semibold text-zinc-900 bg-zinc-100 border border-zinc-200 px-2 py-0.5 rounded-full">
            {filteredJobs.length} {isVi ? "việc làm" : "jobs"}
          </span>
        </div>

        <div className="max-h-[460px] overflow-y-auto divide-y divide-slate-100/90">
          {/* 1. Matching Companies (If any) */}
          {matchingCompanies.length > 0 && (
            <div className="p-2.5 bg-slate-50/60">
              <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1 px-1">
                <Building2 className="w-3 h-3 text-zinc-900" />
                <span>{isVi ? "Doanh nghiệp phù hợp" : "Matching Companies"}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {matchingCompanies.map((comp, idx) => (
                  <div
                    key={idx}
                    onClick={() => onSelectCompany(comp.name)}
                    className="p-2 bg-white rounded-xl border border-slate-200/90 hover:border-zinc-900 hover:shadow-xs transition cursor-pointer flex items-center gap-2.5 group"
                  >
                    <div className="w-9 h-9 rounded-lg bg-white border border-slate-200/80 p-1 shrink-0 flex items-center justify-center shadow-2xs group-hover:scale-105 transition">
                      <img src={comp.logo} alt={comp.name} className="w-full h-full object-contain" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <p className="text-xs font-bold text-slate-900 group-hover:text-black transition truncate">
                          {comp.name}
                        </p>
                        <ShieldCheck className="w-3 h-3 text-zinc-900 shrink-0" />
                      </div>
                      <p className="text-[10px] text-slate-500 truncate">{comp.field}</p>
                      <span className="text-[9px] font-semibold text-zinc-900 bg-zinc-100 px-1.5 py-0.2 rounded inline-block mt-0.5">
                        {comp.jobsCount} {isVi ? "vị trí đang tuyển" : "openings"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 2. Matching Jobs (With Full Image Logos) */}
          {filteredJobs.length > 0 ? (
            <div className="p-1 space-y-1">
              <div className="px-3 pt-2 pb-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                <Briefcase className="w-3 h-3 text-zinc-900" />
                <span>{isVi ? "Vị trí việc làm gợi ý" : "Suggested Job Positions"}</span>
              </div>
              {filteredJobs.map((job) => (
                <div
                  key={job.id}
                  onClick={() => onSelectJob(job.id, job.title)}
                  className="p-2.5 hover:bg-zinc-50 rounded-xl transition cursor-pointer flex items-start gap-3 group border border-transparent hover:border-zinc-300"
                >
                  {/* Company Logo Image (Authentic .svg / .png) */}
                  <div className="w-11 h-11 rounded-xl bg-white border border-slate-200/90 shadow-2xs p-1.5 shrink-0 flex items-center justify-center overflow-hidden group-hover:border-zinc-800/60 group-hover:shadow-xs transition">
                    <img
                      src={job.logo}
                      alt={job.company}
                      className="w-full h-full object-contain"
                      loading="lazy"
                    />
                  </div>

                  {/* Job Details */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 group-hover:text-black transition line-clamp-1">
                        <HighlightText text={job.title} query={cleanQuery} />
                      </p>
                      <span className="text-[10px] font-extrabold text-zinc-900 bg-zinc-100 border border-zinc-300 px-2 py-0.5 rounded-md shrink-0">
                        {job.salary}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500 truncate">
                      <span className="font-semibold text-slate-700">
                        <HighlightText text={job.company} query={cleanQuery} />
                      </span>
                      <CheckCircle2 className="w-3 h-3 text-zinc-900 shrink-0" />
                      <span>•</span>
                      <span className="flex items-center gap-0.5 text-slate-500">
                        <MapPin className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                        {job.location}
                      </span>
                    </div>

                    {/* Skill tags */}
                    <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                      <span className="px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded text-[9px] font-medium">
                        {job.workplaceType}
                      </span>
                      {job.skills.slice(0, 3).map((skill, sIdx) => (
                        <span
                          key={sIdx}
                          className="px-1.5 py-0.2 bg-slate-50 text-slate-600 rounded text-[9px] font-medium border border-slate-200/60"
                        >
                          {skill}
                        </span>
                      ))}
                      {job.isHot && (
                        <span className="px-1.5 py-0.2 bg-red-50 text-red-600 rounded text-[9px] font-bold flex items-center gap-0.5">
                          <Flame className="w-2.5 h-2.5" /> HOT
                        </span>
                      )}
                    </div>
                  </div>

                  <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-zinc-900 group-hover:translate-x-0.5 transition shrink-0 mt-2" />
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 text-center">
              <div className="w-12 h-12 bg-amber-50 rounded-full flex items-center justify-center mx-auto mb-2 text-amber-500">
                <Search className="w-6 h-6" />
              </div>
              <p className="text-xs font-bold text-slate-800">
                {isVi ? `Không tìm thấy việc làm trực tiếp với "${query}"` : `No direct jobs matching "${query}"`}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 max-w-xs mx-auto">
                {isVi
                  ? "Hãy thử tìm với từ khóa chung hơn như React, Sales, Designer hoặc chọn một công ty gợi ý bên dưới."
                  : "Try searching for broader keywords like React, Sales, Designer or select a recommended company."}
              </p>
            </div>
          )}

          {/* 3. Matching Categories (With Visual .webp Images) */}
          {matchingCategories.length > 0 && (
            <div className="p-3 bg-slate-50/70">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1">
                <Layers className="w-3 h-3 text-zinc-900" />
                <span>{isVi ? "Lĩnh vực ngành nghề phù hợp:" : "Matching Categories:"}</span>
              </p>
              <div className="grid grid-cols-2 gap-2">
                {matchingCategories.map((cat, idx) => (
                  <div
                    key={idx}
                    onClick={() => onSelectCategory(cat.query)}
                    className="flex items-center gap-2 p-1.5 bg-white rounded-xl border border-slate-200 hover:border-zinc-800 cursor-pointer transition group"
                  >
                    <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0 border border-slate-200">
                      <img src={cat.image} alt={cat.name} className="w-full h-full object-cover group-hover:scale-105 transition" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 group-hover:text-black truncate">
                        {cat.name}
                      </p>
                      <p className="text-[10px] text-slate-400">{cat.count}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. Matching Skills (Chips) */}
          {matchingSkills.length > 0 && (
            <div className="p-3 bg-white">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                <Tag className="w-3 h-3 text-zinc-900" />
                <span>{isVi ? "Kỹ năng liên quan:" : "Matching Skills:"}</span>
              </p>
              <div className="flex flex-wrap gap-1.5">
                {matchingSkills.map((skill, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onSelectKeyword(skill)}
                    className="px-2.5 py-1 bg-slate-50 hover:bg-zinc-100 text-slate-700 hover:text-zinc-900 border border-slate-200 hover:border-zinc-400 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1"
                  >
                    <span>#{skill}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom CTA to view all results */}
        <div className="p-2.5 border-t border-slate-100 bg-white">
          <button
            type="button"
            onClick={() => onViewAll(query)}
            className="w-full py-2.5 px-4 bg-gradient-to-r from-zinc-900 to-black hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-bold rounded-xl transition shadow-xs flex items-center justify-center gap-2 cursor-pointer group"
          >
            <span>
              {isVi ? `Xem tất cả kết quả việc làm cho "${query}"` : `View all results for "${query}"`}
            </span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition" />
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // STATE 1: INITIAL STATE (QUERY IS EMPTY) - FULL IMAGES, BRANDS, AND CATEGORIES
  // =========================================================================
  return (
    <div className="text-slate-800 divide-y divide-slate-100/90 max-h-[440px] overflow-y-auto">
      {/* 1. Popular Keywords with Icons */}
      <div className="p-3">
        <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 mb-2 px-1">
          <TrendingUp className="w-3.5 h-3.5 text-zinc-900" />
          <span>{isVi ? "Từ khóa tìm kiếm phổ biến" : "Popular Searches"}</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {POPULAR_KEYWORDS.map((kw, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectKeyword(kw.query)}
              className="px-2.5 py-1 bg-slate-50 hover:bg-zinc-100 text-slate-700 hover:text-zinc-900 border border-slate-200/80 hover:border-zinc-400 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1.5 shadow-2xs group"
            >
              <span className="text-[11px] group-hover:scale-110 transition">{kw.icon}</span>
              <span>{kw.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 2. Top Hiring Enterprises with Authentic Brand Logos (Images!) */}
      <div className="p-3 bg-slate-50/50">
        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between mb-2 px-1">
          <div className="flex items-center gap-1">
            <Building2 className="w-3.5 h-3.5 text-zinc-900" />
            <span>{isVi ? "Doanh nghiệp hàng đầu tuyển dụng" : "Top Hiring Brands"}</span>
          </div>
          <span className="text-[9px] font-bold text-zinc-900 bg-zinc-100 border border-zinc-200 px-2 py-0.5 rounded-full">
            {isVi ? "Xác thực 100%" : "Verified"}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {TOP_SEARCH_COMPANIES.slice(0, 6).map((comp, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectCompany(comp.name)}
              className="p-2 bg-white rounded-xl border border-slate-200/90 hover:border-zinc-900 hover:shadow-xs transition cursor-pointer flex items-center gap-2 group text-left"
            >
              <div className="w-8 h-8 rounded-lg bg-white border border-slate-100 p-1 shrink-0 flex items-center justify-center shadow-2xs group-hover:scale-105 transition">
                <img src={comp.logo} alt={comp.name} className="w-full h-full object-contain" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold text-slate-800 group-hover:text-black transition truncate">
                  {comp.name}
                </p>
                <p className="text-[9px] text-zinc-900 font-semibold truncate">
                  {comp.jobsCount} {isVi ? "việc" : "jobs"}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* 3. Featured Jobs Today (WITH REAL COMPANY LOGOS!) */}
      <div className="p-3">
        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center justify-between px-1">
          <div className="flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>{isVi ? "Việc làm nổi bật hôm nay" : "Featured Today"}</span>
          </div>
          <span className="text-[9px] text-slate-400 font-medium">{isVi ? "Cập nhật liên tục" : "Live Feed"}</span>
        </div>
        <div className="space-y-1.5">
          {SEARCH_JOBS_POOL.slice(0, 3).map((j) => (
            <div
              key={j.id}
              onClick={() => onSelectJob(j.id, j.title)}
              className="p-2.5 bg-white rounded-xl border border-slate-200/70 hover:border-zinc-800 hover:bg-zinc-50 transition cursor-pointer flex items-center justify-between gap-2 group shadow-2xs"
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                {/* Real Company Logo Image */}
                <div className="w-9 h-9 rounded-lg bg-white border border-slate-200/80 p-1 shrink-0 flex items-center justify-center shadow-2xs group-hover:scale-105 transition">
                  <img src={j.logo} alt={j.company} className="w-full h-full object-contain" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900 group-hover:text-black transition truncate">
                    {j.title}
                  </p>
                  <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-500 truncate">
                    <span className="font-semibold text-slate-700">{j.company}</span>
                    <CheckCircle2 className="w-2.5 h-2.5 text-zinc-900 shrink-0" />
                    <span>•</span>
                    <span>{j.location}</span>
                  </div>
                </div>
              </div>
              <span className="text-[10px] font-bold text-zinc-900 bg-zinc-100 border border-zinc-300 px-2 py-0.5 rounded-md shrink-0">
                {j.salary}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Hot Career Categories (WITH REAL .WEBP IMAGES!) */}
      <div className="p-3 bg-slate-50/50">
        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1 px-1">
          <Layers className="w-3.5 h-3.5 text-zinc-900" />
          <span>{isVi ? "Ngành nghề tuyển dụng sôi động" : "Hot Career Fields"}</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {HOT_SEARCH_CATEGORIES.map((cat, idx) => (
            <div
              key={idx}
              onClick={() => onSelectCategory(cat.query)}
              className="flex items-center gap-2 p-1.5 bg-white rounded-xl border border-slate-200 hover:border-zinc-800 cursor-pointer transition group shadow-2xs"
            >
              <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0 border border-slate-200">
                <img src={cat.image} alt={cat.name} className="w-full h-full object-cover group-hover:scale-105 transition" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-800 group-hover:text-black truncate">
                  {cat.name}
                </p>
                <p className="text-[10px] text-slate-400 font-medium">{cat.count}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Main RealtimeSearch component (Used in Navbar and Header)
 */
interface RealtimeSearchProps {
  className?: string;
  isMobile?: boolean;
  onSelect?: () => void;
}

export function RealtimeSearch({ className = "", isMobile = false, onSelect }: RealtimeSearchProps) {
  const router = useRouter();
  const { language, currentRole } = useAppStore();
  const isVi = language === "vi";

  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handleSearchSubmit = (keyword?: string) => {
    const term = (keyword !== undefined ? keyword : query).trim();
    setIsOpen(false);
    if (onSelect) onSelect();
    if (term) {
      router.push(`/jobs?query=${encodeURIComponent(term)}`);
    } else {
      router.push("/jobs");
    }
  };

  const handleSelectJob = (jobId: string, jobTitle: string) => {
    setIsOpen(false);
    if (onSelect) onSelect();
    router.push(`/jobs?query=${encodeURIComponent(jobTitle)}&jobId=${jobId}`);
  };

  const handleSelectCompany = (companyName: string) => {
    setQuery(companyName);
    setIsOpen(false);
    if (onSelect) onSelect();
    router.push(`/jobs?query=${encodeURIComponent(companyName)}`);
  };

  const handleSelectCategory = (catQuery: string) => {
    setQuery(catQuery);
    setIsOpen(false);
    if (onSelect) onSelect();
    router.push(`/jobs?query=${encodeURIComponent(catQuery)}`);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Search Input Box */}
      <div className="relative w-full flex items-center">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleSearchSubmit();
            }
          }}
          placeholder={
            isVi
              ? currentRole === "candidate"
                ? "Tìm việc theo chức danh, kỹ năng..."
                : "Tìm ứng viên, kỹ năng cần tuyển..."
              : currentRole === "candidate"
              ? "Search jobs by title, skills..."
              : "Search candidates, skills..."
          }
          className={`w-full pl-9 pr-8 py-2 bg-white text-xs sm:text-sm text-slate-900 placeholder-slate-400 rounded-xl border transition-all duration-200 shadow-2xs ${
            isOpen
              ? "border-emerald-600 ring-2 ring-emerald-600/20 bg-white"
              : "border-slate-200 hover:border-slate-300"
          }`}
        />

        {/* Clear Button */}
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            className="absolute right-2.5 p-1 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition cursor-pointer"
            aria-label="Xóa"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Real-time Autocomplete Dropdown (With Rich Images) */}
      {isOpen && (
        <div
          className={`absolute left-0 top-full mt-2 bg-white rounded-2xl shadow-2xl border border-slate-200/90 py-1 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150 ${
            isMobile ? "w-full" : "w-80 sm:w-96 md:w-[460px] lg:w-[490px] max-w-[calc(100vw-32px)]"
          }`}
        >
          <RealtimeSearchDropdownContent
            query={query}
            onSelectJob={handleSelectJob}
            onSelectKeyword={(kw) => {
              setQuery(kw);
              handleSearchSubmit(kw);
            }}
            onSelectCompany={handleSelectCompany}
            onSelectCategory={handleSelectCategory}
            onViewAll={(term) => handleSearchSubmit(term)}
            isVi={isVi}
          />
        </div>
      )}
    </div>
  );
}
