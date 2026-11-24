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
  DollarSign,
  Briefcase,
  Sparkles,
  Flame,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  Clock,
  Eye,
  SlidersHorizontal,
  Bookmark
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
  badges?: ("HOT" | "PRO" | "AI Match")[];
  aiScore?: number;
  skills: string[];
  benefits: string[];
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
  className = ""
}: {
  brand: string;
  companyName?: string;
  className?: string;
}) {
  const logoSrc = OFFICIAL_BRAND_LOGOS[brand];

  return (
    <div
      className={`w-12 h-12 rounded-xl bg-white border border-slate-200/90 shadow-2xs flex items-center justify-center p-1.5 shrink-0 overflow-hidden ${className}`}
    >
      {logoSrc ? (
        <img
          src={logoSrc}
          alt={companyName || brand}
          className="w-full h-full object-contain"
          loading="lazy"
        />
      ) : (
        <span className="font-bold text-sm text-zinc-950">
          {brand.substring(0, 2).toUpperCase()}
        </span>
      )}
    </div>
  );
}

export const FEATURED_JOBS_LIST: FeaturedJobItem[] = [
  // ==========================================================
  // PAGE 1 (OFFICE JOBS - TOP PRESTIGIOUS ENTERPRISES)
  // ==========================================================
  {
    id: "f0000000-0000-0000-0000-000000000001",
    brand: "shopee",
    title: "Senior Data Analyst - Growth & E-Commerce Campaign Analytics",
    company: "Shopee Vietnam Pte. Ltd.",
    salary: "32 - 48 triệu",
    location: "Hồ Chí Minh",
    region: "hcm",
    type: "office",
    category: "it",
    salaryRange: "25to40",
    experience: "1to2",
    badges: ["HOT"],
    aiScore: 97,
    skills: ["SQL Optimization", "Python", "Tableau", "E-Commerce Metrics"],
    benefits: ["Bảo hiểm sức khỏe toàn diện", "Snack & đồ uống miễn phí", "Nghỉ phép 18 ngày/năm"],
    postedTime: "1 giờ trước"
  },
  {
    id: "f0000000-0000-0000-0000-000000000002",
    brand: "momo",
    title: "Senior UI/UX Designer - Smart Wallet & FinTech Ecosystem",
    company: "Ví Điện Tử MoMo (M-Service)",
    salary: "28 - 42 triệu",
    location: "Hồ Chí Minh",
    region: "hcm",
    type: "office",
    category: "it",
    salaryRange: "25to40",
    experience: "3to5",
    badges: ["HOT", "AI Match"],
    aiScore: 98,
    skills: ["Figma Design System", "User Research", "Interaction Design", "Fintech Mobile"],
    benefits: ["Trợ cấp công nghệ 30M/năm", "Khu làm việc chuẩn Silicon Valley", "Cơm trưa buffet"],
    postedTime: "2 giờ trước"
  },
  {
    id: "f0000000-0000-0000-0000-000000000003",
    brand: "fpt",
    title: "Senior Fullstack AI Engineer (Next.js 15, Python & LLM Pipelines)",
    company: "Tập Đoàn FPT - FPT Software Global",
    salary: "35 - 55 triệu",
    location: "Hà Nội",
    region: "hanoi",
    type: "office",
    category: "it",
    salaryRange: "25to40",
    experience: "3to5",
    badges: ["HOT", "AI Match"],
    aiScore: 99,
    skills: ["Next.js", "React", "Python", "GenAI", "LangChain"],
    benefits: ["Cơ hội Onsite Nhật / Mỹ", "MacBook Pro M3 Max", "Bảo hiểm FPT Care cao cấp"],
    postedTime: "1 giờ trước"
  },
  {
    id: "f0000000-0000-0000-0000-000000000004",
    brand: "viettel",
    title: "Chuyên Viên Giải Pháp Cloud & An Ninh Mạng SOC L2 (Viettel Telecom)",
    company: "Tập Đoàn Công Nghiệp - Viễn Thông Quân Đội (Viettel)",
    salary: "28 - 45 triệu",
    location: "Hà Nội",
    region: "hanoi",
    type: "office",
    category: "it",
    salaryRange: "25to40",
    experience: "1to2",
    badges: ["PRO"],
    aiScore: 95,
    skills: ["Cloud Architecture", "SOC Analysis", "Kubernetes", "Linux Security"],
    benefits: ["Thu nhập 18-20 tháng lương/năm", "Học bổng chứng chỉ quốc tế", "Nghỉ mát hàng năm"],
    postedTime: "3 giờ trước"
  },
  {
    id: "f0000000-0000-0000-0000-000000000005",
    brand: "techcombank",
    title: "Giám Đốc Khách Hàng Ưu Tiên (Priority Banking Relationship Manager)",
    company: "Ngân Hàng TMCP Kỹ Thương Việt Nam (Techcombank)",
    salary: "30 - 50 triệu",
    location: "Hà Nội",
    region: "hanoi",
    type: "office",
    category: "sales",
    salaryRange: "over40",
    experience: "3to5",
    badges: ["PRO"],
    aiScore: 96,
    skills: ["Quản lý gia sản", "Chứng khoán", "Bảo hiểm nhân thọ", "Tư vấn đầu tư"],
    benefits: ["Thưởng quý vượt bậc", "Hội nghị thường niên tại châu Âu", "Chế độ bảo hiểm y tế toàn cầu"],
    postedTime: "Hôm nay"
  },
  {
    id: "f0000000-0000-0000-0000-000000000006",
    brand: "vng",
    title: "Product Manager - Zalo Mini App Platform & Social Commerce",
    company: "Công Ty Cổ Phần VNG (VNG Campus)",
    salary: "35 - 55 triệu",
    location: "Hồ Chí Minh",
    region: "hcm",
    type: "office",
    category: "it",
    salaryRange: "25to40",
    experience: "3to5",
    badges: ["HOT", "AI Match"],
    aiScore: 98,
    skills: ["Product Roadmap", "Growth Hacking", "UX Metrics", "API Integration"],
    benefits: ["Làm việc tại VNG Campus 5 sao", "Hồ bơi & Gym miễn phí", "Thưởng ESOP cổ phiếu"],
    postedTime: "Hôm nay"
  },
  {
    id: "f0000000-0000-0000-0000-000000000007",
    brand: "vinfast",
    title: "Kỹ Sư Thiết Kế Hệ Thống Pin Xe Điện R&D (EV Battery Thermal System)",
    company: "Tập Đoàn VinFast (Vingroup)",
    salary: "35 - 60 triệu",
    location: "Hà Nội",
    region: "hanoi",
    type: "office",
    category: "manufacturing",
    salaryRange: "over40",
    experience: "3to5",
    badges: ["HOT", "PRO"],
    aiScore: 97,
    skills: ["Battery Management", "CAD/CAE", "Electrical Simulation", "ISO 26262"],
    benefits: ["Hỗ trợ căn hộ cao cấp Vinhomes", "Xe đưa đón tiện nghi", "Đào tạo tại Đức & Mỹ"],
    postedTime: "4 giờ trước"
  },
  {
    id: "f0000000-0000-0000-0000-000000000008",
    brand: "samsung",
    title: "Chuyên Viên Quản Lý Chất Lượng Cấp Cao (QA/QC Senior Specialist)",
    company: "Samsung Electronics Vietnam Complex",
    salary: "22 - 35 triệu",
    location: "Hà Nội",
    region: "hanoi",
    type: "office",
    category: "manufacturing",
    salaryRange: "15to25",
    experience: "1to2",
    badges: ["AI Match"],
    aiScore: 94,
    skills: ["Six Sigma", "ISO 9001", "Kiểm thử linh kiện", "Tiếng Anh/Hàn giao tiếp"],
    benefits: ["Thưởng KPI tháng & năm hấp dẫn", "Xe đưa đón nội thành", "Bảo hiểm Samsung Care VIP"],
    postedTime: "5 giờ trước"
  },
  {
    id: "f0000000-0000-0000-0000-000000000009",
    brand: "grab",
    title: "Operations & Merchant Growth Specialist - Food & Mobility Business",
    company: "Công Ty TNHH Grab (Grab Vietnam)",
    salary: "22 - 35 triệu",
    location: "Hồ Chí Minh",
    region: "hcm",
    type: "office",
    category: "marketing",
    salaryRange: "15to25",
    experience: "1to2",
    badges: ["HOT"],
    aiScore: 93,
    skills: ["Merchant Acquisition", "Campaign Growth", "Data Storytelling", "SQL"],
    benefits: ["Gói GrabCredits sử dụng hàng tháng", "Môi trường quốc tế linh hoạt", "Bảo hiểm sức khỏe cao cấp"],
    postedTime: "2 giờ trước"
  },

  // ==========================================================
  // PAGE 2 (OFFICE JOBS - NATIONWIDE PRESTIGIOUS CORPORATIONS)
  // ==========================================================
  {
    id: "f0000000-0000-0000-0000-000000000010",
    brand: "mbbank",
    title: "Chuyên Viên Quản Hệ Khách Hàng Doanh Nghiệp Lớn (Corporate Banking RM)",
    company: "Ngân Hàng TMCP Quân Đội (MBBank)",
    salary: "25 - 40 triệu",
    location: "Hà Nội",
    region: "hanoi",
    type: "office",
    category: "sales",
    salaryRange: "25to40",
    experience: "1to2",
    badges: ["PRO"],
    aiScore: 95,
    skills: ["Tín dụng doanh nghiệp", "Thẩm định tài chính", "Quan hệ khách hàng"],
    benefits: ["Thưởng cuối năm 4-6 tháng lương", "Gói vay ưu đãi nhân viên", "Đồng phục cao cấp"],
    postedTime: "3 giờ trước"
  },
  {
    id: "f0000000-0000-0000-0000-000000000011",
    brand: "vietcombank",
    title: "Chuyên Viên Thẩm Định Dự Án & Thanh Toán Quốc Tế (Trade Finance)",
    company: "Ngân Hàng TMCP Ngoại Thương Việt Nam (Vietcombank)",
    salary: "24 - 38 triệu",
    location: "Hồ Chí Minh",
    region: "hcm",
    type: "office",
    category: "sales",
    salaryRange: "15to25",
    experience: "1to2",
    badges: ["PRO"],
    aiScore: 96,
    skills: ["Thanh toán quốc tế", "Thẩm định tín dụng", "L/C & T/T", "Tiếng Anh tài chính"],
    benefits: ["Môi trường hàng đầu ngành ngân hàng", "Chế độ đãi ngộ vượt bậc", "Khám sức khỏe VIP"],
    postedTime: "Hôm qua"
  },
  {
    id: "f0000000-0000-0000-0000-000000000012",
    brand: "mwg",
    title: "Trưởng Phòng Quản Lý Vận Hành Chuỗi Bách Hóa Xanh & Điện Máy Xanh",
    company: "Công Ty Cổ Phần Đầu Tư Thế Giới Di Động (MWG)",
    salary: "25 - 38 triệu",
    location: "Hồ Chí Minh",
    region: "hcm",
    type: "office",
    category: "sales",
    salaryRange: "25to40",
    experience: "3to5",
    badges: ["HOT"],
    aiScore: 92,
    skills: ["Quản lý chuỗi bán lẻ", "Tối ưu chi phí P&L", "Quản trị nhân sự chuỗi", "KPI"],
    benefits: ["Thưởng ESOP hàng đầu thị trường", "Mua hàng giảm giá đặc biệt", "Cơ hội Giám đốc Vùng"],
    postedTime: "4 giờ trước"
  },
  {
    id: "f0000000-0000-0000-0000-000000000013",
    brand: "fpt",
    title: "Lead Cloud Solution Architect (AWS / Azure & Microservices)",
    company: "FPT Software Đà Nẵng - FPT Complex",
    salary: "30 - 50 triệu",
    location: "Đà Nẵng",
    region: "danang",
    type: "office",
    category: "it",
    salaryRange: "25to40",
    experience: "3to5",
    badges: ["HOT", "AI Match"],
    aiScore: 98,
    skills: ["AWS Solutions", "Docker / Kubernetes", "Terraform", "System Architecture"],
    benefits: ["Làm việc tại FPT Complex xanh bậc nhất", "Hỗ trợ tái định cư Đà Nẵng", "Cấp MacBook Pro"],
    postedTime: "6 giờ trước"
  },
  {
    id: "f0000000-0000-0000-0000-000000000014",
    brand: "highlands",
    title: "Cửa Hàng Trưởng Flagship Store - Quản Lý Vận Hành F&B Quốc Tế",
    company: "Tập Đoàn Highlands Coffee International",
    salary: "15 - 22 triệu",
    location: "Đà Nẵng",
    region: "danang",
    type: "office",
    category: "hospitality",
    salaryRange: "15to25",
    experience: "1to2",
    badges: [],
    aiScore: 89,
    skills: ["F&B Operations", "Chăm sóc khách hàng", "Cost Control", "Đào tạo nhân sự"],
    benefits: ["Thưởng KPI doanh số cửa hàng", "Bảo hiểm tai nạn 24/7", "Được cấp học bổng quản trị chuỗi"],
    postedTime: "5 giờ trước"
  },
  {
    id: "f0000000-0000-0000-0000-000000000015",
    brand: "unilever",
    title: "Brand Manager - Quản Trị Nhãn Hàng Chăm Sóc Sắc Đẹp & Cá Nhân",
    company: "Công Ty TNHH Quốc Tế Unilever Việt Nam",
    salary: "30 - 45 triệu",
    location: "Hồ Chí Minh",
    region: "hcm",
    type: "office",
    category: "marketing",
    salaryRange: "25to40",
    experience: "3to5",
    badges: ["HOT"],
    aiScore: 95,
    skills: ["Brand Strategy", "Market Insight", "Campaign Launch", "P&L Management"],
    benefits: ["Môi trường làm việc đa quốc gia chuẩn Top 1 VN", "Sản phẩm công ty miễn phí", "Lương tháng 14"],
    postedTime: "Hôm nay"
  },
  {
    id: "f0000000-0000-0000-0000-000000000016",
    brand: "tiki",
    title: "Senior Business Development Lead - Marketplace & Brand Partnerships",
    company: "Công Ty Cổ Phần Tiki (Tiki.vn)",
    salary: "25 - 38 triệu",
    location: "Hồ Chí Minh",
    region: "hcm",
    type: "office",
    category: "sales",
    salaryRange: "25to40",
    experience: "1to2",
    badges: ["AI Match"],
    aiScore: 93,
    skills: ["B2B Sales", "Thương mại điện tử", "Đàm phán hợp đồng", "Phát triển đối tác"],
    benefits: ["Chính sách cổ phiếu Tiki", "Gói TikiNOW miễn phí trọn đời", "Làm việc Hybrid linh hoạt"],
    postedTime: "Hôm qua"
  },
  {
    id: "f0000000-0000-0000-0000-000000000017",
    brand: "honda",
    title: "Kỹ Sư Quản Lý Kỹ Thuật Dây Chuyền Lắp Ráp Ô Tô & Động Cơ",
    company: "Công Ty Honda Việt Nam (HVN)",
    salary: "20 - 30 triệu",
    location: "Hà Nội",
    region: "hanoi",
    type: "office",
    category: "manufacturing",
    salaryRange: "15to25",
    experience: "1to2",
    badges: ["PRO"],
    aiScore: 91,
    skills: ["Kỹ thuật cơ khí", "Dây chuyền tự động", "Kaizen / 5S", "Bảo trì công nghiệp"],
    benefits: ["Mua xe máy & ô tô Honda giảm giá", "Trợ cấp sinh hoạt & chuyên cần", "Du lịch công ty"],
    postedTime: "2 ngày trước"
  },
  {
    id: "f0000000-0000-0000-0000-000000000018",
    brand: "vpbank",
    title: "Trưởng Nhóm Phát Triển Sản Phẩm Thẻ Tín Dụng & Vay Tiêu Dùng",
    company: "Ngân Hàng TMCP Việt Nam Thịnh Vượng (VPBank)",
    salary: "26 - 42 triệu",
    location: "Hà Nội",
    region: "hanoi",
    type: "office",
    category: "sales",
    salaryRange: "25to40",
    experience: "1to2",
    badges: ["HOT"],
    aiScore: 94,
    skills: ["Sản phẩm thẻ", "Fintech Lending", "Phân tích rủi ro", "Marketing tài chính"],
    benefits: ["Thưởng hiệu quả kinh doanh cực lớn", "Bảo hiểm sức khỏe VPBank Care", "Môi trường trẻ trung"],
    postedTime: "1 ngày trước"
  },

  // ==========================================================
  // GENERAL JOBS (VIỆC PHỔ THÔNG - FAMOUS ENTERPRISES)
  // ==========================================================
  {
    id: "f0000000-0000-0000-0000-000000000019",
    brand: "shopee",
    title: "Giám Sát Vận Hành Hub Phân Loại Hàng Hóa Tự Động SPX Express",
    company: "Shopee Express Logistics Vietnam",
    salary: "14 - 20 triệu",
    location: "Hồ Chí Minh",
    region: "hcm",
    type: "general",
    category: "logistics",
    salaryRange: "under15",
    experience: "1to2",
    badges: ["PRO"],
    aiScore: 94,
    skills: ["Quản lý ca phân loại", "Vận hành băng chuyền tự động", "An toàn kho", "Xử lý hàng gấp"],
    benefits: ["Bảo hiểm sức khỏe PTI", "Thưởng lễ tết & tháng 13", "Phụ cấp ca đêm và chuyên cần"],
    postedTime: "1 ngày trước"
  },
  {
    id: "f0000000-0000-0000-0000-000000000020",
    brand: "viettel",
    title: "Kỹ Thuật Viên Triển Khai Mạng Cáp Quang & Thiết Bị Viễn Thông 5G",
    company: "Tổng Công Ty Mạng Lưới Viettel (Viettel Networks)",
    salary: "13 - 18 triệu",
    location: "Hà Nội",
    region: "hanoi",
    type: "general",
    category: "manufacturing",
    salaryRange: "under15",
    experience: "1to2",
    badges: [],
    aiScore: 90,
    skills: ["Hạ tầng viễn thông", "Cáp quang FTTH", "Thiết bị trạm BTS", "Lắp đặt kỹ thuật"],
    benefits: ["Được trang bị xe máy & đồ bảo hộ", "Bảo hiểm quân đội MIC", "Thưởng lễ tết đầy đủ"],
    postedTime: "3 giờ trước"
  },
  {
    id: "f0000000-0000-0000-0000-000000000021",
    brand: "pharmacity",
    title: "Dược Sĩ Tư Vấn Đứng Quầy - Ca Xoay Linh Hoạt (Có Chứng Chỉ Hành Nghề)",
    company: "Chuỗi Nhà Thuốc Tiện Lợi Pharmacity",
    salary: "11 - 16 triệu",
    location: "Hồ Chí Minh",
    region: "hcm",
    type: "general",
    category: "sales",
    salaryRange: "under15",
    experience: "none",
    badges: ["AI Match"],
    aiScore: 95,
    skills: ["Dược lâm sàng", "Kỹ năng tư vấn", "Quản lý hạn dùng thuốc", "Giao tiếp thân thiện"],
    benefits: ["Hoa hồng trên từng đơn thuốc", "Đào tạo liên tục cập nhật dược lý", "Cơ hội thăng tiến Cửa hàng trưởng"],
    postedTime: "Hôm qua"
  },
  {
    id: "f0000000-0000-0000-0000-000000000022",
    brand: "mwg",
    title: "Quản Lý Ca Bán Hàng & Chăm Sóc Khách Hàng - Chuỗi Thế Giới Di Động",
    company: "Công Ty Cổ Phần Thế Giới Di Động (MWG)",
    salary: "12 - 18 triệu",
    location: "Hồ Chí Minh",
    region: "hcm",
    type: "general",
    category: "sales",
    salaryRange: "under15",
    experience: "none",
    badges: ["HOT"],
    aiScore: 93,
    skills: ["Bán hàng công nghệ", "Tư vấn điện thoại/laptop", "Giao tiếp vui vẻ", "Kiểm kê hàng hóa"],
    benefits: ["Thưởng doanh số siêu thị tháng", "Đồng phục cao cấp", "Mua đồ công nghệ giá gốc"],
    postedTime: "Hôm nay"
  },
  {
    id: "f0000000-0000-0000-0000-000000000023",
    brand: "highlands",
    title: "Tổ Trưởng Phục Vụ & Pha Chế Barista Chuỗi Flagship Store",
    company: "Highlands Coffee Việt Nam",
    salary: "10 - 15 triệu",
    location: "Hồ Chí Minh",
    region: "hcm",
    type: "general",
    category: "hospitality",
    salaryRange: "under15",
    experience: "none",
    badges: [],
    aiScore: 90,
    skills: ["Barista pha chế", "Quản lý ca trực", "Chăm sóc khách hàng", "Tiếng Anh cơ bản"],
    benefits: ["Tips & thưởng doanh thu tháng", "Đào tạo kỹ năng Barista chuyên nghiệp", "Bảo hiểm đầy đủ"],
    postedTime: "4 giờ trước"
  },
  {
    id: "f0000000-0000-0000-0000-000000000024",
    brand: "grab",
    title: "Điều Phối Viên Đội Xe & Hỗ Trợ Đối Tác Tài Xế GrabCar / GrabBike",
    company: "Công Ty TNHH Grab (Trung Tâm Hỗ Trợ Đối Tác)",
    salary: "11 - 16 triệu",
    location: "Đà Nẵng",
    region: "danang",
    type: "general",
    category: "logistics",
    salaryRange: "under15",
    experience: "none",
    badges: ["AI Match"],
    aiScore: 91,
    skills: ["Hỗ trợ tài xế", "Đào tạo văn hóa Grab", "Kỹ năng lắng nghe", "Gõ máy tính 45+ WPM"],
    benefits: ["Mã giảm giá GrabFood/GrabBike", "Văn phòng máy lạnh hiện đại", "Review lương hàng năm"],
    postedTime: "2 ngày trước"
  },
  {
    id: "f0000000-0000-0000-0000-000000000025",
    brand: "vinfast",
    title: "Kỹ Thuật Viên Sửa Chữa & Bảo Dưỡng Ô Tô Điện (Showroom 3S)",
    company: "Hệ Thống Showroom & Xưởng Dịch Vụ VinFast",
    salary: "15 - 22 triệu",
    location: "Hà Nội",
    region: "hanoi",
    type: "general",
    category: "manufacturing",
    salaryRange: "15to25",
    experience: "1to2",
    badges: ["HOT"],
    aiScore: 92,
    skills: ["Bảo dưỡng ô tô", "Chẩn đoán lỗi xe điện", "Sử dụng máy đọc lỗi OBD", "Điện ô tô"],
    benefits: ["Được cấp chứng chỉ kỹ thuật viên VinFast", "Trang thiết bị hiện đại chuẩn quốc tế", "Cơm trưa"],
    postedTime: "Hôm qua"
  },
  {
    id: "f0000000-0000-0000-0000-000000000026",
    brand: "tiki",
    title: "Tổ Trưởng Kho Vận Fulfillment & Đóng Gói Siêu Tốc TikiNOW",
    company: "Công Ty Cổ Phần Tiki Logistics",
    salary: "12 - 17 triệu",
    location: "Hồ Chí Minh",
    region: "hcm",
    type: "general",
    category: "logistics",
    salaryRange: "under15",
    experience: "none",
    badges: [],
    aiScore: 88,
    skills: ["Đóng gói hàng hóa", "Kiểm kê mã vạch Barcode", "Sử dụng xe nâng", "Nhanh nhẹn"],
    benefits: ["Thưởng năng suất đóng gói", "Trợ cấp cơm trưa 40k/ngày", "Môi trường kho chuẩn chuyên nghiệp"],
    postedTime: "3 ngày trước"
  },
  {
    id: "f0000000-0000-0000-0000-000000000027",
    brand: "honda",
    title: "Kỹ Thuật Viên Bảo Trì Hệ Thống Dây Chuyền Cơ Khí Tự Động Hóa",
    company: "Công Ty Honda Việt Nam (HVN)",
    salary: "13 - 19 triệu",
    location: "Hà Nội",
    region: "hanoi",
    type: "general",
    category: "manufacturing",
    salaryRange: "under15",
    experience: "1to2",
    badges: ["PRO"],
    aiScore: 91,
    skills: ["Bảo trì dây chuyền", "Khắc phục sự cố máy ép dập", "Bảo hộ lao động", "Chăm chỉ"],
    benefits: ["Đồng phục & xe đưa đón", "Cơm ca miễn phí tại nhà ăn", "Thưởng cuối năm 2-3 tháng lương"],
    postedTime: "Hôm nay"
  }
];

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
  if (lower.includes("thế giới di động") || lower.includes("mwg") || lower.includes("bách hóa xanh") || lower.includes("điện máy xanh")) return "mwg";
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
  if (text.includes("developer") || text.includes("engineer") || text.includes("ai") || text.includes("data") || text.includes("software") || text.includes("frontend") || text.includes("backend") || text.includes("it")) return "it";
  if (text.includes("marketing") || text.includes("seo") || text.includes("content") || text.includes("brand")) return "marketing";
  if (text.includes("sales") || text.includes("kinh doanh") || text.includes("bán hàng") || text.includes("tín dụng") || text.includes("ngân hàng")) return "sales";
  if (text.includes("sản xuất") || text.includes("kỹ thuật") || text.includes("bảo dưỡng") || text.includes("cơ khí") || text.includes("qa/qc")) return "manufacturing";
  if (text.includes("kho") || text.includes("vận hành") || text.includes("logistics") || text.includes("giao hàng") || text.includes("tài xế")) return "logistics";
  if (text.includes("phục vụ") || text.includes("barista") || text.includes("nhà hàng") || text.includes("khách sạn")) return "hospitality";
  if (text.includes("nhân sự") || text.includes("hr") || text.includes("tuyển dụng")) return "hr";
  return "it";
}

