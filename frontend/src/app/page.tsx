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
  ChevronLeft,
  ChevronDown,
  UserCheck,
  ShieldCheck,
  Mic,
  FileText,
  Lightbulb,
  X,
  ArrowDown
} from "lucide-react";

export default function HomePage() {
  const router = useRouter();
  const { language } = useAppStore();
  const isVi = language === "vi";

  const [searchTitle, setSearchTitle] = useState("");
  const [searchLocation, setSearchLocation] = useState("TP. Hồ Chí Minh");
  const [selectedFilter, setSelectedFilter] = useState("all");

  // TopCV Hero State
  const [categoryPage, setCategoryPage] = useState(0);
  const [bannerSlide, setBannerSlide] = useState(0);
  const [officeTab, setOfficeTab] = useState<"office" | "general">("office");
  const [regionFilter, setRegionFilter] = useState("all");
  const [showHint, setShowHint] = useState(true);

  React.useEffect(() => {
    const timer = setInterval(() => {
      setBannerSlide((prev) => (prev + 1) % 3);
    }, 6000);
    return () => clearInterval(timer);
  }, []);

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
      tag: isVi ? "ĐÚNG NGƯỜI ĐÚNG NGHỀ" : "RIGHT TALENT RIGHT ROLE",
      tagColor: "bg-[#0052cc] text-white",
      headline: isVi ? "Khu vực Hà Nội & TP. HCM" : "Hanoi & HCMC Region",
      headlineColor: "text-[#0052cc]",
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
      ctaColor: "bg-[#0052cc] hover:bg-[#0040a8] shadow-[#0052cc]/25",
      ctaLink: "/jobs?query=MBBank",
      image: "/images/mbbank_banner.jpg",
      badgeColor: "#0052cc",
    },
    {
      id: 1,
      companyName: "FPT Software",
      brandShort: "FPT",
      brandSub: "GLOBAL TALENT",
      tag: isVi ? "GLOBAL IT CAREER 2026" : "GLOBAL IT CAREER 2026",
      tagColor: "bg-[#f37021] text-white",
      headline: isVi ? "Tuyển 500+ Kỹ Sư AI & Software" : "Hiring 500+ AI & Software Engineers",
      headlineColor: "text-[#f37021]",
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
      ctaColor: "bg-[#f37021] hover:bg-[#d95e16] shadow-[#f37021]/25",
      ctaLink: "/jobs?query=FPT",
      image: "/images/fpt_banner.jpg",
      badgeColor: "#f37021",
    },
    {
      id: 2,
      companyName: "FinCareer by JobMatch",
      brandShort: "Fin",
      brandSub: "PARTNERSHIP",
      tag: isVi ? "CƠ HỘI ĐỘT PHÁ THU NHẬP" : "BREAKTHROUGH INCOME PROGRAM",
      tagColor: "bg-[#00b14f] text-white",
      headline: isVi ? "Đã Đến Lúc Nâng Tầm Thu Nhập" : "Time To Elevate Your Income",
      headlineColor: "text-[#00b14f]",
      sub1: isVi ? "Mở ra hàng ngàn cơ hội cùng FinCareer & Hệ sinh thái JobMatch" : "Unlock thousands of opportunities with FinCareer & JobMatch",
      sub2: isVi ? "Kết nối trực tiếp Hội đồng tuyển dụng các tập đoàn đa quốc gia" : "Direct connection to Multinational Recruitment Boards",
      positionsTitle: isVi ? "ĐẶC QUYỀN DÀNH RIÊNG CHO ỨNG VIÊN:" : "EXCLUSIVE CANDIDATE PRIVILEGES:",
      positions: [
        isVi ? "Phỏng vấn 1-1 trực tiếp cùng Lãnh đạo cấp cao" : "1-on-1 interview with Senior Executives",
        isVi ? "Cố vấn sự nghiệp và thương lượng mức lương tối ưu" : "Career mentorship & compensation advisory",
        isVi ? "Tiếp cận danh sách việc làm kín (Hidden Jobs 50M+)" : "Access to executive hidden jobs pool (50M+)",
      ],
      footerNote: "fincareer.jobmatch.vn • Đối tác tuyển dụng độc quyền",
      ctaText: isVi ? "Khám phá ngay" : "Explore Now",
      ctaColor: "bg-[#00b14f] hover:bg-[#009643] shadow-[#00b14f]/25",
      ctaLink: "/jobs?query=FinCareer",
      image: "/images/topcv_banner.jpg",
      badgeColor: "#00b14f",
    },
  ];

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
      image: "https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?w=600&auto=format&fit=crop&q=80",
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
      {/* 1. TOPCV SIGNATURE HERO SECTION */}
      <section className="relative pt-7 pb-10 px-4 sm:px-6 lg:px-8 bg-gradient-to-r from-[#002816] via-[#003820] to-[#002212] overflow-hidden">
        {/* Sophisticated TopCV Background: Chevron Facets & Micro-Dot Matrix */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden select-none">
          {/* Subtle Center Glow behind search bar */}
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[320px] bg-[#00b14f]/12 rounded-full blur-3xl" />

          {/* Micro-dot grid texture */}
          <div
            className="absolute inset-0 opacity-[0.06]"
            style={{
              backgroundImage: "radial-gradient(#00ff73 1px, transparent 1px)",
              backgroundSize: "28px 28px",
            }}
          />

          {/* Left Flank: Layered 3D Folded Chevron Ribbons (Exact TopCV motif) */}
          <svg
            className="absolute left-0 top-0 bottom-0 h-full w-[360px] opacity-85 hidden sm:block pointer-events-none"
            viewBox="0 0 360 600"
            fill="none"
            preserveAspectRatio="none"
          >
            <polygon points="0,0 220,300 0,600" fill="#001a0e" opacity="0.6" />
            <polygon points="0,0 180,300 0,600" fill="url(#heroLeftGrad1)" />
            <polygon points="0,60 140,300 0,540" fill="url(#heroLeftGrad2)" />
            <polygon points="0,120 100,300 0,480" fill="url(#heroLeftGrad3)" />
            <polyline points="0,0 180,300 0,600" stroke="#00b14f" strokeWidth="1.5" strokeOpacity="0.4" />
            <polyline points="0,60 140,300 0,540" stroke="#00ff73" strokeWidth="1" strokeOpacity="0.3" strokeDasharray="4 4" />

            <defs>
              <linearGradient id="heroLeftGrad1" x1="0" y1="0" x2="180" y2="300" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#00351d" />
                <stop offset="50%" stopColor="#004d2b" />
                <stop offset="100%" stopColor="#002413" />
              </linearGradient>
              <linearGradient id="heroLeftGrad2" x1="0" y1="60" x2="140" y2="300" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#005831" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#003b21" stopOpacity="0.9" />
              </linearGradient>
              <linearGradient id="heroLeftGrad3" x1="0" y1="120" x2="100" y2="300" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#00b14f" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#00502c" stopOpacity="0.5" />
              </linearGradient>
            </defs>
          </svg>

          {/* Right Flank: Mirrored 3D Folded Chevron Ribbons */}
          <svg
            className="absolute right-0 top-0 bottom-0 h-full w-[360px] opacity-85 hidden sm:block pointer-events-none"
            viewBox="0 0 360 600"
            fill="none"
            preserveAspectRatio="none"
          >
            <polygon points="360,0 140,300 360,600" fill="#001a0e" opacity="0.6" />
            <polygon points="360,0 180,300 360,600" fill="url(#heroRightGrad1)" />
            <polygon points="360,60 220,300 360,540" fill="url(#heroRightGrad2)" />
            <polygon points="360,120 260,300 360,480" fill="url(#heroRightGrad3)" />
            <polyline points="360,0 180,300 360,600" stroke="#00b14f" strokeWidth="1.5" strokeOpacity="0.4" />
            <polyline points="360,60 220,300 360,540" stroke="#00ff73" strokeWidth="1" strokeOpacity="0.3" strokeDasharray="4 4" />

            <defs>
              <linearGradient id="heroRightGrad1" x1="360" y1="0" x2="180" y2="300" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#00351d" />
                <stop offset="50%" stopColor="#004d2b" />
                <stop offset="100%" stopColor="#002413" />
              </linearGradient>
              <linearGradient id="heroRightGrad2" x1="360" y1="60" x2="220" y2="300" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#005831" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#003b21" stopOpacity="0.9" />
              </linearGradient>
              <linearGradient id="heroRightGrad3" x1="360" y1="120" x2="260" y2="300" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#00b14f" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#00502c" stopOpacity="0.5" />
              </linearGradient>
            </defs>
          </svg>
        </div>

        <div className="max-w-7xl mx-auto relative z-10">
          {/* Main Hero Title matching TopCV */}
          <h1 className="text-xl sm:text-2xl lg:text-[28px] font-extrabold text-white text-center tracking-tight mb-5 drop-shadow-xs">
            {isVi
              ? "JobMatch - Tạo CV, Tìm việc làm, Tuyển dụng hiệu quả"
              : "JobMatch - Build CV, Find Jobs, Recruit Effectively"}
          </h1>

          {/* Unified White Pill Search Bar (Capsule) */}
          <form
            onSubmit={handleSearch}
            className="bg-white rounded-full p-1.5 sm:p-2 shadow-2xl flex items-center border border-white/20 transition-all focus-within:ring-4 focus-within:ring-[#00b14f]/30 max-w-4xl mx-auto mb-6"
          >
            {/* Field 1: Keyword Input */}
            <div className="flex-1 flex items-center min-w-0 pl-3 sm:pl-4">
              <input
                type="text"
                value={searchTitle}
                onChange={(e) => setSearchTitle(e.target.value)}
                placeholder={isVi ? "Vị trí tuyển dụng, tên công ty" : "Job title, company name"}
                className="w-full text-xs sm:text-sm text-slate-800 placeholder-slate-400 bg-transparent outline-none font-medium truncate"
              />
            </div>

            {/* Vertical Divider */}
            <div className="w-px h-7 bg-slate-200 mx-1 sm:mx-2 shrink-0" />

            {/* Field 2: Location Select */}
            <div className="flex items-center gap-1.5 shrink-0 px-2 cursor-pointer">
              <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
              <select
                value={searchLocation}
                onChange={(e) => setSearchLocation(e.target.value)}
                className="text-xs sm:text-sm text-slate-700 bg-transparent outline-none cursor-pointer font-medium appearance-none pr-1"
              >
                <option value="Địa điểm">{isVi ? "Địa điểm" : "All Locations"}</option>
                <option value="TP. Hồ Chí Minh">TP. Hồ Chí Minh</option>
                <option value="Hà Nội">Hà Nội</option>
                <option value="Đà Nẵng">Đà Nẵng</option>
                <option value="Miền Bắc">Miền Bắc</option>
                <option value="Miền Nam">Miền Nam</option>
                <option value="Remote">{isVi ? "Làm việc từ xa" : "Remote"}</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0 pointer-events-none" />
            </div>

            {/* Field 3: Submit Button */}
            <button
              type="submit"
              className="bg-[#00b14f] hover:bg-[#009643] text-white font-bold px-6 sm:px-8 py-2.5 sm:py-3 rounded-full text-xs sm:text-sm flex items-center gap-2 shadow-md transition cursor-pointer shrink-0 ml-1"
            >
              <Search className="w-4 h-4" />
              <span>{isVi ? "Tìm kiếm" : "Search"}</span>
            </button>
          </form>

          {/* 2-Card Row: Left Category Sidebar & Right Feature Carousel */}
          <div className="grid grid-cols-12 gap-5 items-stretch">
            {/* Left Card: 6 Categories with Pagination (4 cols on lg, 12 on mobile) */}
            <div className="col-span-12 lg:col-span-4 bg-white rounded-2xl p-4 shadow-xl border border-slate-100 flex flex-col justify-between h-[340px]">
              <div className="space-y-1">
                {categoryPages[categoryPage].map((cat, idx) => (
                  <Link
                    key={idx}
                    href={`/jobs?query=${encodeURIComponent(cat.query)}`}
                    className="flex items-center justify-between py-2 px-3 rounded-xl hover:bg-emerald-50/70 hover:text-[#00b14f] transition group cursor-pointer text-xs sm:text-[13px] font-semibold text-slate-700"
                  >
                    <span className="truncate pr-2">{cat.name}</span>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#00b14f] group-hover:translate-x-0.5 transition shrink-0" />
                  </Link>
                ))}
              </div>

              {/* Bottom Pagination: 1/5 and < > buttons */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 px-1">
                <span className="text-xs font-bold text-slate-400 select-none">
                  {categoryPage + 1}/5
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCategoryPage((p) => (p > 0 ? p - 1 : 4))}
                    className="w-7 h-7 rounded-full border border-slate-200 hover:border-[#00b14f] hover:text-[#00b14f] text-slate-600 flex items-center justify-center text-xs font-bold transition cursor-pointer"
                    title={isVi ? "Trang trước" : "Previous page"}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCategoryPage((p) => (p < 4 ? p + 1 : 0))}
                    className="w-7 h-7 rounded-full border border-slate-200 hover:border-[#00b14f] hover:text-[#00b14f] text-slate-600 flex items-center justify-center text-xs font-bold transition cursor-pointer"
                    title={isVi ? "Trang tiếp" : "Next page"}
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Right Card: Hero Feature Banner Carousel (8 cols on lg, 12 on mobile) */}
            <div className="col-span-12 lg:col-span-8 bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden relative h-[340px] flex items-stretch group">
              {/* Active Slide Content */}
              {bannerSlides.map((slide, idx) => {
                const isActive = idx === bannerSlide;
                if (!isActive) return null;
                return (
                  <div key={slide.id} className="w-full h-full flex flex-col md:flex-row items-stretch justify-between relative p-4 sm:p-5.5 gap-4 animate-in fade-in duration-300">
                    {/* Left Column: Brand Header, Headline, Positions Box & CTA */}
                    <div className="w-full md:w-7/12 flex flex-col justify-between h-full min-w-0 pr-1">
                      <div>
                        {/* Brand Logo & Campaign Tag Row */}
                        <div className="flex items-center gap-2 flex-wrap">
                          {slide.brandShort === "MB" && (
                            <div className="flex items-center gap-1.5 px-2 py-0.5 bg-blue-50 border border-blue-200 rounded-lg">
                              <span className="w-4 h-4 rounded-full bg-red-600 text-white flex items-center justify-center font-black text-[9px] leading-none">★</span>
                              <span className="font-black text-xs text-[#0052cc] tracking-tight">MB</span>
                            </div>
                          )}
                          {slide.brandShort === "FPT" && (
                            <div className="flex items-center gap-1.5 px-2 py-0.5 bg-orange-50 border border-orange-200 rounded-lg">
                              <span className="w-2.5 h-2.5 rounded-full bg-[#f37021]" />
                              <span className="font-black text-xs text-[#f37021] tracking-tight">FPT SOFTWARE</span>
                            </div>
                          )}
                          {slide.brandShort === "Fin" && (
                            <div className="flex items-center gap-1.5 px-2 py-0.5 bg-emerald-50 border border-emerald-200 rounded-lg">
                              <span className="w-2.5 h-2.5 rounded-full bg-[#00b14f]" />
                              <span className="font-black text-xs text-[#00b14f] tracking-tight">FinCareer</span>
                            </div>
                          )}
                          <span className="text-[10px] text-slate-500 font-bold tracking-tight">{slide.brandSub}</span>
                          <span className={`ml-auto px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wide ${slide.tagColor}`}>
                            {slide.tag}
                          </span>
                        </div>

                        {/* Campaign Headline */}
                        <h2 className={`text-lg sm:text-[22px] font-black ${slide.headlineColor} tracking-tight mt-2 leading-tight truncate`}>
                          {slide.headline}
                        </h2>

                        {/* Slogans */}
                        <p className="text-xs text-slate-700 font-semibold mt-0.5 truncate">{slide.sub1}</p>
                        <p className="text-[11px] text-slate-500 truncate">{slide.sub2}</p>

                        {/* Recruitment Positions Box */}
                        <div className="mt-2.5 p-2 sm:p-2.5 bg-slate-50/90 border border-slate-200/90 rounded-xl space-y-1">
                          <p className={`text-[9.5px] font-bold uppercase tracking-wider ${slide.headlineColor}`}>
                            {slide.positionsTitle}
                          </p>
                          {slide.positions.map((pos, pIdx) => (
                            <div key={pIdx} className="flex items-center gap-1.5 text-xs text-slate-700 font-medium">
                              <span className="text-amber-500 text-xs shrink-0">⭐</span>
                              <span className="truncate">{pos}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Bottom Footer & CTA Button */}
                      <div className="flex items-center justify-between pt-2.5 mt-auto border-t border-slate-100">
                        <span className="text-[10px] text-slate-400 font-medium truncate max-w-[210px]">
                          {slide.footerNote}
                        </span>
                        <Link
                          href={slide.ctaLink}
                          className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-white font-bold text-xs rounded-full shadow-md transition group cursor-pointer ${slide.ctaColor}`}
                        >
                          <span>{slide.ctaText}</span>
                          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                        </Link>
                      </div>
                    </div>

                    {/* Right Column: Hero Corporate Campaign Photo */}
                    <div className="w-full md:w-5/12 h-44 md:h-full relative shrink-0 flex items-center justify-center overflow-hidden rounded-xl bg-slate-100 shadow-2xs">
                      <img
                        src={slide.image}
                        alt={slide.companyName}
                        className="w-full h-full object-cover object-center rounded-xl"
                      />
                    </div>
                  </div>
                );
              })}

              {/* Indicator Dots on bottom right */}
              <div className="absolute bottom-3 right-5 flex items-center gap-1.5 z-20">
                {bannerSlides.map((_, dotIdx) => (
                  <button
                    key={dotIdx}
                    onClick={() => setBannerSlide(dotIdx)}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      dotIdx === bannerSlide ? "w-6 bg-[#00b14f]" : "w-2 bg-slate-300 hover:bg-slate-400"
                    }`}
                  />
                ))}
              </div>

              {/* Prev / Next Arrows on Banner edges */}
              <button
                type="button"
                onClick={() => setBannerSlide((s) => (s > 0 ? s - 1 : bannerSlides.length - 1))}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white shadow-md border border-slate-100 text-slate-600 hover:text-[#00b14f] flex items-center justify-center transition cursor-pointer z-20"
                title={isVi ? "Banner trước" : "Previous slide"}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setBannerSlide((s) => (s < bannerSlides.length - 1 ? s + 1 : 0))}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white shadow-md border border-slate-100 text-slate-600 hover:text-[#00b14f] flex items-center justify-center transition cursor-pointer z-20"
                title={isVi ? "Banner tiếp" : "Next slide"}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. VIỆC LÀM NỔI BẬT (Matching TopCV Section Right Below Hero) */}
      <section className="pt-8 pb-4 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">
        {/* Title & Office/General Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/80">
          <div className="flex items-center gap-4 flex-wrap">
            <h2 className="text-xl sm:text-2xl font-black text-[#00b14f] tracking-tight">
              {isVi ? "Việc làm nổi bật" : "Featured Jobs"}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOfficeTab("office")}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                  officeTab === "office"
                    ? "bg-[#00b14f] text-white shadow-xs"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {isVi ? "Việc văn phòng" : "Office Jobs"}
              </button>
              <button
                type="button"
                onClick={() => setOfficeTab("general")}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                  officeTab === "general"
                    ? "bg-[#00b14f] text-white shadow-xs"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {isVi ? "Việc phổ thông" : "General Jobs"}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/jobs"
              className="text-xs font-bold text-slate-600 hover:text-[#00b14f] transition flex items-center gap-1"
            >
              <span>{isVi ? "Xem tất cả" : "View All"}</span>
            </Link>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className="w-7 h-7 rounded-full border border-slate-200 text-slate-600 hover:text-[#00b14f] hover:border-[#00b14f] flex items-center justify-center text-xs transition cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                className="w-7 h-7 rounded-full border border-slate-200 text-slate-600 hover:text-[#00b14f] hover:border-[#00b14f] flex items-center justify-center text-xs transition cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Filter Toolbar: Location dropdown & Quick filter chips */}
        <div className="flex items-center gap-2 pt-3 pb-3 overflow-x-auto no-scrollbar">
          {/* Location dropdown */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 shrink-0">
            <span className="text-slate-400">{isVi ? "Lọc theo:" : "Filter:"}</span>
            <span className="font-semibold">{isVi ? "Địa điểm" : "Location"}</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </div>

          <button className="w-6 h-6 rounded-full border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-700 shrink-0">
            <ChevronLeft className="w-3 h-3" />
          </button>

          {/* Region Filter Chips */}
          {[
            { id: "all", label: isVi ? "Ngẫu Nhiên" : "Random" },
            { id: "hanoi", label: "Hà Nội" },
            { id: "hcm", label: isVi ? "Thành phố Hồ Chí Minh" : "Ho Chi Minh City" },
            { id: "north", label: isVi ? "Miền Bắc" : "Northern Region" },
            { id: "south", label: isVi ? "Miền Nam" : "Southern Region" },
          ].map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setRegionFilter(chip.id)}
              className={`px-3 py-1 rounded-full text-xs font-medium transition shrink-0 cursor-pointer ${
                regionFilter === chip.id
                  ? "bg-[#00b14f] text-white font-bold shadow-2xs"
                  : "bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-[#00b14f]"
              }`}
            >
              {chip.label}
            </button>
          ))}

          <button className="w-6 h-6 rounded-full border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-700 shrink-0">
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>

        {/* Sky-Blue Alert / Hint Banner */}
        {showHint && (
          <div className="my-2 p-2.5 px-4 rounded-xl bg-sky-50 border border-sky-200/80 flex items-center justify-between text-xs text-sky-800">
            <div className="flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-sky-600 shrink-0" />
              <span>
                {isVi
                  ? "Gợi ý: Di chuột vào tiêu đề việc làm để xem thêm thông tin chi tiết"
                  : "Tip: Hover on job title to view expanded insights and details"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowHint(false)}
              className="text-sky-500 hover:text-sky-800 p-0.5 rounded cursor-pointer transition"
              title={isVi ? "Đóng gợi ý" : "Dismiss"}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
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
