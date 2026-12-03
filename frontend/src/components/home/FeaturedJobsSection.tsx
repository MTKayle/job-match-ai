"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { listPublicJobsApi, BackendJobResponse } from "@/lib/api/job";
import {
  Heart,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Lightbulb,
  X,
  MapPin,
  Building2,
  Briefcase,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  Loader2,
} from "lucide-react";

export interface FeaturedJobItem {
  id: string;
  brand: string;
  title: string;
  company: string;
  salary: string;
  location: string;
  region: "north" | "south" | "danang" | "hanoi" | "hcm";
  type: "office" | "general";
  category: "it" | "sales" | "marketing" | "hr" | "education" | "hospitality" | "logistics" | "manufacturing";
  salaryRange: "under15" | "15to25" | "25to40" | "over40" | "negotiable";
  experience: "none" | "1to2" | "3to5" | "over5";
  jobTypeLabel: string;
  jobLevelLabel: string;
  descriptionSnippet: string;
  postedTime: string;
}

/**
 * Official Real Brand Logo Paths for Vietnam & Global Enterprises
 */
export const OFFICIAL_BRAND_LOGOS: Record<string, string> = {
  fpt: "/images/companies/fpt.svg",
  shopee: "/images/companies/shopee.svg",
  viettel: "/images/companies/viettel.svg",
  vinfast: "/images/companies/vinfast.svg",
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

/**
 * Authentic Company Brand Logo Renderer using Official Logo Files
 */
export function CompanyBrandLogo({
  brand,
  companyName,
  className = "",
}: {
  brand: string;
  companyName?: string;
  className?: string;
}) {
  const logoSrc = OFFICIAL_BRAND_LOGOS[brand];
  const initials = (companyName || brand || "JM")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  return (
    <div
      className={`w-12 h-12 rounded-xl shadow-2xs flex items-center justify-center shrink-0 overflow-hidden ${
        logoSrc
          ? "bg-white border border-slate-200/90 p-1.5"
          : "bg-[#065f46] border border-[#065f46]"
      } ${className}`}
    >
      {logoSrc ? (
        <img
          src={logoSrc}
          alt={companyName || brand}
          className="w-full h-full object-contain"
          loading="lazy"
        />
      ) : (
        <span className="font-bold text-sm text-[#ecfdf5] tracking-tight">{initials || "JM"}</span>
      )}
    </div>
  );
}

export function detectBrandFromCompany(companyName: string = ""): string {
  const lower = companyName.toLowerCase();
  if (lower.includes("shopee")) return "shopee";
  if (lower.includes("momo")) return "momo";
  if (lower.includes("fpt")) return "fpt";
  if (lower.includes("viettel")) return "viettel";
  if (lower.includes("techcombank")) return "techcombank";
  if (lower.includes("vng") || lower.includes("zalo")) return "vng";
  if (lower.includes("vinfast") || lower.includes("vingroup")) return "vinfast";
  if (lower.includes("samsung")) return "samsung";
  if (lower.includes("grab")) return "grab";
  if (lower.includes("mbbank") || lower.includes("quân đội")) return "mbbank";
  if (lower.includes("vietcombank")) return "vietcombank";
  if (
    lower.includes("thế giới di động") ||
    lower.includes("mwg") ||
    lower.includes("bách hóa xanh") ||
    lower.includes("điện máy xanh")
  )
    return "mwg";
  if (lower.includes("highlands")) return "highlands";
  if (lower.includes("unilever")) return "unilever";
  if (lower.includes("tiki")) return "tiki";
  if (lower.includes("honda")) return "honda";
  if (lower.includes("vpbank")) return "vpbank";
  if (lower.includes("pharmacity")) return "pharmacity";
  return "";
}

function detectRegion(location: string = ""): "north" | "south" | "danang" | "hanoi" | "hcm" {
  const lower = location.toLowerCase();
  if (lower.includes("hà nội") || lower.includes("hanoi")) return "hanoi";
  if (lower.includes("hồ chí minh") || lower.includes("hcm") || lower.includes("sài gòn")) return "hcm";
  if (lower.includes("đà nẵng") || lower.includes("danang")) return "danang";
  if (lower.includes("hải phòng") || lower.includes("quảng ninh") || lower.includes("bắc ninh")) return "north";
  return "south";
}

function detectCategory(title: string = "", desc: string = ""): FeaturedJobItem["category"] {
  const text = (title + " " + desc).toLowerCase();
  if (
    text.includes("developer") ||
    text.includes("engineer") ||
    text.includes("ai") ||
    text.includes("data") ||
    text.includes("software") ||
    text.includes("frontend") ||
    text.includes("backend") ||
    text.includes("it")
  )
    return "it";
  if (text.includes("marketing") || text.includes("seo") || text.includes("content") || text.includes("brand"))
    return "marketing";
  if (
    text.includes("sales") ||
    text.includes("kinh doanh") ||
    text.includes("bán hàng") ||
    text.includes("tín dụng") ||
    text.includes("ngân hàng")
  )
    return "sales";
  if (
    text.includes("sản xuất") ||
    text.includes("kỹ thuật") ||
    text.includes("bảo dưỡng") ||
    text.includes("cơ khí") ||
    text.includes("qa/qc")
  )
    return "manufacturing";
  if (
    text.includes("kho") ||
    text.includes("vận hành") ||
    text.includes("logistics") ||
    text.includes("giao hàng") ||
    text.includes("tài xế")
  )
    return "logistics";
  if (text.includes("phục vụ") || text.includes("barista") || text.includes("nhà hàng") || text.includes("khách sạn"))
    return "hospitality";
  if (text.includes("nhân sự") || text.includes("hr") || text.includes("tuyển dụng")) return "hr";
  return "it";
}

function detectExperience(level?: string, expMin?: number): FeaturedJobItem["experience"] {
  if (typeof expMin === "number") {
    if (expMin <= 0) return "none";
    if (expMin <= 2) return "1to2";
    if (expMin <= 5) return "3to5";
    return "over5";
  }
  if (!level) return "1to2";
  if (level === "INTERN" || level === "FRESHER") return "none";
  if (level === "JUNIOR" || level === "MID_LEVEL") return "1to2";
  if (level === "SENIOR") return "3to5";
  if (level === "LEAD" || level === "MANAGER") return "over5";
  return "1to2";
}

function detectSalaryRange(min?: number, max?: number): FeaturedJobItem["salaryRange"] {
  if (!min && !max) return "negotiable";
  const effective = max || min || 0;
  if (effective <= 15000000) return "under15";
  if (effective <= 25000000) return "15to25";
  if (effective <= 40000000) return "25to40";
  return "over40";
}

function formatSalaryRange(min?: number, max?: number, curr: string = "VND"): string {
  if (!min && !max) return "Thỏa thuận";
  if (curr && curr.toUpperCase() !== "VND") {
    if (min && max) return `${min.toLocaleString()} - ${max.toLocaleString()} ${curr}`;
    if (min) return `Từ ${min.toLocaleString()} ${curr}`;
    if (max) return `Tới ${max.toLocaleString()} ${curr}`;
  }
  const minM = min ? Math.round(min / 1000000) : 0;
  const maxM = max ? Math.round(max / 1000000) : 0;
  if (minM > 0 && maxM > 0) return `${minM} - ${maxM} triệu`;
  if (minM > 0) return `Từ ${minM} triệu`;
  if (maxM > 0) return `Tới ${maxM} triệu`;
  return "Thỏa thuận";
}

function formatPostedTime(dateStr?: string): string {
  if (!dateStr) return "Mới đăng";
  try {
    const diffMs = Date.now() - new Date(dateStr).getTime();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    if (diffHours < 1) return "Vừa xong";
    if (diffHours < 24) return `${diffHours} giờ trước`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays === 1) return "Hôm qua";
    return `${diffDays} ngày trước`;
  } catch {
    return "Gần đây";
  }
}

