"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { CompanyMarquee } from "@/components/shared/CompanyMarquee";
import { FeaturedJobsSection } from "@/components/home/FeaturedJobsSection";
import { RealtimeSearchDropdownContent } from "@/components/shared/RealtimeSearch";
import CategoryDetailPanel from "@/components/home/CategoryDetailPanel";
import {
  Search,
  MapPin,
  ArrowRight,
  UploadCloud,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Mic,
  FileText,
  X,
  Bot,
  RotateCcw,
  Copy,
  Check,
  Sparkles
} from "lucide-react";

export default function HomePage() {
  const router = useRouter();
  const { language } = useAppStore();
  const isVi = language === "vi";

  const [searchTitle, setSearchTitle] = useState("");
  const [searchLocation, setSearchLocation] = useState("TP. Hồ Chí Minh");
  const [selectedFilter, setSelectedFilter] = useState("all");
  const [isMascotOpen, setIsMascotOpen] = useState(false);
  const [isHeroSearchOpen, setIsHeroSearchOpen] = useState(false);
  const heroSearchContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (heroSearchContainerRef.current && !heroSearchContainerRef.current.contains(e.target as Node)) {
        setIsHeroSearchOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsHeroSearchOpen(false);
      }
    };
    const handleScroll = () => {
      setIsHeroSearchOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  // AI Chat Assistant State (Minimalist Monochrome)
  interface ChatMessage {
    id: string;
    sender: "ai" | "user";
    text: string;
    link?: string;
    linkText?: string;
    timestamp: string;
  }

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      id: "msg-1",
      sender: "ai",
      text: isVi
        ? `Xin chào bạn. Tôi là Trợ lý AI của JobMatch. Bạn đang tìm việc làm ngành nào, hay cần tôi phân tích CV và hỗ trợ luyện phỏng vấn?`
        : `Hello. I am JobMatch AI Assistant. Are you searching for a specific role, or do you need CV analysis and interview prep?`,
      timestamp: "Vừa xong",
    },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [isAiTyping, setIsAiTyping] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isMascotOpen) {
      setTimeout(() => {
        chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    }
  }, [chatMessages, isMascotOpen]);

  const handleSendChatMessage = (textToSend?: string) => {
    const text = textToSend || chatInput;
    if (!text.trim() || isAiTyping) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: "user",
      text: text.trim(),
      timestamp: "Vừa xong",
    };
    setChatMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setChatInput("");
    setIsAiTyping(true);

    setTimeout(() => {
      let reply = "";
      let link: string | undefined = undefined;
      let linkText: string | undefined = undefined;

      const lower = text.toLowerCase();
      if (lower.includes("cv") || lower.includes("hồ sơ")) {
        reply = isVi
          ? "Bạn có thể tải CV lên hoặc tạo CV trực tuyến chuẩn ATS tại Studio. Hệ thống sẽ bóc tách kinh nghiệm và chấm điểm kỹ năng tương thích."
          : "You can upload or build ATS-standard CVs in our Studio. AI will parse your skills and benchmark them.";
        link = "/cv";
        linkText = isVi ? "Quản lý & Tạo CV ngay" : "Manage CVs";
      } else if (lower.includes("phỏng vấn") || lower.includes("interview")) {
        reply = isVi
          ? "Tính năng Giả lập Phỏng vấn AI giúp bạn luyện tập đối thoại trực tiếp theo mô hình STAR, có chấm điểm và đề xuất cải thiện tức thì."
          : "AI Mock Interview provides real-time STAR dialogue simulation with instant feedback.";
        link = "/interview";
        linkText = isVi ? "Luyện phỏng vấn AI" : "Practice Interview";
      } else {
        reply = isVi
          ? `Tôi đã ghi nhận yêu cầu: "${text}". Hãy nhập chức danh công việc trên thanh tìm kiếm để tra cứu vị trí phù hợp nhất.`
          : `Noted your query: "${text}". Please use the search bar above to explore matching positions.`;
        link = "/jobs";
        linkText = isVi ? "Xem danh sách việc làm" : "Browse Jobs";
      }

      setChatMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          sender: "ai",
          text: reply,
          link,
          linkText,
          timestamp: "Vừa xong",
        },
      ]);
      setIsAiTyping(false);
    }, 700);
  };

  const [categoryPage, setCategoryPage] = useState(0);
  const [bannerSlide, setBannerSlide] = useState(0);
  const [hoveredCategory, setHoveredCategory] = useState<{ query: string; name: string } | null>(null);

  useEffect(() => {
    if (hoveredCategory) return;
    const timer = setInterval(() => {
      setBannerSlide((prev) => (prev + 1) % 3);
    }, 6000);
    return () => clearInterval(timer);
  }, [hoveredCategory]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(
      `/jobs?query=${encodeURIComponent(searchTitle)}&location=${encodeURIComponent(
        searchLocation === "Địa điểm" || searchLocation === "Tất cả" ? "" : searchLocation
      )}`
    );
  };

  const categoryPages = [
    [
      { name: isVi ? "Kinh doanh / Bán hàng" : "Sales / Business Development", query: "Kinh doanh" },
      { name: isVi ? "Marketing / PR / Quảng cáo" : "Marketing / PR / Advertising", query: "Marketing" },
      { name: isVi ? "Chăm sóc khách hàng (Customer Service)" : "Customer Service / Support", query: "Chăm sóc khách hàng" },
      { name: isVi ? "Nhân sự / Hành chính / Pháp chế" : "HR / Administration / Legal", query: "Nhân sự" },
      { name: isVi ? "Công nghệ Thông tin" : "Information Technology / Software", query: "Công nghệ thông tin" },
      { name: isVi ? "Lao động phổ thông" : "General Labor / Operational", query: "Lao động phổ thông" },
    ],
    [
      { name: isVi ? "Kế toán / Kiểm toán" : "Accounting / Auditing", query: "Kế toán" },
      { name: isVi ? "Tài chính / Ngân hàng / Fintech" : "Finance / Banking / Fintech", query: "Tài chính" },
      { name: isVi ? "Thiết kế / Sáng tạo nghệ thuật" : "UI/UX / Graphic Design / Arts", query: "Thiết kế" },
      { name: isVi ? "Giáo dục / Đào tạo / Giảng dạy" : "Education / Training / Teaching", query: "Giáo dục" },
      { name: isVi ? "Y tế / Dược phẩm / Y khoa" : "Healthcare / Pharmacy / Medical", query: "Y tế" },
      { name: isVi ? "Xây dựng / Kiến trúc" : "Construction / Architecture", query: "Xây dựng" },
    ],
    [
      { name: isVi ? "Xuất nhập khẩu / Logistics" : "Import & Export / Logistics", query: "Logistics" },
      { name: isVi ? "Sản xuất / Vận hành chuỗi" : "Manufacturing / Operations", query: "Sản xuất" },
      { name: isVi ? "Khách sạn / Nhà hàng / Du lịch" : "Hospitality / Tourism / F&B", query: "Khách sạn" },
      { name: isVi ? "Bất động sản / Nhà đất" : "Real Estate / Property", query: "Bất động sản" },
      { name: isVi ? "Bán lẻ / FMCG" : "Retail / FMCG Products", query: "Bán lẻ" },
      { name: isVi ? "Pháp chế / Luật doanh nghiệp" : "Corporate Legal / Compliance", query: "Pháp chế" },
    ],
    [
      { name: isVi ? "Quản lý / Điều hành cấp cao" : "Executive / General Management", query: "Quản lý" },
      { name: isVi ? "Kho bãi / Chuỗi cung ứng" : "Warehousing / Supply Chain", query: "Chuỗi cung ứng" },
      { name: isVi ? "Nông nghiệp / Công nghệ sinh học" : "Agriculture / Biotech", query: "Nông nghiệp" },
      { name: isVi ? "Báo chí / Truyền thông" : "Journalism / Media & Broadcast", query: "Truyền thông" },
      { name: isVi ? "Viễn thông / Phần cứng" : "Telecom / Hardware Engineering", query: "Viễn thông" },
      { name: isVi ? "Khác / Đa ngành" : "Other Professional Fields", query: "Khác" },
    ],
    [
      { name: isVi ? "Việc làm Tiếng Nhật (N1, N2, N3)" : "Japanese Language Jobs (N1-N3)", query: "Tiếng Nhật" },
      { name: isVi ? "Việc làm Tiếng Hàn (Topik)" : "Korean Language Jobs (Topik)", query: "Tiếng Hàn" },
      { name: isVi ? "Việc làm Tiếng Trung (HSK)" : "Chinese Language Jobs (HSK)", query: "Tiếng Trung" },
      { name: isVi ? "Việc làm Tiếng Anh (IELTS, TOEIC)" : "English Language Jobs", query: "Tiếng Anh" },
      { name: isVi ? "Việc làm Remote / Làm từ xa" : "Remote & Flexible Jobs", query: "Remote" },
      { name: isVi ? "Thực tập sinh / Mới tốt nghiệp" : "Internship / Fresh Graduates", query: "Thực tập sinh" },
    ],
  ];

  const bannerSlides = [
    {
      id: 0,
      companyName: "MBBank",
      brandShort: "MB",
      brandSub: "VÌ BẠN...",
      logo: "/images/companies/mbbank.png",
      tag: isVi ? "ĐÚNG NGƯỜI ĐÚNG NGHỀ" : "RIGHT TALENT RIGHT ROLE",
      tagStyle: "bg-blue-50 text-blue-700 border-blue-200/90",
      headline: isVi ? "Khu vực Hà Nội & TP. HCM" : "Hanoi & HCMC Region",
      sub1: isVi ? "Sẵn sàng bứt phá cùng Thế hệ trẻ Tiên phong" : "Breakthrough with the Pioneering Generation",
      sub2: isVi ? "Có 1-3 năm Kinh nghiệm. Thu nhập cạnh tranh dẫn đầu." : "1-3 Years Experience. Top Tier Compensation.",
      positionsTitle: isVi ? "CÁC VỊ TRÍ TUYỂN DỤNG:" : "OPEN POSITIONS:",
      positions: [
        isVi ? "Chuyên viên Khách hàng Cá nhân" : "Personal Banking Officer",
        isVi ? "Chuyên viên Khách hàng Doanh nghiệp" : "Corporate Banking Relationship Manager",
        isVi ? "Chuyên viên Tư vấn Khách hàng Cá nhân (UB)" : "Universal Banker & Wealth Advisor",
      ],
      footerNote: "careers.mbbank.com.vn • Hotline Tuyển dụng MB",
      ctaText: isVi ? "Ứng tuyển ngay" : "Apply Now",
      ctaLink: "/jobs?query=MBBank",
      image: "/images/banners/mbbank_hero.webp",
    },
    {
      id: 1,
      companyName: "FPT Software",
      brandShort: "FPT",
      brandSub: "GLOBAL TALENT",
      logo: "/images/companies/fpt.svg",
      tag: isVi ? "GLOBAL IT CAREER 2026" : "GLOBAL IT CAREER 2026",
      tagStyle: "bg-orange-50 text-orange-700 border-orange-200/90",
      headline: isVi ? "Tuyển 500+ Kỹ Sư AI & Software" : "Hiring 500+ AI & Software Engineers",
      sub1: isVi ? "Chinh phục dự án toàn cầu tại Nhật Bản, Mỹ, Đức & VN" : "Global Projects in Japan, US, Germany & Vietnam",
      sub2: isVi ? "Đãi ngộ đến $3,000/tháng • Cơ hội bảo lãnh Onsite dài hạn" : "Up to $3,000/month • Global Onsite Relocation",
      positionsTitle: isVi ? "VỊ TRÍ CÔNG NGHỆ TRỌNG ĐIỂM:" : "KEY TECH ROLES:",
      positions: [
        isVi ? "Kỹ sư Trí tuệ nhân tạo (AI / LLM / GenAI)" : "AI / LLM / GenAI Engineer",
        isVi ? "Kiến trúc sư Cloud & DevOps (AWS / Azure)" : "Cloud & DevOps Architect (AWS/Azure)",
        isVi ? "Kỹ sư Fullstack Cấp cao (Java, React, Go)" : "Senior Fullstack Engineer (Java/React/Go)",
      ],
      footerNote: "career.fpt-software.com • FPT Software Academy",
      ctaText: isVi ? "Nộp hồ sơ FPT" : "Apply to FPT",
      ctaLink: "/jobs?query=FPT",
      image: "/images/banners/fpt_hero.webp",
    },
    {
      id: 2,
      companyName: "Tập Đoàn Viettel",
      brandShort: "Viettel",
      brandSub: "TIÊN PHONG SỐ",
      logo: "/images/companies/viettel.svg",
      tag: isVi ? "VIETTEL DIGITAL 2026" : "VIETTEL DIGITAL 2026",
      tagStyle: "bg-red-50 text-red-700 border-red-200/90",
      headline: isVi ? "Tuyển Dụng Nhân Tài Công Nghệ & Viễn Thông" : "Recruiting Tech & Telecom Talents",
      sub1: isVi ? "Môi trường làm việc số 1 Việt Nam • Kiến tạo giải pháp toàn cầu" : "Top 1 Workplace in Vietnam • Building Global Digital Solutions",
      sub2: isVi ? "Đãi ngộ đến 50M+ • Thưởng dự án đột phá & Bảo hiểm quốc tế" : "Compensation up to 50M+ • Project Bonuses & Global Health Care",
      positionsTitle: isVi ? "VỊ TRÍ CÔNG NGHỆ TRỌNG ĐIỂM:" : "KEY STRATEGIC ROLES:",
      positions: [
        isVi ? "Chuyên viên Giải pháp Cloud & An ninh mạng SOC L2" : "Cloud Solutions & SOC L2 Specialist",
        isVi ? "Kỹ sư Trí tuệ Nhân tạo & Xử lý Dữ liệu lớn (Big Data / AI)" : "AI & Big Data Platform Engineer",
        isVi ? "Chuyên viên Phát triển Sản phẩm Số (Digital Product Owner)" : "Digital Product Development Specialist",
      ],
      footerNote: "tuyendung.viettel.vn • Hotline Tuyển dụng Viettel",
      ctaText: isVi ? "Gia nhập Viettel" : "Apply to Viettel",
      ctaLink: "/jobs?query=Viettel",
      image: "/images/banners/viettel_hero.webp",
    },
  ];

  const categories = [
    {
      name: isVi ? "Kỹ sư CNTT & Lập trình" : "IT & Software Engineering",
      count: isVi ? "140+ Việc làm" : "140+ Jobs",
      image: "/images/categories/cat_it.webp",
      query: "Engineer",
      tag: isVi ? "Công nghệ cao" : "Tech",
    },
    {
      name: isVi ? "Quản lý & Điều hành" : "Management & Executive",
      count: isVi ? "65+ Việc làm" : "65+ Jobs",
      image: "/images/categories/cat_management.webp",
      query: "Manager",
      tag: isVi ? "Lãnh đạo" : "Leadership",
    },
    {
      name: isVi ? "Sáng tạo & Thiết kế số" : "Digital & UI/UX Creative",
      count: isVi ? "80+ Việc làm" : "80+ Jobs",
      image: "/images/categories/cat_creative.webp",
      query: "Creative",
      tag: isVi ? "Thiết kế số" : "UI/UX",
    },
    {
      name: isVi ? "Kế toán & Kiểm toán" : "Accounting & Financial Audit",
      count: isVi ? "45+ Việc làm" : "45+ Jobs",
      image: "/images/categories/cat_accounting.webp",
      query: "Accounting",
      tag: isVi ? "Tài chính" : "Audit",
    },
    {
      name: isVi ? "Kinh doanh & Tiếp thị" : "Sales & Growth Marketing",
      count: isVi ? "75+ Việc làm" : "75+ Jobs",
      image: "/images/categories/cat_sales.webp",
      query: "Marketing",
      tag: isVi ? "Tăng trưởng" : "Growth",
    },
    {
      name: isVi ? "Pháp chế & Luật Doanh nghiệp" : "Corporate Legal & Law",
      count: isVi ? "25+ Việc làm" : "25+ Jobs",
      image: "/images/categories/cat_legal.webp",
      query: "Legal",
      tag: isVi ? "Pháp chế" : "Legal",
    },
    {
      name: isVi ? "Tài chính & Fintech số" : "Fintech & Digital Banking",
      count: isVi ? "90+ Việc làm" : "90+ Jobs",
      image: "/images/categories/cat_fintech.webp",
      query: "Fintech",
      tag: isVi ? "Fintech" : "Fintech",
    },
    {
      name: isVi ? "Thiết kế & Nghệ thuật Thị giác" : "Visual Arts & Brand Design",
      count: isVi ? "60+ Việc làm" : "60+ Jobs",
      image: "/images/categories/cat_art.webp",
      query: "Design",
      tag: isVi ? "Nghệ thuật" : "Art",
    },
  ];

  const popularJobs = [
    {
      id: "pj-1",
      title: "Senior AI Software Engineer",
      company: "FPT Software & AI Hub",
      companyLogo: "/images/companies/fpt.svg",
      location: "TP. Hồ Chí Minh",
      salary: "35 - 55 triệu VND",
      type: "Full Time",
      matchScore: 94,
    },
    {
      id: "pj-2",
      title: "Fullstack Web Developer (React/Node)",
      company: "Viettel Solutions",
      companyLogo: "/images/companies/viettel.svg",
      location: "Hà Nội",
      salary: "25 - 40 triệu VND",
      type: "Full Time",
      matchScore: 91,
    },
    {
      id: "pj-3",
      title: "Product UI/UX Designer",
      company: "MoMo Financial Services",
      companyLogo: "/images/companies/momo.svg",
      location: "TP. Hồ Chí Minh",
      salary: "22 - 38 triệu VND",
      type: "Remote",
      matchScore: 89,
    },
    {
      id: "pj-4",
      title: "Backend Engineer (Go, Microservices)",
      company: "VNG Corporation",
      companyLogo: "/images/companies/vng.svg",
      location: "TP. Hồ Chí Minh",
      salary: "30 - 48 triệu VND",
      type: "Full Time",
      matchScore: 88,
    },
    {
      id: "pj-5",
      title: "Cloud DevOps Specialist",
      company: "MBBank Digital",
      companyLogo: "/images/companies/mbbank.png",
      location: "Hà Nội",
      salary: "28 - 45 triệu VND",
      type: "Full Time",
      matchScore: 86,
    },
    {
      id: "pj-6",
      title: "Mobile Engineer (React Native / Flutter)",
      company: "Shopee Vietnam",
      companyLogo: "/images/companies/shopee.svg",
      location: "TP. Hồ Chí Minh",
      salary: "26 - 42 triệu VND",
      type: "Remote",
      matchScore: 85,
    },
    {
      id: "pj-7",
      title: "Data Analyst & Business Intelligence",
      company: "Grab Vietnam",
      companyLogo: "/images/companies/grab.svg",
      location: "TP. Hồ Chí Minh",
      salary: "20 - 32 triệu VND",
      type: "Full Time",
      matchScore: 83,
    },
    {
      id: "pj-8",
      title: "Technical Product Manager",
      company: "Samsung R&D Vietnam",
      companyLogo: "/images/companies/samsung.svg",
      location: "Hà Nội",
      salary: "40 - 65 triệu VND",
      type: "Full Time",
      matchScore: 92,
    },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-white text-zinc-900 selection:bg-zinc-900 selection:text-white">
      {/* 1. EXTENDED HERO & DOWNWARD FADING TRANSITION ZONE */}
      <div className="relative w-full overflow-hidden bg-white">
        {/* Background Canvas: Deep Obsidian + Chevron Wings + Gradual Dissolve Blend into Page Background */}
        <div className="absolute top-0 left-0 right-0 h-[890px] sm:h-[930px] lg:h-[900px] pointer-events-none overflow-hidden select-none">
          {/* Base Dark Gradient: Deep obsidian dark at top, transitioning down */}
          <div className="absolute inset-0 bg-gradient-to-b from-zinc-950 via-zinc-900 via-45% to-zinc-900" />

          {/* Left Flank: Layered Geometric Chevron Ribbons (Pointing Inward to Center >) */}
          <svg
            className="absolute left-0 top-0 h-[750px] w-[240px] sm:w-[320px] lg:w-[420px] opacity-90 pointer-events-none"
            viewBox="0 0 360 600"
            fill="none"
            preserveAspectRatio="none"
          >
            <polygon points="0,0 220,300 0,600" fill="url(#heroLeftGrad1)" opacity="0.95" />
            <polygon points="0,0 180,300 0,600" fill="url(#heroLeftGrad2)" opacity="0.9" />
            <polygon points="0,60 140,300 0,540" fill="url(#heroLeftGrad3)" opacity="0.85" />
            <polygon points="0,120 100,300 0,480" fill="url(#heroLeftGrad4)" opacity="0.8" />
            <polyline points="0,0 220,300 0,600" stroke="#71717a" strokeWidth="1.5" strokeOpacity="0.7" />
            <polyline points="0,0 180,300 0,600" stroke="#a1a1aa" strokeWidth="1.5" strokeOpacity="0.6" />
            <polyline points="0,60 140,300 0,540" stroke="#e4e4e7" strokeWidth="1.2" strokeOpacity="0.5" strokeDasharray="6 4" />
            <polyline points="0,120 100,300 0,480" stroke="#52525b" strokeWidth="1" strokeOpacity="0.6" />

            <defs>
              <linearGradient id="heroLeftGrad1" x1="0" y1="0" x2="220" y2="300" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#18181b" />
                <stop offset="50%" stopColor="#27272a" />
                <stop offset="100%" stopColor="#09090b" />
              </linearGradient>
              <linearGradient id="heroLeftGrad2" x1="0" y1="0" x2="180" y2="300" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#27272a" />
                <stop offset="50%" stopColor="#3f3f46" />
                <stop offset="100%" stopColor="#18181b" />
              </linearGradient>
              <linearGradient id="heroLeftGrad3" x1="0" y1="60" x2="140" y2="300" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#3f3f46" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#27272a" stopOpacity="0.95" />
              </linearGradient>
              <linearGradient id="heroLeftGrad4" x1="0" y1="120" x2="100" y2="300" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#52525b" stopOpacity="0.7" />
                <stop offset="100%" stopColor="#27272a" stopOpacity="0.85" />
              </linearGradient>
            </defs>
          </svg>

          {/* Right Flank: Mirrored Layered Geometric Chevron Ribbons (Pointing Inward to Center <) */}
          <svg
            className="absolute right-0 top-0 h-[750px] w-[240px] sm:w-[320px] lg:w-[420px] opacity-90 pointer-events-none"
            viewBox="0 0 360 600"
            fill="none"
            preserveAspectRatio="none"
          >
            <polygon points="360,0 140,300 360,600" fill="url(#heroRightGrad1)" opacity="0.95" />
            <polygon points="360,0 180,300 360,600" fill="url(#heroRightGrad2)" opacity="0.9" />
            <polygon points="360,60 220,300 360,540" fill="url(#heroRightGrad3)" opacity="0.85" />
            <polygon points="360,120 260,300 360,480" fill="url(#heroRightGrad4)" opacity="0.8" />
            <polyline points="360,0 140,300 360,600" stroke="#71717a" strokeWidth="1.5" strokeOpacity="0.7" />
            <polyline points="360,0 180,300 360,600" stroke="#a1a1aa" strokeWidth="1.5" strokeOpacity="0.6" />
            <polyline points="360,60 220,300 360,540" stroke="#e4e4e7" strokeWidth="1.2" strokeOpacity="0.5" strokeDasharray="6 4" />
            <polyline points="360,120 260,300 360,480" stroke="#52525b" strokeWidth="1" strokeOpacity="0.6" />

            <defs>
              <linearGradient id="heroRightGrad1" x1="360" y1="0" x2="140" y2="300" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#18181b" />
                <stop offset="50%" stopColor="#27272a" />
                <stop offset="100%" stopColor="#09090b" />
              </linearGradient>
              <linearGradient id="heroRightGrad2" x1="360" y1="0" x2="180" y2="300" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#27272a" />
                <stop offset="50%" stopColor="#3f3f46" />
                <stop offset="100%" stopColor="#18181b" />
              </linearGradient>
              <linearGradient id="heroRightGrad3" x1="360" y1="60" x2="220" y2="300" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#3f3f46" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#27272a" stopOpacity="0.95" />
              </linearGradient>
              <linearGradient id="heroRightGrad4" x1="360" y1="120" x2="260" y2="300" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#52525b" stopOpacity="0.7" />
                <stop offset="100%" stopColor="#27272a" stopOpacity="0.85" />
              </linearGradient>
            </defs>
          </svg>

          {/* Ambient Center Glow */}
          <div className="absolute top-[200px] left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[320px] bg-white/[0.04] rounded-full blur-3xl pointer-events-none" />

          {/* Subtle Matrix Texture */}
          <div
            className="absolute inset-0 h-[650px] opacity-[0.06] pointer-events-none"
            style={{
              backgroundImage: "radial-gradient(#ffffff 1px, transparent 1px)",
              backgroundSize: "28px 28px",
            }}
          />

          {/* Smooth Downward Dissolve Gradient: Fades lighter gradually and merges 100% into normal white background */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "linear-gradient(to bottom, transparent 0%, transparent 45%, rgba(255, 255, 255, 0.12) 56%, rgba(255, 255, 255, 0.55) 72%, rgba(255, 255, 255, 0.92) 88%, #ffffff 98%, #ffffff 100%)",
            }}
          />
        </div>

        {/* Hero Content Section */}
        <section className="relative pt-10 pb-6 px-4 sm:px-8 lg:px-12 xl:px-14 z-10 select-none">
          <div className="w-full max-w-7xl mx-auto relative">
            {/* Main Hero Title in High-Contrast White */}
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white text-center tracking-tight mb-8 drop-shadow-xs">
              {isVi
                ? "JobMatch - Tạo CV, Tìm việc làm, Tuyển dụng hiệu quả"
                : "JobMatch - Build CV, Find Jobs, Recruit Effectively"}
            </h1>

          {/* Unified Minimalist Search Bar */}
          <div
            ref={heroSearchContainerRef}
            className={`relative max-w-4xl mx-auto mb-8 transition-all duration-200 ${
              isHeroSearchOpen ? "z-40" : "z-20"
            }`}
          >
            <form
              onSubmit={handleSearch}
              className="bg-white rounded-full p-1.5 sm:p-2 border border-zinc-300 shadow-sm hover:shadow-md focus-within:shadow-md focus-within:border-zinc-900 focus-within:ring-4 focus-within:ring-zinc-900/5 flex items-center transition-all"
            >
              {/* Field 1: Keyword Input */}
              <div className="flex-1 flex items-center min-w-0 pl-4 sm:pl-5">
                <input
                  type="text"
                  value={searchTitle}
                  onFocus={() => setIsHeroSearchOpen(true)}
                  onChange={(e) => {
                    setSearchTitle(e.target.value);
                    if (!isHeroSearchOpen) setIsHeroSearchOpen(true);
                  }}
                  placeholder={isVi ? "Vị trí tuyển dụng, tên công ty, kỹ năng..." : "Job title, company name, skills..."}
                  className="w-full text-xs sm:text-sm text-zinc-900 placeholder-zinc-400 bg-transparent outline-none font-medium truncate"
                />
                {searchTitle && (
                  <button
                    type="button"
                    onClick={() => setSearchTitle("")}
                    className="p-1 mr-1 text-zinc-400 hover:text-zinc-600 rounded-full hover:bg-zinc-100 transition cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Vertical Divider */}
              <div className="w-px h-6 bg-zinc-200 mx-2 shrink-0" />

              {/* Field 2: Location Select */}
              <div className="flex items-center gap-1.5 shrink-0 px-2 cursor-pointer">
                <MapPin className="w-4 h-4 text-zinc-400 shrink-0" />
                <select
                  value={searchLocation}
                  onChange={(e) => setSearchLocation(e.target.value)}
                  className="text-xs sm:text-sm text-zinc-700 bg-transparent outline-none cursor-pointer font-medium appearance-none pr-1"
                >
                  <option value="Địa điểm">{isVi ? "Địa điểm" : "All Locations"}</option>
                  <option value="TP. Hồ Chí Minh">TP. Hồ Chí Minh</option>
                  <option value="Hà Nội">Hà Nội</option>
                  <option value="Đà Nẵng">Đà Nẵng</option>
                  <option value="Remote">{isVi ? "Làm việc từ xa" : "Remote"}</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0 pointer-events-none" />
              </div>

              {/* Field 3: Submit Button (High-End Tactile Obsidian) */}
              <button
                type="submit"
                className="bg-zinc-900 hover:bg-black text-white font-semibold px-6 sm:px-8 py-2.5 sm:py-3 rounded-full text-xs sm:text-sm flex items-center gap-2 transition-all duration-150 active:scale-[0.98] cursor-pointer shrink-0 ml-1 shadow-sm hover:shadow-md ring-1 ring-white/10"
              >
                <Search className="w-4 h-4" />
                <span>{isVi ? "Tìm kiếm" : "Search"}</span>
              </button>
            </form>

            {/* Realtime Autocomplete Dropdown */}
            {isHeroSearchOpen && (
              <div className="absolute left-0 right-0 top-full mt-2.5 bg-white rounded-2xl shadow-2xl border border-zinc-200/90 py-1 z-50 overflow-hidden text-left max-h-[440px] flex flex-col">
                <RealtimeSearchDropdownContent
                  query={searchTitle}
                  onSelectJob={(jobId, title) => {
                    setIsHeroSearchOpen(false);
                    router.push(`/jobs?query=${encodeURIComponent(title)}&jobId=${jobId}`);
                  }}
                  onSelectKeyword={(kw) => {
                    setSearchTitle(kw);
                    setIsHeroSearchOpen(false);
                    router.push(`/jobs?query=${encodeURIComponent(kw)}&location=${encodeURIComponent(searchLocation)}`);
                  }}
                  onSelectCompany={(company) => {
                    setSearchTitle(company);
                    setIsHeroSearchOpen(false);
                    router.push(`/jobs?query=${encodeURIComponent(company)}`);
                  }}
                  onSelectCategory={(catQuery) => {
                    setSearchTitle(catQuery);
                    setIsHeroSearchOpen(false);
                    router.push(`/jobs?query=${encodeURIComponent(catQuery)}`);
                  }}
                  onViewAll={(term) => {
                    setIsHeroSearchOpen(false);
                    router.push(`/jobs?query=${encodeURIComponent(term)}&location=${encodeURIComponent(searchLocation)}`);
                  }}
                  isVi={isVi}
                />
              </div>
            )}
          </div>

          {/* 2-Card Row: Left Category Sidebar & Right Feature Carousel */}
          <div
            className="grid grid-cols-12 gap-5 items-stretch relative z-10"
            onMouseLeave={() => setHoveredCategory(null)}
          >
            {/* Left Card: Categories with Pagination */}
            <div className="col-span-12 lg:col-span-4 bg-white rounded-2xl p-4 border border-zinc-200/90 shadow-xl hover:shadow-2xl transition-shadow flex flex-col justify-between h-[350px]">
              <div className="space-y-1">
                {categoryPages[categoryPage].map((cat, idx) => {
                  const isHovered = hoveredCategory?.query === cat.query;
                  return (
                    <Link
                      key={idx}
                      href={`/jobs?query=${encodeURIComponent(cat.query)}`}
                      onMouseEnter={() => setHoveredCategory({ query: cat.query, name: cat.name })}
                      title={cat.name}
                      className={`group/cat flex items-center justify-between py-2 px-3 rounded-xl transition-all duration-150 cursor-pointer text-xs sm:text-[13px] ${
                        isHovered
                          ? "bg-zinc-900 text-white font-semibold shadow-xs pl-3.5"
                          : "hover:bg-zinc-100 hover:text-zinc-950 hover:pl-3.5 text-zinc-700 font-medium"
                      }`}
                    >
                      <span className="truncate pr-2">{cat.name}</span>
                      <ChevronRight
                        className={`w-3.5 h-3.5 transition-all shrink-0 ${
                          isHovered ? "text-white translate-x-1" : "text-zinc-400 group-hover/cat:text-zinc-700 group-hover/cat:translate-x-0.5"
                        }`}
                      />
                    </Link>
                  );
                })}
              </div>

              {/* Bottom Pagination */}
              <div className="flex items-center justify-between pt-2.5 border-t border-zinc-100 px-1">
                <span className="text-xs font-mono text-zinc-400 select-none">
                  {categoryPage + 1}/5
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setHoveredCategory(null);
                      setCategoryPage((p) => (p > 0 ? p - 1 : 4));
                    }}
                    className="w-7 h-7 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 hover:border-zinc-300 text-zinc-600 hover:text-zinc-950 flex items-center justify-center text-xs transition-all active:scale-95 cursor-pointer shadow-2xs"
                    title={isVi ? "Trang trước" : "Previous page"}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHoveredCategory(null);
                      setCategoryPage((p) => (p < 4 ? p + 1 : 0));
                    }}
                    className="w-7 h-7 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 hover:border-zinc-300 text-zinc-600 hover:text-zinc-950 flex items-center justify-center text-xs transition-all active:scale-95 cursor-pointer shadow-2xs"
                    title={isVi ? "Trang tiếp" : "Next page"}
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Right Card: Hero Feature Banner Carousel */}
            <div className="col-span-12 lg:col-span-8 bg-white rounded-2xl border border-zinc-200/90 shadow-xl hover:shadow-2xl transition-shadow overflow-hidden relative h-[350px] flex items-stretch group/banner">
              {hoveredCategory ? (
                <CategoryDetailPanel
                  categoryKey={hoveredCategory.query}
                  categoryName={hoveredCategory.name}
                  isVi={isVi}
                  onSelectKeyword={(kw) => {
                    router.push(`/jobs?query=${encodeURIComponent(kw)}`);
                  }}
                />
              ) : (
                <>
                  {bannerSlides.map((slide, idx) => {
                    const isActive = idx === bannerSlide;
                    if (!isActive) return null;
                    return (
                      <div
                        key={slide.id}
                        className="w-full h-full flex flex-col md:flex-row items-stretch justify-between relative p-5 gap-4 animate-in fade-in duration-200"
                      >
                        {/* Left Info Column */}
                        <div className="w-full md:w-7/12 flex flex-col justify-between h-full min-w-0 pr-1">
                          <div>
                            {/* Brand Logo & Campaign Tag */}
                            <div className="flex items-center gap-2.5 flex-wrap">
                              <div className="w-9 h-9 rounded-md border border-zinc-200 bg-white p-1 flex items-center justify-center shrink-0 shadow-2xs">
                                <img
                                  src={slide.logo}
                                  alt={slide.companyName}
                                  className="w-full h-full object-contain"
                                />
                              </div>
                              <div>
                                <span className="font-bold text-xs text-zinc-950 block">
                                  {slide.companyName}
                                </span>
                                <span className="text-[10px] text-zinc-400 font-mono block">
                                  {slide.brandSub}
                                </span>
                              </div>
                              <span className={`ml-auto px-2.5 py-0.5 rounded text-[10px] font-mono font-bold border shadow-2xs ${slide.tagStyle}`}>
                                {slide.tag}
                              </span>
                            </div>

                            {/* Headline */}
                            <h2 className="text-lg sm:text-xl font-bold text-zinc-950 tracking-tight mt-3 leading-tight truncate">
                              {slide.headline}
                            </h2>

                            <p className="text-xs text-zinc-700 font-medium mt-1 truncate">{slide.sub1}</p>
                            <p className="text-[11px] text-zinc-500 truncate">{slide.sub2}</p>

                            {/* Positions List */}
                            <div className="mt-2.5 p-2.5 bg-zinc-50 border border-zinc-200 rounded-xl space-y-1">
                              <p className="text-[10px] font-mono uppercase text-zinc-500 font-semibold">
                                {slide.positionsTitle}
                              </p>
                              {slide.positions.map((pos, pIdx) => (
                                <div key={pIdx} className="text-xs text-zinc-700 truncate font-medium">
                                  • {pos}
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Footer & CTA */}
                          <div className="flex items-center justify-between pt-2.5 mt-auto border-t border-zinc-100">
                            <span className="text-[10px] font-mono text-zinc-400 truncate max-w-[210px]">
                              {slide.footerNote}
                            </span>
                            <Link
                              href={slide.ctaLink}
                              className="inline-flex items-center gap-2 px-5 py-2 bg-zinc-900 hover:bg-black text-white font-semibold text-xs rounded-xl shadow-xs hover:shadow-md transition-all active:scale-[0.98] group/cta"
                            >
                              <span>{slide.ctaText}</span>
                              <ArrowRight className="w-3.5 h-3.5 group-hover/cta:translate-x-0.5 transition-transform" />
                            </Link>
                          </div>
                        </div>

                        {/* Right Photo Column with Glass Carousel Navigation */}
                        <div className="w-full md:w-5/12 h-44 md:h-full relative shrink-0 flex items-center justify-center overflow-hidden rounded-xl bg-zinc-100 border border-zinc-200 group/photo">
                          <img
                            src={slide.image}
                            alt={slide.companyName}
                            className="w-full h-full object-cover object-center rounded-xl"
                          />

                          {/* Floating Glass Prev / Next Arrows Over Photo (Never blocks text!) */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setBannerSlide((s) => (s > 0 ? s - 1 : bannerSlides.length - 1));
                            }}
                            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-zinc-900 border border-white/80 shadow-md backdrop-blur-md flex items-center justify-center transition-all hover:scale-105 active:scale-95 cursor-pointer z-20"
                            title={isVi ? "Banner trước" : "Previous slide"}
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setBannerSlide((s) => (s < bannerSlides.length - 1 ? s + 1 : 0));
                            }}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-zinc-900 border border-white/80 shadow-md backdrop-blur-md flex items-center justify-center transition-all hover:scale-105 active:scale-95 cursor-pointer z-20"
                            title={isVi ? "Banner tiếp" : "Next slide"}
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>

                          {/* Indicator Dots Over Photo */}
                          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/40 backdrop-blur-xs z-20">
                            {bannerSlides.map((_, dotIdx) => (
                              <button
                                key={dotIdx}
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setBannerSlide(dotIdx);
                                }}
                                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                                  dotIdx === bannerSlide ? "w-5 bg-white" : "w-1.5 bg-white/50 hover:bg-white/80"
                                }`}
                                title={`Slide ${dotIdx + 1}`}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 2. VIỆC LÀM NỔI BẬT */}
      <div className="relative z-10">
        <FeaturedJobsSection />
      </div>
    </div>

      {/* 2. INFINITE COMPANY MARQUEE */}
      <CompanyMarquee />

      {/* 3. BROWSE JOBS CATEGORY */}
      <section className="py-14 px-4 sm:px-8 lg:px-12 xl:px-14 max-w-7xl mx-auto w-full">
        <div className="text-left mb-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-zinc-950 tracking-tight">
            {isVi ? "Danh Mục Ngành Nghề Tuyển Dụng" : "Browse Jobs Category"}
          </h2>
          <p className="text-xs sm:text-sm text-zinc-500 mt-1">
            {isVi
              ? "Khám phá các vị trí công việc theo danh mục nghề nghiệp phổ biến"
              : "Explore career opportunities across in-demand professional sectors"}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-5">
          {categories.map((cat, idx) => {
            return (
              <div
                key={idx}
                onClick={() => router.push(`/jobs?query=${encodeURIComponent(cat.query)}`)}
                className="bg-white hover:bg-zinc-50 rounded-xl border border-zinc-200 hover:border-zinc-400 transition-all duration-150 cursor-pointer group flex flex-col overflow-hidden p-3.5"
              >
                {/* Career Photo Container */}
                <div className="relative w-full h-32 rounded-lg overflow-hidden mb-3 bg-zinc-100 border border-zinc-200">
                  <img
                    src={cat.image}
                    alt={cat.name}
                    onError={(e) => {
                      (e.target as HTMLImageElement).src =
                        "https://images.unsplash.com/photo-1542744094-3a31f272c490?w=600&auto=format&fit=crop&q=80";
                    }}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded text-[10px] font-medium bg-zinc-900/80 text-white backdrop-blur-xs">
                    {cat.tag}
                  </span>
                  <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-white text-zinc-950 shadow-xs border border-zinc-200">
                    {cat.count}
                  </span>
                </div>

                {/* Content */}
                <div className="flex-1 flex flex-col justify-between">
                  <h3 className="font-semibold text-xs sm:text-sm text-zinc-950 leading-snug line-clamp-1">
                    {cat.name}
                  </h3>
                  <div className="mt-2 pt-2 border-t border-zinc-100 flex items-center justify-between text-[11px] font-medium text-zinc-500 group-hover:text-zinc-950">
                    <span>{isVi ? "Xem việc làm" : "Explore"}</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. POPULAR JOBS (Monochrome with Company Logos) */}
      <section className="py-12 px-4 sm:px-8 lg:px-12 xl:px-14 max-w-7xl mx-auto w-full bg-white rounded-xl border border-zinc-200 mb-14">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
          <div>
            <h2 className="text-2xl font-bold text-zinc-950 tracking-tight">
              {isVi ? "Việc Làm Thịnh Hành Hôm Nay" : "Popular Jobs Today"}
            </h2>
            <p className="text-xs sm:text-sm text-zinc-500 mt-1">
              {isVi
                ? "Các vị trí tuyển dụng có điểm tương thích cao và đang tiếp nhận hồ sơ"
                : "Top opportunities with high candidate compatibility scores"}
            </p>
          </div>

          {/* Filter Pills */}
          <div className="inline-flex items-center p-1 bg-zinc-100 rounded-xl border border-zinc-200 text-xs font-medium">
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
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  selectedFilter === f.id
                    ? "bg-zinc-900 text-white shadow-xs font-semibold"
                    : "text-zinc-600 hover:text-zinc-950 hover:bg-white/60"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* 8 Job Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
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
                className="bg-white p-4 rounded-2xl border border-zinc-200/90 hover:border-zinc-400 hover:shadow-xl hover:-translate-y-1 transition-all duration-200 flex flex-col justify-between space-y-4 group/card"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    {/* Authentic Company Logo */}
                    <div className="w-10 h-10 rounded-xl border border-zinc-200 bg-white p-1 flex items-center justify-center shrink-0 shadow-2xs group-hover/card:scale-105 transition-transform">
                      <img
                        src={job.companyLogo}
                        alt={job.company}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/90 shadow-2xs">
                      <Sparkles className="w-3 h-3 text-emerald-600" />
                      {job.matchScore}% Match
                    </span>
                  </div>

                  <h3 className="font-bold text-xs sm:text-sm text-zinc-950 mt-3 line-clamp-1 group-hover/card:text-zinc-700 transition-colors">
                    {job.title}
                  </h3>
                  <p className="text-xs text-zinc-600 mt-0.5">{job.company}</p>
                  <p className="text-[11px] text-zinc-400 mt-1 font-mono">
                    {job.location}
                  </p>
                </div>

                <div className="space-y-3 pt-3 border-t border-zinc-100">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-bold text-zinc-950">{job.salary}</span>
                    <span className="px-2 py-0.5 bg-zinc-100 text-zinc-700 text-[10px] rounded-md font-medium border border-zinc-200">
                      {job.type}
                    </span>
                  </div>

                  <Link
                    href={`/jobs`}
                    className="w-full py-2 bg-zinc-900 hover:bg-black text-white font-semibold text-xs rounded-xl shadow-xs hover:shadow-md transition-all text-center block active:scale-[0.98]"
                  >
                    {isVi ? "Ứng tuyển ngay" : "Apply Now"}
                  </Link>
                </div>
              </div>
            ))}
        </div>

        <div className="mt-8 flex items-center justify-between pt-4 border-t border-zinc-100 text-xs">
          <Link
            href="/jobs"
            className="text-zinc-900 underline underline-offset-4 hover:text-zinc-600 font-medium"
          >
            {isVi ? "Xem toàn bộ việc làm trên hệ thống →" : "Explore all open jobs →"}
          </Link>
          <span className="text-zinc-400 font-mono">Trang 1 / 4</span>
        </div>
      </section>

      {/* 5. AI ASSISTANT SPOTLIGHT (Clean Minimalist White Card) */}
      <section className="py-8 px-4 sm:px-8 lg:px-12 xl:px-14 max-w-7xl mx-auto w-full mb-14">
        <div className="rounded-xl border border-zinc-200 bg-zinc-50/50 p-6 sm:p-10 text-zinc-900">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left Column: AI Avatar */}
            <div className="lg:col-span-4 flex flex-col items-center justify-center">
              <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-full p-1.5 border-2 border-zinc-300 bg-white shadow-xs flex items-center justify-center">
                <img
                  src="/images/robot_avatar_portrait.webp"
                  alt="JobMatch AI Avatar"
                  className="w-full h-full object-cover rounded-full"
                />
              </div>
              <span className="mt-3 text-xs font-mono text-zinc-500 uppercase tracking-wider">
                JobMatch AI Companion
              </span>
            </div>

            {/* Right Column: Capabilities */}
            <div className="lg:col-span-8 space-y-4">
              <div className="text-xs font-mono uppercase tracking-wider text-zinc-500">
                {isVi ? "Trợ lý AI Độc Quyền" : "AI Powered Assistance"}
              </div>

              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950">
                {isVi ? "Đồng Hành Cùng Trợ Lý AI Trong Mọi Vòng Tuyển Dụng" : "Accelerate Your Career with AI"}
              </h2>

              <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed max-w-xl">
                {isVi
                  ? "Hệ thống hỗ trợ 24/7: Phân tích CV chuẩn ATS, đối soát khoảng cách kỹ năng (Skill Gap) với từng JD công ty và tổ chức buổi phỏng vấn giả lập thích ứng theo khung STAR."
                  : "24/7 AI Companion: ATS CV analysis, multi-criteria skill gap diagnostics, and adaptive 1-on-1 STAR mock interviews."}
              </p>

              {/* 3 Capabilities */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <div className="p-3 bg-white rounded-lg border border-zinc-200">
                  <p className="font-bold text-xs text-zinc-950">{isVi ? "Tạo CV Chuẩn ATS" : "ATS CV Builder"}</p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">{isVi ? "Tự động trích xuất & tối ưu" : "Auto optimization"}</p>
                </div>
                <div className="p-3 bg-white rounded-lg border border-zinc-200">
                  <p className="font-bold text-xs text-zinc-950">{isVi ? "Đo Skill Gap" : "Skill Gap Analysis"}</p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">{isVi ? "So khớp 15+ tiêu chí JD" : "15+ match criteria"}</p>
                </div>
                <div className="p-3 bg-white rounded-lg border border-zinc-200">
                  <p className="font-bold text-xs text-zinc-950">{isVi ? "Phỏng Vấn Thích Ứng" : "Adaptive Interview"}</p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">{isVi ? "Đánh giá STAR & phản hồi" : "Instant STAR feedback"}</p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href="/interview"
                  className="px-5 py-2.5 bg-zinc-950 hover:bg-zinc-800 text-white font-medium text-xs rounded-md transition-colors"
                >
                  {isVi ? "Luyện phỏng vấn cùng AI" : "Practice with AI"}
                </Link>
                <Link
                  href="/cv"
                  className="px-5 py-2.5 bg-white hover:bg-zinc-100 text-zinc-900 border border-zinc-300 font-medium text-xs rounded-md transition-colors"
                >
                  {isVi ? "Tạo CV chuẩn ATS" : "Build ATS Resume"}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. FOLLOW OUR STEPS (3 Simple Steps) */}
      <section className="py-12 px-4 sm:px-8 lg:px-12 xl:px-14 max-w-7xl mx-auto w-full mb-14">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold text-zinc-950 tracking-tight">
            {isVi ? "3 Bước Đơn Giản Tiếp Cận Công Việc Mơ Ước" : "3 Steps to Your Dream Job"}
          </h2>
          <p className="text-xs sm:text-sm text-zinc-500 mt-1">
            {isVi
              ? "Quy trình ứng tuyển và hoàn thiện hồ sơ thông minh cùng JobMatch"
              : "Smart streamlined workflow to land your next career opportunity"}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Step 1 */}
          <div className="bg-white rounded-xl border border-zinc-200 p-6 text-left flex flex-col justify-between">
            <div>
              <span className="text-xs font-mono font-bold text-zinc-400">01</span>
              <h3 className="font-bold text-base text-zinc-950 mt-1">
                {isVi ? "Tạo Hồ Sơ & Tải CV" : "Create Resume & Profile"}
              </h3>
              <p className="text-xs text-zinc-600 mt-2 leading-relaxed">
                {isVi
                  ? "Tải lên tệp CV hoặc tự tạo CV mới. Hệ thống AI tự động phân tích và trích xuất kinh nghiệm cùng toàn bộ kỹ năng."
                  : "Upload your resume or build a fresh one. AI parses your profile automatically."}
              </p>
            </div>
            <Link href="/cv" className="mt-4 text-xs font-medium text-zinc-900 underline underline-offset-4 hover:text-zinc-600">
              {isVi ? "Quản lý CV →" : "Manage CVs →"}
            </Link>
          </div>

          {/* Step 2 */}
          <div className="bg-white rounded-xl border border-zinc-200 p-6 text-left flex flex-col justify-between">
            <div>
              <span className="text-xs font-mono font-bold text-zinc-400">02</span>
              <h3 className="font-bold text-base text-zinc-950 mt-1">
                {isVi ? "So Khớp AI & Phỏng Vấn Thử" : "AI Matching & Mock Practice"}
              </h3>
              <p className="text-xs text-zinc-600 mt-2 leading-relaxed">
                {isVi
                  ? "Xem điểm tương thích năng lực so với từng bản mô tả công việc (JD), nhận diện khoảng cách kỹ năng và luyện tập trước khi phỏng vấn."
                  : "Review multi-criteria match scores, identify skill gaps, and practice STAR interviews."}
              </p>
            </div>
            <Link href="/jobs" className="mt-4 text-xs font-medium text-zinc-900 underline underline-offset-4 hover:text-zinc-600">
              {isVi ? "Khám phá việc làm →" : "Explore Jobs →"}
            </Link>
          </div>

          {/* Step 3 */}
          <div className="bg-white rounded-xl border border-zinc-200 p-6 text-left flex flex-col justify-between">
            <div>
              <span className="text-xs font-mono font-bold text-zinc-400">03</span>
              <h3 className="font-bold text-base text-zinc-950 mt-1">
                {isVi ? "Nộp Hồ Sơ & Nhận Lời Mời Làm Việc" : "Apply & Receive Offers"}
              </h3>
              <p className="text-xs text-zinc-600 mt-2 leading-relaxed">
                {isVi
                  ? "Nộp hồ sơ trực tuyến chỉ với một cú nhấp, theo dõi trạng thái ứng tuyển và tham gia phỏng vấn cùng doanh nghiệp."
                  : "Apply in 1-click, track application pipeline, and connect with top recruiters."}
              </p>
            </div>
            <Link href="/interview" className="mt-4 text-xs font-medium text-zinc-900 underline underline-offset-4 hover:text-zinc-600">
              {isVi ? "Luyện phỏng vấn ngay →" : "Practice Interview →"}
            </Link>
          </div>
        </div>
      </section>

      {/* Floating Minimal AI Assistant Trigger & Dialog */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end">
        {isMascotOpen && (
          <div className="mb-3 w-[340px] sm:w-[380px] h-[500px] bg-white rounded-xl shadow-xl border border-zinc-300 flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-150">
            {/* Header */}
            <div className="px-4 py-3 bg-zinc-950 text-white flex items-center justify-between shrink-0">
              <div>
                <div className="text-xs font-bold tracking-tight">Trợ lý AI JobMatch</div>
                <div className="text-[10px] text-zinc-400 font-mono">Tư vấn tìm việc & phỏng vấn</div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setChatMessages([chatMessages[0]])}
                  className="w-7 h-7 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center transition-colors"
                  title="Làm mới"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsMascotOpen(false)}
                  className="w-7 h-7 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center transition-colors"
                  title="Đóng"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Chat Stream */}
            <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-zinc-50 font-sans">
              {chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.sender === "user" ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[88%] text-xs leading-relaxed p-3 rounded-lg ${
                      msg.sender === "user"
                        ? "bg-zinc-950 text-white"
                        : "bg-white text-zinc-900 border border-zinc-200"
                    }`}
                  >
                    <p className="whitespace-pre-line">{msg.text}</p>
                    {msg.link && (
                      <Link
                        href={msg.link}
                        onClick={() => setIsMascotOpen(false)}
                        className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-medium text-zinc-900 underline underline-offset-2 hover:text-zinc-600"
                      >
                        <span>{msg.linkText}</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    )}
                    <div className="mt-1.5 text-[9px] text-zinc-400 text-right">
                      {msg.timestamp}
                    </div>
                  </div>
                </div>
              ))}
              {isAiTyping && (
                <div className="text-[11px] text-zinc-500 italic">
                  AI đang trả lời...
                </div>
              )}
              <div ref={chatBottomRef} />
            </div>

            {/* Input Box */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendChatMessage();
              }}
              className="p-3 bg-white border-t border-zinc-200 flex items-center gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Hỏi AI về CV, việc làm, phỏng vấn..."
                className="flex-1 bg-white border border-zinc-300 rounded-md px-3 py-1.5 text-xs text-zinc-900 placeholder-zinc-400 outline-none focus:border-zinc-900"
              />
              <button
                type="submit"
                disabled={!chatInput.trim() || isAiTyping}
                className="px-3 py-1.5 rounded-md bg-zinc-950 hover:bg-zinc-800 disabled:bg-zinc-300 text-white text-xs font-medium transition-colors"
              >
                Gửi
              </button>
            </form>
          </div>
        )}

        {/* Sleek Compact Circular Robot Avatar Trigger */}
        <button
          type="button"
          onClick={() => setIsMascotOpen(!isMascotOpen)}
          className="w-12 h-12 rounded-full bg-zinc-950 hover:bg-black text-white shadow-xl hover:shadow-2xl border border-zinc-700/80 hover:border-zinc-500 transition-all duration-200 hover:scale-105 active:scale-90 cursor-pointer flex items-center justify-center relative group"
          title="Trợ lý AI JobMatch"
          aria-label="Trợ lý AI JobMatch"
        >
          {/* Subtle Hover Tooltip to the left */}
          <span className="absolute right-full mr-3 px-2.5 py-1 bg-zinc-900/95 backdrop-blur-xs text-white text-[11px] font-medium rounded-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-all duration-150 pointer-events-none shadow-lg border border-zinc-800 -translate-x-1 group-hover:translate-x-0">
            Hỏi AI Assistant
          </span>

          {/* Active Online Indicator in Top-Right Corner */}
          <span className="absolute top-1 right-1 flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500 border-2 border-zinc-950"></span>
          </span>

          {/* Animated Icon: Bot Avatar / Close X */}
          {isMascotOpen ? (
            <X className="w-5 h-5 text-white transition-transform duration-200 rotate-0 hover:rotate-90" />
          ) : (
            <div className="relative flex items-center justify-center">
              <Bot className="w-5 h-5 text-white group-hover:scale-110 transition-transform duration-200" />
            </div>
          )}
        </button>
      </div>
    </div>
  );
}