function detectExperience(level?: string): FeaturedJobItem["experience"] {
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
  const minM = min ? Math.round(min / 1000000) : 0;
  const maxM = max ? Math.round(max / 1000000) : 0;
  if (minM > 0 && maxM > 0) return `${minM} - ${maxM} triệu`;
  if (minM > 0) return `Từ ${minM} triệu`;
  if (maxM > 0) return `Tới ${maxM} triệu`;
  return "Cạnh tranh";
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

export function FeaturedJobsSection() {
  const router = useRouter();
  const { language, savedJobIds, toggleSaveJob } = useAppStore();
  const isVi = language === "vi";

  // Live Real PostgreSQL Jobs
  const [liveJobs, setLiveJobs] = useState<FeaturedJobItem[]>(FEATURED_JOBS_LIST);

  useEffect(() => {
    let isMounted = true;
    listPublicJobsApi({ size: 100 })
      .then((res) => {
        if (!isMounted || !res || !res.content || res.content.length === 0) return;
        const dbItems: FeaturedJobItem[] = res.content.map((bJob: BackendJobResponse) => {
          const preset = FEATURED_JOBS_LIST.find((p) => p.id === bJob.id || p.title === bJob.title);
          const brand = preset?.brand || detectBrandFromCompany(bJob.companyName);
          const salaryStr = formatSalaryRange(bJob.salaryMin, bJob.salaryMax, bJob.salaryCurrency);
          const region = detectRegion(bJob.location);
          const category = preset?.category || detectCategory(bJob.title, bJob.description);
          const exp = preset?.experience || detectExperience(bJob.jobLevel);
          const salRange = preset?.salaryRange || detectSalaryRange(bJob.salaryMin, bJob.salaryMax);
          const type = preset?.type || (bJob.jobLevel === "INTERN" || bJob.jobType === "PART_TIME" || (bJob.salaryMax && bJob.salaryMax <= 20000000) ? "general" : "office");

          return {
            id: bJob.id,
            brand: brand || "default",
            title: bJob.title,
            company: bJob.companyName,
            salary: salaryStr,
            location: bJob.location || "Toàn quốc",
            region,
            type,
            category,
            salaryRange: salRange,
            experience: exp,
            badges: preset?.badges || ["HOT"],
            aiScore: preset?.aiScore || 95,
            skills: preset?.skills || ["Kỹ năng chuyên môn", "Giao tiếp", "Làm việc nhóm"],
            benefits: preset?.benefits || ["Bảo hiểm sức khỏe", "Thưởng hiệu quả công việc", "Môi trường chuyên nghiệp"],
            postedTime: formatPostedTime(bJob.createdAt),
          };
        });
        setLiveJobs(dbItems);
      })
      .catch((err) => {
        console.error("Failed to fetch live public jobs for homepage:", err);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Filter States
  const [officeTab, setOfficeTab] = useState<"office" | "general">("office");
  const [filterCriterion, setFilterCriterion] = useState<"location" | "salary" | "experience" | "category">("location");
  const [isCriterionDropdownOpen, setIsCriterionDropdownOpen] = useState(false);
  const [activeChip, setActiveChip] = useState("all");
  const [currentPage, setCurrentPage] = useState(0);
  const [showHint, setShowHint] = useState(true);
  const [activeSlide, setActiveSlide] = useState(0);

  // 4 Cohesive Feature Banner Slides with Minimalist Monochrome & Real Photographs
  const safetySlides = useMemo(() => [
    {
      id: 0,
      badge: isVi ? "XÁC THỰC 100% • DOANH NGHIỆP UY TÍN" : "100% VERIFIED ENTERPRISES",
      badgeColor: "bg-zinc-100 text-zinc-900 border-zinc-200",
      dotColor: "bg-zinc-950",
      title: isVi
        ? "Tìm Việc An Toàn & Bảo Mật Tuyệt Đối Cùng JobMatch AI"
        : "Safe & Secure Job Search with JobMatch AI",
      desc: isVi
        ? "100% doanh nghiệp được kiểm duyệt pháp lý nghiêm ngặt, bảo mật thông tin ứng viên đa lớp và tự động cảnh báo tin tuyển dụng rủi ro bằng AI."
        : "100% verified legal business licenses, candidate privacy protection, and real-time AI scam detection.",
      btnText: isVi ? "Tìm việc an toàn ngay" : "Explore Verified Jobs",
      btnLink: "/jobs?query=verified",
      btnColor: "bg-zinc-950 hover:bg-zinc-800 text-white",
      image: "/images/banners/banner_safe_verified.webp",
      imageAlt: "Tìm việc an toàn xác thực 100%",
      imageTag: isVi ? "Pháp lý xác thực 100%" : "100% Verified License",
      themeGradient: "from-white to-zinc-50/50",
      accentBorder: "border-zinc-200",
      tagIcon: "",
    },
    {
      id: 1,
      badge: isVi ? "10,000+ CƠ HỘI • TẬP ĐOÀN HÀNG ĐẦU" : "10,000+ TOP ENTERPRISE JOBS",
      badgeColor: "bg-zinc-100 text-zinc-900 border-zinc-200",
      dotColor: "bg-zinc-950",
      title: isVi
        ? "Gia Nhập Các Tập Đoàn Công Nghệ & Tài Chính Hàng Đầu"
        : "Direct Access to FPT, Viettel, VNG, MBBank & Shopee",
      desc: isVi
        ? "Kết nối trực tiếp tới FPT, Viettel, VNG, MBBank & Shopee với chế độ đãi ngộ cạnh tranh, thưởng dự án hấp dẫn và lộ trình thăng tiến rõ ràng."
        : "Join leading tech and digital banking corporations in Vietnam with top tier compensation and clear career paths.",
      btnText: isVi ? "Khám phá việc làm tập đoàn" : "Browse Enterprise Roles",
      btnLink: "/jobs",
      btnColor: "bg-zinc-950 hover:bg-zinc-800 text-white",
      image: "/images/banners/banner_top_enterprise.webp",
      imageAlt: "Đội ngũ nhân sự tập đoàn công nghệ hàng đầu",
      imageTag: isVi ? "Top Doanh nghiệp Việt Nam" : "Top Enterprise Tier",
      themeGradient: "from-white to-zinc-50/50",
      accentBorder: "border-zinc-200",
      tagIcon: "",
    },
    {
      id: 2,
      badge: isVi ? "TĂNG 300% CƠ HỘI • CHUẨN ATS 2026" : "300% HIGHER RESPONSE • ATS 2026",
      badgeColor: "bg-zinc-100 text-zinc-900 border-zinc-200",
      dotColor: "bg-zinc-950",
      title: isVi
        ? "Tạo CV Chuẩn ATS 2026 Tự Động So Khớp Năng Lực"
        : "Build ATS 2026 CV & Automated AI Matching Score",
      desc: isVi
        ? "Hệ thống AI tự động phân tích từ khóa theo từng JD tuyển dụng, phát hiện điểm thiếu hụt kỹ năng và tối ưu hóa điểm số CV tăng 300% cơ hội trúng tuyển."
        : "AI automatically matches keywords against job descriptions, detects skill gaps, and elevates candidate visibility.",
      btnText: isVi ? "Tạo CV chuẩn ATS ngay" : "Create Free ATS CV",
      btnLink: "/cv",
      btnColor: "bg-zinc-950 hover:bg-zinc-800 text-white",
      image: "/images/banners/banner_smart_cv.webp",
      imageAlt: "Tạo CV chuẩn ATS và ứng tuyển thành công",
      imageTag: isVi ? "Tối ưu hóa điểm ATS" : "ATS Score Optimized",
      themeGradient: "from-white to-zinc-50/50",
      accentBorder: "border-zinc-200",
      tagIcon: "",
    },
    {
      id: 3,
      badge: isVi ? "PHỎNG VẤN THÍCH ỨNG • CHUẨN STAR" : "ADAPTIVE INTERVIEW • STAR METHOD",
      badgeColor: "bg-zinc-100 text-zinc-900 border-zinc-200",
      dotColor: "bg-zinc-950",
      title: isVi
        ? "Luyện Phỏng Vấn Giả Lập 1-1 Cùng Trợ Lý AI Thích Ứng"
        : "Practice 1-on-1 Adaptive AI Mock Interview",
      desc: isVi
        ? "Tự tin bước vào phỏng vấn thật với các câu hỏi tương tác thích ứng theo thời gian thực, chấm điểm chuẩn STAR và nhận gợi ý câu trả lời hoàn hảo."
        : "Ace real-world interviews with adaptive interactive questions, multidimensional STAR scoring, and sample answers.",
      btnText: isVi ? "Luyện phỏng vấn ngay" : "Start Mock Interview",
      btnLink: "/interview",
      btnColor: "bg-zinc-950 hover:bg-zinc-800 text-white",
      image: "/images/banners/banner_ai_interview.webp",
      imageAlt: "Luyện phỏng vấn thích ứng cùng AI",
      imageTag: isVi ? "Chấm điểm chuẩn STAR 1-1" : "STAR Method 1-on-1",
      themeGradient: "from-white to-zinc-50/50",
      accentBorder: "border-zinc-200",
      tagIcon: "",
    },
  ], [isVi]);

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
          { id: "all", label: isVi ? "Ngẫu Nhiên" : "Random / All" },
          { id: "hanoi", label: "Hà Nội" },
          { id: "hcm", label: isVi ? "Thành phố Hồ Chí Minh (mới)" : "Ho Chi Minh City" },
          { id: "danang", label: isVi ? "Đà Nẵng (mới)" : "Da Nang" },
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

  // Filter jobs by Tab and active filter chip (Live PostgreSQL Jobs)
  const filteredJobs = useMemo(() => {
    return liveJobs.filter((job) => {
      // 1. Office vs General Tab
      if (job.type !== officeTab) return false;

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
  }, [officeTab, filterCriterion, activeChip]);

  // Pagination (9 cards per page)
  const pageSize = 9;
  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / pageSize));

  // Reset page when filter changes
  const handleTabChange = (type: "office" | "general") => {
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
        behavior: "smooth"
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
    category: isVi ? "Ngành nghề" : "Category"
  };

  return (
    <section className="pt-6 pb-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">
      {/* 1. ROTATING FEATURE BANNER WITH REAL PROFESSIONAL PHOTOS */}
      <div className="relative mb-8 overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-xl hover:shadow-2xl transition-all duration-300">
        {/* Active Slide Content */}
        {safetySlides.map((slide, idx) => {
          if (idx !== activeSlide) return null;
          return (
            <div
              key={slide.id}
              className="relative overflow-hidden bg-white p-6 sm:p-8 animate-in fade-in duration-300"
            >
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center relative z-10">
                {/* Left Column: Text Info, Badges & CTA */}
                <div className="md:col-span-7 flex flex-col justify-between space-y-3.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-mono font-medium border border-zinc-200 bg-zinc-100 text-zinc-900">
                      {slide.badge}
                    </span>
                    <span className="text-[11px] font-medium text-zinc-500 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-zinc-700" />
                      JobMatch Verified
                    </span>
                  </div>

                  <h3 className="text-xl sm:text-2xl font-bold text-zinc-950 tracking-tight leading-snug">
                    {slide.title}
                  </h3>

                  <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed font-normal max-w-xl">
                    {slide.desc}
                  </p>

                  {/* CTA and Slide Controls Row */}
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
                    <Link
                      href={slide.btnLink}
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-zinc-950 hover:bg-zinc-800 text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer group"
                    >
                      <span>{slide.btnText}</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                    </Link>

                    {/* Integrated Slide Navigation */}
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
                              dIdx === activeSlide ? "w-6 bg-zinc-950" : "w-2 bg-zinc-300 hover:bg-zinc-400"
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

                {/* Right Column: Real Professional Photograph */}
                <div className="md:col-span-5 relative flex items-center justify-center">
                  <div className="w-full h-48 sm:h-60 rounded-xl overflow-hidden border border-zinc-200 relative group bg-zinc-100">
                    <img
                      src={slide.image}
                      alt={slide.imageAlt}
                      className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                    />
                    
                    {/* Floating verified watermark pill */}
                    <div className="absolute bottom-3 right-3 px-3 py-1 rounded-lg bg-white/95 backdrop-blur-xs border border-zinc-200 text-[11px] font-medium text-zinc-900 flex items-center gap-1.5 shadow-xs">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{slide.imageTag || (isVi ? "Doanh nghiệp xác thực" : "Verified")}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ============================================================ */}
      {/* 2. SECTION TITLE & TABS (Việc văn phòng / Việc phổ thông)    */}
      {/* ============================================================ */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-200">
        <div className="flex items-center gap-3 sm:gap-4 flex-wrap">
          <h2 className="text-xl sm:text-2xl font-bold text-zinc-950 tracking-tight">
            {isVi ? "Việc làm nổi bật" : "Featured Jobs"}
          </h2>

          {/* Office vs General Toggle Pills */}
          <div className="inline-flex p-1 rounded-xl bg-zinc-100 border border-zinc-200/90">
            <button
              type="button"
              onClick={() => handleTabChange("office")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 active:scale-98 ${
                officeTab === "office"
                  ? "bg-zinc-900 text-white shadow-xs"
                  : "text-zinc-600 hover:text-zinc-950 hover:bg-white/60"
              }`}
            >
              <span>{isVi ? "Việc văn phòng" : "Office Jobs"}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                  officeTab === "office" ? "bg-white/20 text-white" : "bg-zinc-200 text-zinc-700"
                }`}
              >
                18+
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange("general")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 active:scale-98 ${
                officeTab === "general"
                  ? "bg-zinc-900 text-white shadow-xs"
                  : "text-zinc-600 hover:text-zinc-950 hover:bg-white/60"
              }`}
            >
              <span>{isVi ? "Việc phổ thông" : "General Jobs"}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                  officeTab === "general" ? "bg-white/20 text-white" : "bg-zinc-200 text-zinc-700"
                }`}
              >
                9+
              </span>
            </button>
          </div>
        </div>

        {/* Right side: View All link & Pagination Arrows */}
        <div className="flex items-center gap-3">
          <Link
            href="/jobs"
            className="text-xs font-semibold text-zinc-600 hover:text-zinc-950 transition flex items-center gap-1"
          >
            <span>{isVi ? "Xem tất cả" : "View All"}</span>
            <span className="text-zinc-400 font-mono">({filteredJobs.length})</span>
          </Link>

          {/* Page Indicator */}
          <span className="text-xs font-mono text-zinc-400 select-none">
            {currentPage + 1}/{totalPages}
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrevPage}
              className="w-7 h-7 rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:text-zinc-950 hover:border-zinc-400 hover:bg-zinc-50 flex items-center justify-center text-xs transition-all active:scale-95 cursor-pointer shadow-2xs"
              title={isVi ? "Trang trước" : "Previous"}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleNextPage}
              className="w-7 h-7 rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:text-zinc-950 hover:border-zinc-400 hover:bg-zinc-50 flex items-center justify-center text-xs transition-all active:scale-95 cursor-pointer shadow-2xs"
              title={isVi ? "Trang tiếp" : "Next"}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* 3. FILTER TOOLBAR: DROPDOWN & REGION / TOPIC CHIPS           */}
      {/* ============================================================ */}
      <div className="flex items-center gap-2 pt-3 pb-3 relative">
        {/* Filter Criterion Dropdown ("Lọc theo:") */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setIsCriterionDropdownOpen(!isCriterionDropdownOpen)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700 hover:border-zinc-400 hover:bg-zinc-50 hover:text-zinc-950 transition cursor-pointer shadow-2xs hover:shadow-xs active:scale-98"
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

        {/* Scroll Left Button */}
        <button
          type="button"
          onClick={() => scrollChips("left")}
          className="w-6 h-6 rounded-lg border border-zinc-200 bg-white flex items-center justify-center text-zinc-500 hover:text-zinc-950 hover:border-zinc-400 hover:bg-zinc-50 transition shrink-0 cursor-pointer shadow-2xs active:scale-95"
          title={isVi ? "Cuộn sang trái" : "Scroll left"}
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        {/* Scrollable Filter Chips */}
        <div
          ref={chipsScrollRef}
          className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth py-1"
        >
          {filterChips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => handleChipChange(chip.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all shrink-0 cursor-pointer flex items-center gap-1 active:scale-98 ${
                activeChip === chip.id
                  ? "bg-zinc-900 text-white font-semibold shadow-xs ring-1 ring-zinc-800"
                  : "bg-white border border-zinc-200 text-zinc-600 hover:text-zinc-950 hover:border-zinc-300 hover:bg-zinc-50 shadow-2xs"
              }`}
            >
              <span>{chip.label}</span>
            </button>
          ))}
        </div>

        {/* Scroll Right Button */}
        <button
          type="button"
          onClick={() => scrollChips("right")}
          className="w-6 h-6 rounded-lg border border-zinc-200 bg-white flex items-center justify-center text-zinc-500 hover:text-zinc-950 hover:border-zinc-400 hover:bg-zinc-50 transition shrink-0 cursor-pointer shadow-2xs active:scale-95"
          title={isVi ? "Cuộn sang phải" : "Scroll right"}
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* ============================================================ */}
      {/* 4. MINIMAL MONOCHROME HINT ALERT BANNER                      */}
      {/* ============================================================ */}
      {showHint && (
        <div className="my-2 p-2.5 px-4 rounded-xl bg-zinc-50 border border-zinc-200 flex items-center justify-between text-xs text-zinc-700 shadow-2xs">
          <div className="flex items-center gap-2">
            <Lightbulb className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
            <span>
              {isVi ? (
                <>
                  <span className="font-semibold text-zinc-950">Gợi ý:</span> Di chuột vào tiêu đề việc làm để xem chi tiết yêu cầu, phúc lợi và độ tương thích AI.
                </>
              ) : (
                <>
                  <span className="font-semibold text-zinc-950">Tip:</span> Hover over any job card or title to inspect key requirements and AI match insights.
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

      {/* ============================================================ */}
      {/* 5. 9 JOB CARDS GRID (With Colorful HOT/PRO/AI Badges)        */}
      {/* ============================================================ */}
      {displayedJobs.length === 0 ? (
        <div className="py-16 text-center bg-zinc-50 rounded-2xl border border-dashed border-zinc-300 my-4">
          <Building2 className="w-10 h-10 text-zinc-400 mx-auto mb-2" />
          <h4 className="text-sm font-semibold text-zinc-900">
            {isVi ? "Không tìm thấy việc làm phù hợp với bộ lọc" : "No jobs matching your filter"}
          </h4>
          <p className="text-xs text-zinc-500 mt-1">
            {isVi ? "Vui lòng chọn bộ lọc khác hoặc nhấn 'Ngẫu Nhiên' để xem việc làm" : "Try selecting another filter or choose 'All'"}
          </p>
          <button
            type="button"
            onClick={() => setActiveChip("all")}
            className="mt-3 px-4 py-1.5 bg-zinc-900 text-white text-xs font-medium rounded-lg hover:bg-black transition cursor-pointer shadow-xs"
          >
            {isVi ? "Xem tất cả việc làm" : "Reset Filters"}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-3">
          {displayedJobs.map((job) => {
            const isSaved = savedJobIds.includes(job.id);

            return (
              <div
                key={job.id}
                onClick={() => router.push(`/jobs?jobId=${job.id}`)}
                className="group relative bg-white rounded-2xl p-4 border border-zinc-200/90 hover:border-zinc-400 hover:shadow-xl hover:-translate-y-1 transition-all duration-200 flex flex-col justify-between cursor-pointer"
              >
                {/* Top Section: Brand Logo + Title + Badges + Company */}
                <div>
                  <div className="flex items-start gap-3">
                    {/* Official Real Brand Logo */}
                    <CompanyBrandLogo
                      brand={job.brand}
                      companyName={job.company}
                      className="group-hover:scale-105 transition-transform duration-200 shrink-0 shadow-2xs"
                    />

                    {/* Title & Badges & Company */}
                    <div className="flex-1 min-w-0">
                      {/* Badges Row (Colorful HOT, PRO, AI Match Badges) */}
                      {job.badges && job.badges.length > 0 && (
                        <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
                          {job.badges.includes("HOT") && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-50 text-rose-700 border border-rose-200/90 shadow-2xs leading-none">
                              <Flame className="w-3 h-3 text-rose-600 fill-rose-500" />
                              HOT
                            </span>
                          )}
                          {job.badges.includes("PRO") && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-50 text-amber-800 border border-amber-200/90 shadow-2xs leading-none">
                              <ShieldCheck className="w-3 h-3 text-amber-600" />
                              PRO
                            </span>
                          )}
                          {job.badges.includes("AI Match") && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/90 shadow-2xs leading-none">
                              <Sparkles className="w-3 h-3 text-emerald-600" />
                              {job.aiScore}% Match
                            </span>
                          )}
                        </div>
                      )}

                      {/* Job Title with floating detail tooltip on hover */}
                      <div className="relative group/title">
                        <Link
                          href={`/jobs?jobId=${job.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="block font-bold text-zinc-950 text-xs sm:text-[13px] leading-snug hover:text-zinc-600 transition-colors line-clamp-2 min-h-[2.2rem]"
                          title={job.title}
                        >
                          {job.title}
                        </Link>

                        {/* Floating Tooltip Card */}
                        <div className="absolute left-0 bottom-full mb-2 w-72 sm:w-80 bg-white/98 rounded-xl p-3.5 shadow-xl border border-zinc-300 ring-1 ring-zinc-900/5 z-50 pointer-events-none opacity-0 translate-y-1 group-hover/title:opacity-100 group-hover/title:translate-y-0 transition-all duration-150 hidden sm:block">
                          <div className="flex items-center justify-between pb-2 mb-2 border-b border-zinc-100">
                            <span className="text-[11px] font-semibold text-zinc-950 truncate pr-2">{job.company}</span>
                            <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded font-bold">
                              {job.aiScore ? `${job.aiScore}% Match` : "Featured"}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-zinc-900 line-clamp-2 leading-tight mb-2">
                            {job.title}
                          </p>
                          <div className="space-y-1 text-[11px] text-zinc-600">
                            {job.benefits.slice(0, 2).map((benefit, bIdx) => (
                              <div key={bIdx} className="flex items-center gap-1.5">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                                <span className="truncate">{benefit}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Company Name */}
                      <p className="text-[11px] text-zinc-500 font-medium truncate mt-1 flex items-center gap-1">
                        <span className="truncate">{job.company}</span>
                        <CheckCircle2 className="w-3 h-3 text-zinc-400 shrink-0" />
                      </p>
                    </div>
                  </div>

                  {/* Middle Section: Experience & Tags */}
                  <div className="mt-3 pt-2.5 border-t border-zinc-100 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-[11px] text-zinc-500">
                      <span className="font-medium text-zinc-600 flex items-center gap-1">
                        <Briefcase className="w-3 h-3 text-zinc-400" />
                        {job.experience === "none"
                          ? isVi ? "Không yêu cầu KN" : "No exp required"
                          : `${job.experience === "1to2" ? "1-2 năm" : "3-5 năm"} kinh nghiệm`}
                      </span>
                      <span className="text-[10px] font-mono text-zinc-400">{job.postedTime}</span>
                    </div>

                    {/* Skills Tags */}
                    <div className="flex items-center gap-1.5 flex-nowrap overflow-hidden h-[24px]">
                      {job.skills.slice(0, 3).map((skill, sIdx) => (
                        <span
                          key={sIdx}
                          className="px-2 py-0.5 rounded bg-zinc-100 text-zinc-600 text-[10px] font-medium group-hover:bg-zinc-200 group-hover:text-zinc-900 transition-colors shrink-0 truncate max-w-[130px]"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Bottom Section: Salary Badge + Location Tag + Heart Save Button */}
                <div className="flex items-center justify-between gap-2 pt-3 mt-3 border-t border-zinc-100">
                  <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                    {/* Salary Badge */}
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-zinc-100 text-zinc-950 border border-zinc-200 shrink-0">
                      {job.salary}
                    </span>

                    {/* Location Badge */}
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded text-[11px] font-medium bg-zinc-50 text-zinc-600 border border-zinc-200 max-w-[130px] truncate">
                      <MapPin className="w-2.5 h-2.5 text-zinc-400 shrink-0" />
                      <span className="truncate">{job.location}</span>
                    </span>
                  </div>

                  {/* Save Bookmark Heart Button */}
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

      {/* ============================================================ */}
      {/* BOTTOM PAGINATION DOTS / BAR                                 */}
      {/* ============================================================ */}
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
                  pIdx === currentPage ? "w-6 bg-zinc-950" : "w-1.5 bg-zinc-300 hover:bg-zinc-500"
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