function formatJobTypeLabel(jobType?: string): string {
  switch (jobType) {
    case "FULL_TIME":
      return "Toàn thời gian";
    case "PART_TIME":
      return "Bán thời gian";
    case "CONTRACT":
      return "Hợp đồng";
    case "FREELANCE":
      return "Freelance";
    case "INTERNSHIP":
      return "Thực tập";
    default:
      return "Toàn thời gian";
  }
}

function formatJobLevelLabel(level?: string): string {
  switch (level) {
    case "INTERN":
      return "Thực tập";
    case "FRESHER":
      return "Fresher";
    case "JUNIOR":
      return "Junior";
    case "MID_LEVEL":
      return "Middle";
    case "SENIOR":
      return "Senior";
    case "LEAD":
      return "Tech Lead";
    case "MANAGER":
      return "Manager";
    default:
      return level || "Chuyên viên";
  }
}

export function FeaturedJobsSection() {
  const router = useRouter();
  const { language, savedJobIds, toggleSaveJob } = useAppStore();
  const isVi = language === "vi";

  // Live Real PostgreSQL Jobs (no hardcoded fake fallback jobs)
  const [liveJobs, setLiveJobs] = useState<FeaturedJobItem[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    setLoadingJobs(true);
    setFetchError(null);

    listPublicJobsApi({ size: 100 })
      .then((res) => {
        if (!isMounted) return;
        const rows = Array.isArray(res?.content) ? res.content : [];
        const dbItems: FeaturedJobItem[] = rows.map((bJob: BackendJobResponse) => {
          const brand = detectBrandFromCompany(bJob.companyName);
          const salaryStr = formatSalaryRange(bJob.salaryMin, bJob.salaryMax, bJob.salaryCurrency);
          const region = detectRegion(bJob.location);
          const category = detectCategory(bJob.title, bJob.description);
          const exp = detectExperience(bJob.jobLevel, bJob.experienceMin);
          const salRange = detectSalaryRange(bJob.salaryMin, bJob.salaryMax);
          const type: "office" | "general" =
            bJob.jobLevel === "INTERN" ||
            bJob.jobType === "PART_TIME" ||
            category === "hospitality" ||
            category === "logistics" ||
            category === "manufacturing"
              ? "general"
              : "office";

          return {
            id: bJob.id,
            brand: brand || "",
            title: bJob.title,
            company: bJob.companyName,
            salary: salaryStr,
            location: bJob.location || "Toàn quốc",
            region,
            type,
            category,
            salaryRange: salRange,
            experience: exp,
            jobTypeLabel: formatJobTypeLabel(bJob.jobType),
            jobLevelLabel: formatJobLevelLabel(bJob.jobLevel),
            descriptionSnippet: (bJob.description || "").replace(/\s+/g, " ").trim().slice(0, 140),
            postedTime: formatPostedTime(bJob.createdAt),
          };
        });
        setLiveJobs(dbItems);
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error("Failed to fetch live public jobs for homepage:", err);
        setFetchError(
          isVi
            ? "Không thể tải danh sách việc làm từ máy chủ. Vui lòng thử tải lại trang."
            : "Failed to load jobs from server. Please refresh the page."
        );
      })
      .finally(() => {
        if (isMounted) setLoadingJobs(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isVi]);

  // Filter States
  const [officeTab, setOfficeTab] = useState<"all" | "office" | "general">("all");
  const [filterCriterion, setFilterCriterion] = useState<"location" | "salary" | "experience" | "category">("location");
  const [isCriterionDropdownOpen, setIsCriterionDropdownOpen] = useState(false);
  const [activeChip, setActiveChip] = useState("all");
  const [currentPage, setCurrentPage] = useState(0);
  const [showHint, setShowHint] = useState(true);
  const [activeSlide, setActiveSlide] = useState(0);

  // Dynamic tab counts computed from real DB jobs
  const officeCount = useMemo(() => liveJobs.filter((j) => j.type === "office").length, [liveJobs]);
  const generalCount = useMemo(() => liveJobs.filter((j) => j.type === "general").length, [liveJobs]);

  // 4 Cohesive Feature Banner Slides with Minimalist Monochrome & Real Photographs
  const safetySlides = useMemo(
    () => [
      {
        id: 0,
        badge: isVi ? "XÁC THỰC DOANH NGHIỆP • AN TOÀN" : "VERIFIED ENTERPRISES",
        title: isVi
          ? "Tìm Việc An Toàn & Bảo Mật Tuyệt Đối Cùng JobMatch AI"
          : "Safe & Secure Job Search with JobMatch AI",
        desc: isVi
          ? "Doanh nghiệp được kiểm duyệt hồ sơ rõ ràng, bảo vệ thông tin ứng viên và tự động phân tích độ phù hợp CV - JD bằng AI."
          : "Verified employer profiles, candidate privacy protection, and automated AI CV-JD compatibility scoring.",
        btnText: isVi ? "Khám phá việc làm ngay" : "Explore Jobs Now",
        btnLink: "/jobs",
        image: "/images/banners/banner_safe_verified.webp",
        imageAlt: "Tìm việc an toàn cùng JobMatch AI",
        imageTag: isVi ? "Doanh nghiệp kiểm duyệt" : "Verified Employers",
      },
      {
        id: 1,
        badge: isVi ? "CƠ HỘI NGHỀ NGHIỆP • ĐA LĨNH VỰC" : "TOP ENTERPRISE JOBS",
        title: isVi
          ? "Kết Nối Trực Tiếp Tới Doanh Nghiệp Công Nghệ & Tài Chính"
          : "Direct Access to Leading Tech & Finance Employers",
        desc: isVi
          ? "Cập nhật liên tục tin tuyển dụng mới nhất kèm mức lương minh bạch, yêu cầu kỹ năng chi tiết và lộ trình ứng tuyển trực tuyến."
          : "Live job postings with transparent salary ranges, detailed skill requirements, and streamlined online applications.",
        btnText: isVi ? "Xem tất cả tin tuyển dụng" : "Browse All Roles",
        btnLink: "/jobs",
        image: "/images/banners/banner_top_enterprise.webp",
        imageAlt: "Đội ngũ nhân sự doanh nghiệp công nghệ",
        imageTag: isVi ? "Tuyển dụng trực tiếp" : "Direct Hiring",
      },
      {
        id: 2,
        badge: isVi ? "CHUẨN ATS • PHÂN TÍCH NGỮ NGHĨA" : "ATS READY • SEMANTIC MATCHING",
        title: isVi
          ? "Tạo CV Chuẩn ATS & Tự Động So Khớp Năng Lực Bằng AI"
          : "Build ATS-Friendly CVs & Automated AI Matching",
        desc: isVi
          ? "Hệ thống AI tự động bóc tách kỹ năng từ CV PDF, đối chiếu với yêu cầu JD và gợi ý cách tối ưu nội dung hồ sơ của bạn."
          : "AI automatically parses skills from PDF resumes, compares against JD criteria, and suggests improvements.",
        btnText: isVi ? "Quản lý & Tạo CV ngay" : "Manage & Create CV",
        btnLink: "/cv",
        image: "/images/banners/banner_smart_cv.webp",
        imageAlt: "Tạo CV chuẩn ATS và ứng tuyển thành công",
        imageTag: isVi ? "Tối ưu hóa điểm ATS" : "ATS Optimized",
      },
      {
        id: 3,
        badge: isVi ? "PHỎNG VẤN THÍCH ỨNG • RUBRIC 5 TIÊU CHÍ" : "ADAPTIVE INTERVIEW • 5-CRITERIA RUBRIC",
        title: isVi
          ? "Luyện Phỏng Vấn Giả Lập 1-1 Cùng Trợ Lý AI Giọng Nói"
          : "Practice 1-on-1 Adaptive AI Voice Mock Interview",
        desc: isVi
          ? "Tự tin bước vào phỏng vấn thật với câu hỏi bám sát CV và JD theo thời gian thực, chấm điểm Rubric và trích xuất minh chứng cụ thể."
          : "Practice realistic voice & text interviews tailored to your CV and target JD with structured Rubric evaluation.",
        btnText: isVi ? "Luyện phỏng vấn ngay" : "Start Mock Interview",
        btnLink: "/interview",
        image: "/images/banners/banner_ai_interview.webp",
        imageAlt: "Luyện phỏng vấn thích ứng cùng AI",
        imageTag: isVi ? "Phỏng vấn AI 1-1" : "1-on-1 AI Interview",
      },
    ],
    [isVi]
  );

  // Auto rotate banner every 5.5 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % safetySlides.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [safetySlides.length]);

  const chipsScrollRef = useRef<HTMLDivElement>(null);

  // Dynamic filter chips based on chosen criterion
  const filterChips = useMemo(() => {
    switch (filterCriterion) {
      case "location":
        return [
          { id: "all", label: isVi ? "Tất cả địa điểm" : "All Locations" },
          { id: "hanoi", label: "Hà Nội" },
          { id: "hcm", label: isVi ? "TP. Hồ Chí Minh" : "Ho Chi Minh City" },
          { id: "danang", label: isVi ? "Đà Nẵng" : "Da Nang" },
          { id: "north", label: isVi ? "Miền Bắc" : "Northern Region" },
          { id: "south", label: isVi ? "Miền Nam" : "Southern Region" },
        ];
      case "salary":
        return [
          { id: "all", label: isVi ? "Tất cả mức lương" : "All Salaries" },
          { id: "under15", label: isVi ? "Dưới 15 triệu" : "Under 15M" },
          { id: "15to25", label: isVi ? "15 - 25 triệu" : "15 - 25M" },
          { id: "25to40", label: isVi ? "25 - 40 triệu" : "25 - 40M" },
          { id: "over40", label: isVi ? "Trên 40 triệu" : "Over 40M" },
        ];
      case "experience":
        return [
          { id: "all", label: isVi ? "Tất cả kinh nghiệm" : "All Experience" },
          { id: "none", label: isVi ? "Không yêu cầu" : "No Experience" },
          { id: "1to2", label: isVi ? "1 - 2 năm" : "1 - 2 Years" },
          { id: "3to5", label: isVi ? "3 - 5 năm" : "3 - 5 Years" },
          { id: "over5", label: isVi ? "Trên 5 năm" : "5+ Years" },
        ];
      case "category":
        return [
          { id: "all", label: isVi ? "Tất cả ngành nghề" : "All Categories" },
          { id: "it", label: isVi ? "Công nghệ thông tin" : "Information Tech" },
          { id: "marketing", label: "Marketing / Ads" },
          { id: "sales", label: isVi ? "Kinh doanh / Bán lẻ" : "Sales & Retail" },
          { id: "manufacturing", label: isVi ? "Sản xuất / Kỹ thuật" : "Engineering" },
          { id: "logistics", label: "Logistics / Kho vận" },
          { id: "hospitality", label: isVi ? "Nhà hàng / F&B" : "Hospitality" },
        ];
      default:
        return [{ id: "all", label: isVi ? "Tất cả" : "All" }];
    }
  }, [filterCriterion, isVi]);

  // Filter jobs by Tab and active filter chip (Live PostgreSQL Jobs — liveJobs included in deps!)
  const filteredJobs = useMemo(() => {
    return liveJobs.filter((job) => {
      // 1. All vs Office vs General Tab
      if (officeTab !== "all" && job.type !== officeTab) return false;

      // 2. Chip Filter
      if (activeChip === "all") return true;

      if (filterCriterion === "location") {
        if (activeChip === "north") return job.region === "north" || job.region === "hanoi";
        if (activeChip === "south") return job.region === "south" || job.region === "hcm";
        return job.region === activeChip;
      }
      if (filterCriterion === "salary") {
        return job.salaryRange === activeChip;
      }
      if (filterCriterion === "experience") {
        return job.experience === activeChip;
      }
      if (filterCriterion === "category") {
        return job.category === activeChip;
      }
      return true;
    });
  }, [liveJobs, officeTab, filterCriterion, activeChip]);

  // Pagination (9 cards per page)
  const pageSize = 9;
  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / pageSize));

  useEffect(() => {
    if (currentPage >= totalPages) {
      setCurrentPage(0);
    }
  }, [currentPage, totalPages]);

  const handleTabChange = (type: "all" | "office" | "general") => {
    setOfficeTab(type);
    setCurrentPage(0);
  };

  const handleChipChange = (id: string) => {
    setActiveChip(id);
    setCurrentPage(0);
  };

  const handleCriterionChange = (crit: "location" | "salary" | "experience" | "category") => {
    setFilterCriterion(crit);
    setActiveChip("all");
    setCurrentPage(0);
    setIsCriterionDropdownOpen(false);
  };

  const handlePrevPage = () => {
    setCurrentPage((p) => (p > 0 ? p - 1 : totalPages - 1));
  };

  const handleNextPage = () => {
    setCurrentPage((p) => (p < totalPages - 1 ? p + 1 : 0));
  };

  const scrollChips = (direction: "left" | "right") => {
    if (chipsScrollRef.current) {
      chipsScrollRef.current.scrollBy({
        left: direction === "left" ? -200 : 200,
        behavior: "smooth",
      });
    }
  };

  const displayedJobs = useMemo(() => {
    const start = currentPage * pageSize;
    return filteredJobs.slice(start, start + pageSize);
  }, [filteredJobs, currentPage]);

  const criterionLabels = {
    location: isVi ? "Địa điểm" : "Location",
    salary: isVi ? "Mức lương" : "Salary",
    experience: isVi ? "Kinh nghiệm" : "Experience",
    category: isVi ? "Ngành nghề" : "Category",
  };

  return (
    <section className="pt-6 pb-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">
      {/* 1. ROTATING FEATURE BANNER WITH REAL PROFESSIONAL PHOTOS */}
      <div className="relative mb-8 overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-xl hover:shadow-2xl transition-all duration-300">
        {safetySlides.map((slide, idx) => {
          if (idx !== activeSlide) return null;
          return (
            <div
              key={slide.id}
              className="relative overflow-hidden bg-gradient-to-br from-emerald-50/55 via-white to-teal-50/40 p-6 sm:p-8 animate-in fade-in duration-300"
            >
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center relative z-10">
                <div className="md:col-span-7 flex flex-col justify-between space-y-3.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold border border-emerald-200/80 bg-emerald-50 text-emerald-800">
                      {slide.badge}
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      JobMatch AI
                    </span>
                  </div>

                  <h3 className="text-xl sm:text-2xl font-bold text-slate-950 tracking-tight leading-snug">
                    {slide.title}
                  </h3>

                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-normal max-w-xl">
                    {slide.desc}
                  </p>

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
                    <Link
                      href={slide.btnLink}
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#009951] hover:bg-[#008043] text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors cursor-pointer group"
                    >
                      <span>{slide.btnText}</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                    </Link>

                    <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-full border border-zinc-200 shadow-xs">
                      <button
                        type="button"
                        onClick={() => setActiveSlide((p) => (p > 0 ? p - 1 : safetySlides.length - 1))}
                        className="w-6 h-6 rounded-full hover:bg-zinc-100 text-zinc-600 hover:text-zinc-950 flex items-center justify-center transition cursor-pointer"
                        title="Slide trước"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>

                      <div className="flex items-center gap-1.5 px-1">
                        {safetySlides.map((s, dIdx) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setActiveSlide(dIdx)}
                            className={`h-1.5 rounded-full transition-all cursor-pointer ${
                              dIdx === activeSlide ? "w-6 bg-[#009951]" : "w-2 bg-slate-300 hover:bg-emerald-300"
                            }`}
                            title={`Chuyển đến slide ${dIdx + 1}`}
                          />
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => setActiveSlide((p) => (p < safetySlides.length - 1 ? p + 1 : 0))}
                        className="w-6 h-6 rounded-full hover:bg-zinc-100 text-zinc-600 hover:text-zinc-950 flex items-center justify-center transition cursor-pointer"
                        title="Slide kế tiếp"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="md:col-span-5 relative flex items-center justify-center">
                  <div className="w-full h-48 sm:h-60 rounded-xl overflow-hidden border border-zinc-200 relative group bg-zinc-100">
                    <img
                      src={slide.image}
                      alt={slide.imageAlt}
                      className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute bottom-3 right-3 px-3 py-1 rounded-lg bg-white/95 backdrop-blur-xs border border-zinc-200 text-[11px] font-medium text-zinc-900 flex items-center gap-1.5 shadow-xs">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{slide.imageTag}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 2. SECTION TITLE & TABS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-200">
        <div className="flex items-center gap-3 sm:gap-4 flex-wrap">
          <h2 className="text-xl sm:text-2xl font-bold text-zinc-950 tracking-tight">
            {isVi ? "Việc làm nổi bật" : "Featured Jobs"}
          </h2>

          {/* Real Count Toggle Pills */}
          <div className="inline-flex p-1 rounded-xl bg-zinc-100 border border-zinc-200/90">
            <button
              type="button"
              onClick={() => handleTabChange("all")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                officeTab === "all"
                  ? "bg-[#009951] text-white shadow-xs"
                  : "text-zinc-600 hover:text-[#00875a] hover:bg-white/70"
              }`}
            >
              <span>{isVi ? "Tất cả" : "All"}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                  officeTab === "all" ? "bg-white/20 text-white" : "bg-zinc-200 text-zinc-700"
                }`}
              >
                {liveJobs.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange("office")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                officeTab === "office"
                  ? "bg-[#009951] text-white shadow-xs"
                  : "text-zinc-600 hover:text-[#00875a] hover:bg-white/70"
              }`}
            >
              <span>{isVi ? "Việc văn phòng" : "Office Jobs"}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                  officeTab === "office" ? "bg-white/20 text-white" : "bg-zinc-200 text-zinc-700"
                }`}
              >
                {officeCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange("general")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                officeTab === "general"
                  ? "bg-[#009951] text-white shadow-xs"
                  : "text-zinc-600 hover:text-[#00875a] hover:bg-white/70"
              }`}
            >
              <span>{isVi ? "Thực tập & Phổ thông" : "Intern & General"}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                  officeTab === "general" ? "bg-white/20 text-white" : "bg-zinc-200 text-zinc-700"
                }`}
              >
                {generalCount}
              </span>
            </button>
          </div>
        </div>

        {/* Right side: View All link & Pagination Arrows */}
        <div className="flex items-center gap-3">
          <Link
            href="/jobs"
            className="text-xs font-semibold text-[#00875a] hover:text-[#006b47] transition flex items-center gap-1"
          >
            <span>{isVi ? "Xem tất cả" : "View All"}</span>
            <span className="text-zinc-400 font-mono">({filteredJobs.length})</span>
          </Link>

          <span className="text-xs font-mono text-zinc-400 select-none">
            {currentPage + 1}/{totalPages}
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrevPage}
              disabled={totalPages <= 1}
              className="w-7 h-7 rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:text-zinc-950 hover:border-zinc-400 hover:bg-zinc-50 flex items-center justify-center text-xs transition-all active:scale-95 cursor-pointer shadow-2xs disabled:opacity-40"
              title={isVi ? "Trang trước" : "Previous"}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleNextPage}
              disabled={totalPages <= 1}
              className="w-7 h-7 rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:text-zinc-950 hover:border-zinc-400 hover:bg-zinc-50 flex items-center justify-center text-xs transition-all active:scale-95 cursor-pointer shadow-2xs disabled:opacity-40"
              title={isVi ? "Trang tiếp" : "Next"}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 3. FILTER TOOLBAR: DROPDOWN & CHIPS */}
      <div className="flex items-center gap-2 pt-3 pb-3 relative">
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setIsCriterionDropdownOpen(!isCriterionDropdownOpen)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700 hover:border-zinc-400 hover:bg-zinc-50 hover:text-zinc-950 transition cursor-pointer shadow-2xs"
          >
            <span className="text-zinc-400">{isVi ? "Lọc theo:" : "Filter:"}</span>
            <span className="font-semibold text-zinc-950">{criterionLabels[filterCriterion]}</span>
            <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
          </button>

          {isCriterionDropdownOpen && (
            <div className="absolute top-full left-0 mt-1.5 w-44 bg-white rounded-xl shadow-lg border border-zinc-200 py-1 z-30 animate-in fade-in duration-100">
              {(["location", "salary", "experience", "category"] as const).map((crit) => (
                <button
                  key={crit}
                  type="button"
                  onClick={() => handleCriterionChange(crit)}
                  className={`w-full text-left px-3 py-1.5 text-xs font-medium flex items-center justify-between hover:bg-zinc-100 hover:text-zinc-950 transition cursor-pointer ${
                    filterCriterion === crit ? "text-zinc-950 bg-zinc-100 font-bold" : "text-zinc-700"
                  }`}
                >
                  <span>{criterionLabels[crit]}</span>
                  {filterCriterion === crit && <CheckCircle2 className="w-3.5 h-3.5 text-zinc-950" />}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => scrollChips("left")}
          className="w-6 h-6 rounded-lg border border-zinc-200 bg-white flex items-center justify-center text-zinc-500 hover:text-zinc-950 hover:border-zinc-400 hover:bg-zinc-50 transition shrink-0 cursor-pointer shadow-2xs"
          title={isVi ? "Cuộn sang trái" : "Scroll left"}
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        <div ref={chipsScrollRef} className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth py-1">
          {filterChips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => handleChipChange(chip.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all shrink-0 cursor-pointer flex items-center gap-1 ${
                activeChip === chip.id
                  ? "bg-zinc-900 text-white font-semibold shadow-xs ring-1 ring-zinc-800"
                  : "bg-white border border-zinc-200 text-zinc-600 hover:text-zinc-950 hover:border-zinc-300 hover:bg-zinc-50 shadow-2xs"
              }`}
            >
              <span>{chip.label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => scrollChips("right")}
          className="w-6 h-6 rounded-lg border border-zinc-200 bg-white flex items-center justify-center text-zinc-500 hover:text-zinc-950 hover:border-zinc-400 hover:bg-zinc-50 transition shrink-0 cursor-pointer shadow-2xs"
          title={isVi ? "Cuộn sang phải" : "Scroll right"}
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 4. HINT ALERT BANNER */}
      {showHint && (
        <div className="my-2 p-2.5 px-4 rounded-xl bg-zinc-50 border border-zinc-200 flex items-center justify-between text-xs text-zinc-700 shadow-2xs">
          <div className="flex items-center gap-2">
            <Lightbulb className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
            <span>
              {isVi ? (
                <>
                  <span className="font-semibold text-zinc-950">Gợi ý:</span> Nhấn vào bất kỳ việc làm nào để xem mô tả chi tiết, so khớp AI với CV của bạn và ứng tuyển trực tiếp.
                </>
              ) : (
                <>
                  <span className="font-semibold text-zinc-950">Tip:</span> Click any job card to inspect full requirements, check AI CV compatibility, and apply directly.
                </>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowHint(false)}
            className="text-zinc-400 hover:text-zinc-700 p-1 rounded-md hover:bg-zinc-200 cursor-pointer transition"
            title={isVi ? "Đóng gợi ý" : "Dismiss"}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 5. JOB CARDS GRID (Live Data / Skeleton / Empty State) */}
      {loadingJobs ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-white rounded-2xl p-4 border border-zinc-200/80 animate-pulse space-y-3"
            >
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-xl bg-zinc-100 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 bg-zinc-100 rounded w-3/4" />
                  <div className="h-3 bg-zinc-100 rounded w-1/2" />
                </div>
              </div>
              <div className="h-3 bg-zinc-100 rounded w-full" />
              <div className="flex justify-between pt-2 border-t border-zinc-100">
                <div className="h-5 bg-zinc-100 rounded w-24" />
                <div className="h-5 bg-zinc-100 rounded w-20" />
              </div>
            </div>
          ))}
        </div>
      ) : fetchError ? (
        <div className="py-12 text-center bg-rose-50/50 rounded-2xl border border-rose-200 my-4 px-4">
          <p className="text-sm font-semibold text-rose-800">{fetchError}</p>
        </div>
      ) : displayedJobs.length === 0 ? (
        <div className="py-16 text-center bg-zinc-50 rounded-2xl border border-dashed border-zinc-300 my-4">
          <Building2 className="w-10 h-10 text-zinc-400 mx-auto mb-2" />
          <h4 className="text-sm font-semibold text-zinc-900">
            {liveJobs.length === 0
              ? isVi
                ? "Chưa có tin tuyển dụng nào đang mở"
                : "No published jobs available yet"
              : isVi
              ? "Không tìm thấy việc làm phù hợp với bộ lọc"
              : "No jobs matching your filter"}
          </h4>
          {liveJobs.length > 0 && (
            <>
              <p className="text-xs text-zinc-500 mt-1">
                {isVi
                  ? "Vui lòng chọn bộ lọc khác hoặc đặt lại bộ lọc để xem toàn bộ việc làm"
                  : "Try selecting another filter or reset filters to view all jobs"}
              </p>
              <button
                type="button"
                onClick={() => {
                  setOfficeTab("all");
                  setActiveChip("all");
                }}
                className="mt-3 px-4 py-1.5 bg-zinc-900 text-white text-xs font-medium rounded-lg hover:bg-black transition cursor-pointer shadow-xs"
              >
                {isVi ? "Xem tất cả việc làm" : "Reset Filters"}
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-3">
          {displayedJobs.map((job) => {
            const isSaved = savedJobIds.includes(job.id);

            return (
              <div
                key={job.id}
                onClick={() => router.push(`/jobs?jobId=${job.id}`)}
                className="group relative bg-white rounded-2xl p-4 border border-zinc-200/90 hover:border-emerald-300 hover:shadow-xl hover:-translate-y-1 transition-all duration-200 flex flex-col justify-between cursor-pointer"
              >
                <div>
                  <div className="flex items-start gap-3">
                    <CompanyBrandLogo
                      brand={job.brand}
                      companyName={job.company}
                      className="group-hover:scale-105 transition-transform duration-200 shrink-0 shadow-2xs"
                    />

                    <div className="flex-1 min-w-0">
                      <div className="relative group/title">
                        <Link
                          href={`/jobs?jobId=${job.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="block font-bold text-zinc-950 text-xs sm:text-[13px] leading-snug group-hover:text-[#00875a] hover:text-[#00875a] transition-colors line-clamp-2 min-h-[2.2rem]"
                          title={job.title}
                        >
                          {job.title}
                        </Link>

                        {job.descriptionSnippet && (
                          <div className="absolute left-0 bottom-full mb-2 w-72 sm:w-80 bg-white/98 rounded-xl p-3.5 shadow-xl border border-zinc-300 ring-1 ring-zinc-900/5 z-50 pointer-events-none opacity-0 translate-y-1 group-hover/title:opacity-100 group-hover/title:translate-y-0 transition-all duration-150 hidden sm:block">
                            <div className="flex items-center justify-between pb-2 mb-2 border-b border-zinc-100">
                              <span className="text-[11px] font-semibold text-zinc-950 truncate pr-2">{job.company}</span>
                              <span className="text-[10px] font-mono text-zinc-700 bg-zinc-100 border border-zinc-200 px-1.5 py-0.5 rounded font-semibold shrink-0">
                                {job.jobLevelLabel}
                              </span>
                            </div>
                            <p className="text-xs font-semibold text-zinc-900 line-clamp-2 leading-tight mb-1.5">
                              {job.title}
                            </p>
                            <p className="text-[11px] text-zinc-600 line-clamp-3 leading-relaxed">
                              {job.descriptionSnippet}...
                            </p>
                          </div>
                        )}
                      </div>

                      <p className="text-[11px] text-zinc-500 font-medium truncate mt-1 flex items-center gap-1">
                        <span className="truncate">{job.company}</span>
                      </p>
                    </div>
                  </div>

                  {/* Middle Section: Experience & Job Meta */}
                  <div className="mt-3 pt-2.5 border-t border-zinc-100 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-[11px] text-zinc-500">
                      <span className="font-medium text-zinc-600 flex items-center gap-1">
                        <Briefcase className="w-3 h-3 text-zinc-400" />
                        {job.experience === "none"
                          ? isVi
                            ? "Không yêu cầu KN"
                            : "No exp required"
                          : job.experience === "1to2"
                          ? isVi
                            ? "1-2 năm kinh nghiệm"
                            : "1-2 years exp"
                          : job.experience === "3to5"
                          ? isVi
                            ? "3-5 năm kinh nghiệm"
                            : "3-5 years exp"
                          : isVi
                          ? "5+ năm kinh nghiệm"
                          : "5+ years exp"}
                      </span>
                      <span className="text-[10px] font-mono text-zinc-400">{job.postedTime}</span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-nowrap overflow-hidden h-[24px]">
                      <span className="px-2 py-0.5 rounded bg-zinc-100 text-zinc-700 text-[10px] font-medium shrink-0">
                        {job.jobLevelLabel}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-zinc-100 text-zinc-600 text-[10px] font-medium shrink-0">
                        {job.jobTypeLabel}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom Section: Salary Badge + Location Tag + Heart Save Button */}
                <div className="flex items-center justify-between gap-2 pt-3 mt-3 border-t border-zinc-100">
                  <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80 shrink-0">
                      {job.salary}
                    </span>

                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-50 text-slate-600 border border-slate-200 max-w-[130px] truncate">
                      <MapPin className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                      <span className="truncate">{job.location}</span>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSaveJob(job.id);
                    }}
                    className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-all cursor-pointer shrink-0 shadow-2xs active:scale-90 ${
                      isSaved
                        ? "bg-rose-50 border-rose-200 text-rose-600 shadow-xs"
                        : "border-zinc-200 bg-white text-zinc-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50/50"
                    }`}
                    title={isSaved ? (isVi ? "Bỏ lưu việc làm" : "Unsave job") : (isVi ? "Lưu việc làm" : "Save job")}
                  >
                    <Heart className={`w-3.5 h-3.5 ${isSaved ? "fill-current" : ""}`} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* BOTTOM PAGINATION DOTS / BAR */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-6">
          <button
            type="button"
            onClick={handlePrevPage}
            disabled={currentPage === 0}
            className="w-7 h-7 rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:text-zinc-950 hover:border-zinc-400 hover:bg-zinc-50 flex items-center justify-center text-xs transition-all active:scale-95 disabled:opacity-30 disabled:pointer-events-none cursor-pointer shadow-2xs"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center gap-1.5">
            {Array.from({ length: totalPages }).map((_, pIdx) => (
              <button
                key={pIdx}
                type="button"
                onClick={() => setCurrentPage(pIdx)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  pIdx === currentPage ? "w-6 bg-[#009951]" : "w-1.5 bg-zinc-300 hover:bg-emerald-400"
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={handleNextPage}
            disabled={currentPage === totalPages - 1}
            className="w-7 h-7 rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:text-zinc-950 hover:border-zinc-400 hover:bg-zinc-50 flex items-center justify-center text-xs transition-all active:scale-95 disabled:opacity-30 disabled:pointer-events-none cursor-pointer shadow-2xs"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </section>
  );
}
