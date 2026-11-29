"use client";

import React, { useState, useEffect, Suspense, useRef } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CV } from "@/types";
import { useAppStore } from "@/store/useAppStore";
import { optimizeCvSummaryApi } from "@/lib/api/assistant";
import { generateVisualCvPdfFile } from "@/lib/pdfGenerator";
import { CVRenderView, CVTemplateId } from "@/components/candidate/CVTemplates";
import { SmartAutocompleteInput } from "@/components/candidate/SmartAutocompleteInput";
import {
  JOB_TITLES,
  VIETNAM_LOCATIONS,
  VIETNAM_UNIVERSITIES,
  DEGREES_AND_MAJORS,
  EDUCATION_YEARS_PRESETS,
  EXPERIENCE_DURATION_PRESETS,
  SKILL_CATEGORIES,
  ALL_SKILL_SUGGESTIONS,
  getContextualSkillSuggestions,
  CERTIFICATIONS_SUGGESTIONS,
  LANGUAGES_SUGGESTIONS,
  TECH_STACK_SUGGESTIONS,
  SUMMARY_TEMPLATES,
  getExperienceBulletSuggestions,
} from "@/lib/data/cvSuggestions";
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
  X,
  LayoutGrid,
  FileCheck,
  Upload,
  Camera,
  Loader2,
} from "lucide-react";

const COLOR_OPTIONS = [
  { name: "Obsidian Black", hex: "#18181b" },
  { name: "Executive Navy", hex: "#1e3a8a" },
  { name: "Classic Slate", hex: "#475569" },
  { name: "Emerald Standard", hex: "#00b14f" },
  { name: "Ruby Coral", hex: "#e11d48" },
  { name: "Royal Purple", hex: "#7c3aed" },
];

interface TemplateOption {
  id: CVTemplateId;
  name: string;
  styleTitle?: string;
  tags?: string[];
  colorPalette?: Array<{ name: string; hex: string }>;
  candidateName: string;
  roleName: string;
  category: "all" | "simple" | "professional" | "modern" | "impressive" | "harvard" | "ats";
  styles: Array<"simple" | "professional" | "modern" | "impressive" | "harvard" | "ats">;
  tag: string;
  badge: string;
  icon: string;
  description: string;
  recommendedFor: string;
  highlights: string[];
  demoData: CV["extractedData"];
}

const DEMO_DUNG: CV["extractedData"] = {
  fullName: "Nguyễn Hoàng Nam",
  title: "Business Development Executive",
  avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&auto=format&fit=crop&q=80",
  email: "nam.nguyen@jobmatch.ai",
  phone: "0123456789",
  location: "Ba Đình, Hà Nội",
  website: "linkedin.com/in/nam-nguyen",
  summary:
    "Với hơn 2 năm kinh nghiệm công tác ở vị trí nhân viên phát triển kinh doanh tại các doanh nghiệp lớn trong và ngoài nước, tôi có khả năng xây dựng phát triển chiến lược kinh doanh và mở rộng mạng lưới khách hàng tiềm năng. Mục tiêu trở thành Trưởng nhóm phát triển kinh doanh trong 2 năm tới.",
  skills: ["B2B Sales", "Đàm phán thương mại", "Phân tích thị trường", "CRM Salesforce"],
  experience: [
    {
      role: "Business Development Executive",
      company: "Công ty TNHH ABC",
      duration: "03/2023 - 08/2023",
      description: [
        "Thu thập, phân tích thông tin thị trường để phát triển chiến lược kinh doanh, đóng góp vào mức tăng trưởng 18% thị phần năm 2023.",
        "Mở rộng và duy trì hơn 50 khách hàng doanh nghiệp lớn trong ngành công nghệ.",
        "Chủ động tìm kiếm các cơ hội bán hàng thông qua sự kiện, hội thảo, mạng xã hội.",
      ],
    },
    {
      role: "Nhân viên Kinh doanh",
      company: "Công ty Cổ phần XYZ",
      duration: "06/2021 - 02/2023",
      description: [
        "Tìm kiếm, tiếp cận đối tác khách hàng tiềm năng qua các kênh trực tiếp và telesales.",
        "Hoàn thành 120% KPI doanh thu liên tục 3 quý.",
      ],
    },
  ],
  education: [
    {
      degree: "Chuyên ngành Quản trị Kinh doanh (GPA: 3.4/4.0)",
      institution: "Trường Đại học Ngoại Thương",
      year: "2016 - 2020",
    },
  ],
  certifications: ["B2B Sales Professional Master", "TOEIC 850"],
  languages: ["Tiếng Việt (Bản ngữ)", "Tiếng Anh (Thành thạo)"],
};

const DEMO_TRANG: CV["extractedData"] = {
  fullName: "Nguyễn Minh Trang",
  title: "Audit Intern",
  avatar: "https://images.unsplash.com/photo-1580489944761-15a19d654956?w=300&auto=format&fit=crop&q=80",
  email: "trang.nguyen@jobmatch.ai",
  phone: "0943 562 612",
  location: "Thanh Xuân, Hà Nội",
  summary:
    "Là sinh viên năm 4 chuyên ngành Kế toán - Kiểm toán, tôi mong muốn áp dụng kiến thức học thuật vào môi trường thực tế, phát triển kỹ năng làm việc nhóm và đóng góp tích cực cho công ty. Mục tiêu đạt chứng chỉ ACCA trong 2 năm tới.",
  skills: ["Phân tích Báo cáo tài chính", "Excel / VBA nâng cao", "MISA / FAST Software", "Tiếng Anh IELTS 7.0"],
  experience: [
    {
      role: "Thực tập sinh Kiểm toán",
      company: "Phòng Kế toán - Công ty Cổ phần VinaTech",
      duration: "2024 - Nay",
      description: [
        "Hỗ trợ kiểm tra chứng từ, rà soát sổ sách kế toán thuế hàng quý.",
        "Thực hiện đối chiếu số dư ngân hàng và kiểm kê tài sản cố định.",
      ],
    },
  ],
  education: [
    {
      degree: "Chuyên ngành Kế toán & Kiểm toán Quốc tế (GPA: 3.6/4.0)",
      institution: "Đại học Ngoại Thương Hà Nội",
      year: "2021 - 2025",
    },
  ],
  certifications: ["ACCA Foundation in Accountancy", "IELTS 7.0"],
  languages: ["Tiếng Việt (Bản ngữ)", "Tiếng Anh (IELTS 7.0)"],
};

const DEMO_NHU: CV["extractedData"] = {
  fullName: "Nguyễn Quỳnh Như",
  title: "Quản lý nhà hàng",
  avatar: "https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?w=300&auto=format&fit=crop&q=80",
  email: "quynhnhu@jobmatch.ai",
  phone: "0978 123 456",
  location: "Cầu Giấy, Hà Nội",
  summary:
    "Quản lý nhà hàng với hơn 5 năm kinh nghiệm trong ngành F&B. Có kỹ năng lãnh đạo đội ngũ hơn 30 nhân sự, tối ưu chi phí vận hành và phát triển dịch vụ khách hàng xuất sắc.",
  skills: ["Quản lý vận hành F&B", "Kiểm soát chi phí (Cost Control)", "Đào tạo nhân viên", "Dịch vụ khách hàng"],
  experience: [
    {
      role: "Quản lý ca / Store Manager",
      company: "Nhà hàng Golden Gate Group",
      duration: "05/2022 - Hiện tại",
      description: [
        "Chịu trách nhiệm toàn bộ vận hành ca làm việc, quản lý kho nguyên liệu và kiểm soát chi phí thực phẩm.",
        "Đào tạo và giám sát tác phong hơn 25 nhân viên phục vụ và bếp.",
        "Duy trì điểm đánh giá dịch vụ khách hàng đạt 4.8/5.0 sao.",
      ],
    },
    {
      role: "Trợ lý Quản lý cửa hàng",
      company: "Chuỗi Cà phê Highlands Coffee",
      duration: "01/2020 - 04/2022",
      description: [
        "Quản lý thu ngân, kiểm quỹ tiền mặt và báo cáo doanh thu hàng ngày.",
        "Hỗ trợ xử lý phản hồi của khách hàng và duy trì vệ sinh an toàn thực phẩm.",
      ],
    },
  ],
  education: [
    {
      degree: "Quản trị Khách sạn & Du lịch",
      institution: "Đại học Thương Mại",
      year: "2017 - 2021",
    },
  ],
  certifications: ["Hospitality Management Professional", "An toàn vệ sinh thực phẩm"],
  languages: ["Tiếng Việt", "Tiếng Anh giao tiếp"],
};

const DEMO_LONG: CV["extractedData"] = {
  fullName: "Vũ Hoàng Long",
  title: "Data Analyst & Business Intelligence",
  email: "hoanglong.vu@jobmatch.ai",
  phone: "0912 345 678",
  location: "Cầu Giấy, Hà Nội",
  summary:
    "Chuyên viên Phân tích Dữ liệu với hơn 3 năm kinh nghiệm làm việc với SQL, Python, Power BI và Tableau. Có khả năng xây dựng Data Pipeline, trích xuất insight từ dữ liệu lớn để tối ưu hóa quyết định kinh doanh.",
  skills: ["SQL / PostgreSQL", "Python (Pandas, NumPy)", "Power BI / Tableau", "Data Modeling", "A/B Testing"],
  experience: [
    {
      role: "Senior Data Analyst",
      company: "Tập đoàn VNPAY",
      duration: "08/2022 - Hiện tại",
      description: [
        "Thiết kế và duy trì 15+ dashboard BI phục vụ theo dõi doanh thu và hành vi thanh toán thời gian thực.",
        "Phân tích phễu chuyển đổi, đề xuất giải pháp giúp tăng 18% tỉ lệ kích hoạt ví người dùng mới.",
      ],
    },
    {
      role: "Junior Data Analyst",
      company: "Shopee Vietnam",
      duration: "06/2021 - 07/2022",
      description: [
        "Viết truy vấn SQL phức tạp để trích xuất dữ liệu giao dịch hàng triệu đơn hàng mỗi ngày.",
        "Phối hợp với đội ngũ Marketing tối ưu chi phí thu hút khách hàng (CAC).",
      ],
    },
  ],
  education: [
    {
      degree: "Cử nhân Hệ thống Thông tin Quản lý",
      institution: "Đại học Kinh tế Quốc dân (NEU)",
      year: "2017 - 2021",
    },
  ],
  certifications: ["Google Data Analytics Professional Certificate", "Power BI Data Analyst Associate"],
  languages: ["Tiếng Việt (Bản ngữ)", "Tiếng Anh (TOEIC 850)"],
};

const DEMO_NOVORESUME: CV["extractedData"] = {
  fullName: "Phạm Hải Đăng",
  title: "Tech Lead & Fullstack Engineer",
  avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=300&auto=format&fit=crop&q=80",
  email: "haidang.pham@novoresume.com",
  phone: "0908 765 432",
  location: "Quận 1, TP. Hồ Chí Minh",
  website: "github.com/haidang-dev",
  summary:
    "Kỹ sư Phần mềm & Trưởng nhóm Kỹ thuật với 6+ năm kinh nghiệm kiến trúc hệ thống phân tán, xử lý tải cao và phát triển ứng dụng Microservices. Đã dẫn dắt đội ngũ 12 kỹ sư chuyển đổi hạ tầng đám mây thành công.",
  skills: ["React / Next.js", "Node.js / Go", "PostgreSQL / Redis", "Docker & Kubernetes", "AWS Cloud", "System Architecture"],
  experience: [
    {
      role: "Tech Lead / Principal Engineer",
      company: "VNG Corporation",
      duration: "2022 - Hiện tại",
      description: [
        "Chịu trách nhiệm kiến trúc kỹ thuật hệ thống thanh toán phục vụ hơn 8 triệu người dùng hoạt động hàng tháng.",
        "Giảm 42% độ trễ API thông qua caching Redis nhiều lớp và tối ưu hóa truy vấn cơ sở dữ liệu.",
      ],
    },
    {
      role: "Senior Fullstack Developer",
      company: "FPT Software",
      duration: "2019 - 2022",
      description: [
        "Phát triển nền tảng ERP cho khách hàng Nhật Bản với React và Spring Boot.",
        "Đào tạo và kèm cặp 8 kỹ sư trẻ đạt chuẩn năng lực dự án quốc tế.",
      ],
    },
  ],
  education: [
    {
      degree: "Kỹ sư Khoa học Máy tính (GPA: 3.7/4.0)",
      institution: "Đại học Bách Khoa TP.HCM",
      year: "2015 - 2019",
    },
  ],
  certifications: ["AWS Certified Solutions Architect", "CKA - Certified Kubernetes Administrator"],
  languages: ["Tiếng Việt (Bản ngữ)", "Tiếng Anh (IELTS 7.5)"],
};

const DEMO_ZETY: CV["extractedData"] = {
  fullName: "Hoàng Thảo My",
  title: "Brand Marketing Lead & Growth",
  avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=300&auto=format&fit=crop&q=80",
  email: "thaomy.hoang@zety.com",
  phone: "0918 223 344",
  location: "Quận 3, TP. Hồ Chí Minh",
  summary:
    "Chuyên gia Tiếp thị Thương hiệu với hơn 5 năm kinh nghiệm dẫn dắt các chiến dịch 360 độ từ định vị, truyền thông tích hợp đến tăng trưởng doanh số. Am hiểu sâu sắc thị trường tiêu dùng nhanh và TMĐT.",
  skills: ["Brand Strategy", "Integrated Marketing (IMC)", "KOL & Influencer Strategy", "Performance Ads", "Budgeting", "Data Analysis"],
  experience: [
    {
      role: "Assistant Brand Manager",
      company: "Unilever Vietnam",
      duration: "03/2022 - Hiện tại",
      description: [
        "Quản lý nhãn hàng chăm sóc cá nhân với ngân sách tiếp thị trên 15 tỷ VNĐ/năm.",
        "Chiến dịch Tết 2024 đạt Top 3 Viral Campaign trên social media, tăng 28% doanh số mùa vụ.",
      ],
    },
    {
      role: "Senior Brand Executive",
      company: "Masan Consumer Holdings",
      duration: "06/2019 - 02/2022",
      description: [
        "Triển khai hoạt động Trade Marketing tại hơn 3,000 điểm bán lẻ trên toàn quốc.",
        "Phối hợp với agency sáng tạo xây dựng TVC và chuỗi nội dung viral trên YouTube & TikTok.",
      ],
    },
  ],
  education: [
    {
      degree: "Cử nhân Quản trị Marketing Quốc tế",
      institution: "Đại học Kinh tế TP.HCM (UEH)",
      year: "2015 - 2019",
    },
  ],
  certifications: ["Professional Marketer Certified (CIM)", "Meta Certified Media Planning Professional"],
  languages: ["Tiếng Việt (Bản ngữ)", "Tiếng Anh (IELTS 7.0)"],
};

const DEMO_VIETNAMWORKS: CV["extractedData"] = {
  fullName: "Trần Anh Khoa",
  title: "Head of Operations & Supply Chain",
  avatar: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=300&auto=format&fit=crop&q=80",
  email: "anhkhoa.tran@navigos.vn",
  phone: "0933 889 900",
  location: "Hải Châu, Đà Nẵng",
  summary:
    "Nhà quản lý vận hành cao cấp với 8+ năm kinh nghiệm tái cấu trúc quy trình, tự động hóa kho bãi và tối ưu hóa chuỗi cung ứng logistics. Tiết kiệm 15 tỷ VNĐ chi phí vận hành cho các tập đoàn bán lẻ hàng đầu.",
  skills: ["Supply Chain Optimization", "P&L Management", "Warehouse Automation", "Vendor Negotiation", "Lean Six Sigma", "ERP SAP S/4HANA"],
  experience: [
    {
      role: "Operations Director",
      company: "Shopee Express Vietnam",
      duration: "2021 - Hiện tại",
      description: [
        "Chỉ đạo mạng lưới 45 trung tâm phân loại hàng hóa khu vực miền Trung và miền Nam.",
        "Ứng dụng thuật toán tối ưu tuyến đường giao hàng giúp giảm thời gian giao trung bình từ 32h xuống 21h.",
      ],
    },
    {
      role: "Supply Chain Manager",
      company: "VinCommerce (WinCommerce)",
      duration: "2017 - 2021",
      description: [
        "Quản lý quy trình cung ứng hàng hóa cho hơn 2,500 siêu thị WinMart và WinMart+.",
        "Duy trì tỉ lệ hàng sẵn có trên kệ (On-shelf Availability) luôn trên 98.5%.",
      ],
    },
  ],
  education: [
    {
      degree: "Thạc sĩ Quản trị Chuỗi cung ứng & Logistics",
      institution: "Đại học Quốc gia Singapore (NUS)",
      year: "2015 - 2017",
    },
  ],
  certifications: ["Lean Six Sigma Black Belt (CSSBB)", "CSCP - Certified Supply Chain Professional"],
  languages: ["Tiếng Việt", "Tiếng Anh (Lưu loát)", "Tiếng Trung (HSK 4)"],
};

const DEMO_CAKERESUME: CV["extractedData"] = {
  fullName: "Ngô Quốc Huy",
  title: "Senior Product Manager",
  avatar: "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=300&auto=format&fit=crop&q=80",
  email: "quochuy.ngo@cakeresume.com",
  phone: "0965 112 233",
  location: "Thủ Đức, TP. Hồ Chí Minh",
  website: "quochuy.fyi",
  summary:
    "Product Manager hướng dữ liệu và lấy trải nghiệm người dùng làm trọng tâm. Có kinh nghiệm Ứng dụng AI/GenAI vào các sản phẩm Fintech và SaaS đạt hơn 2 triệu lượt tải và 4.8 sao trên Store.",
  skills: ["Product Strategy & Roadmap", "AI Integration", "User Story Mapping", "A/B Testing", "Mixpanel / PostHog", "Figma Prototyping"],
  experience: [
    {
      role: "Senior Product Manager",
      company: "MoMo (M-Service)",
      duration: "2022 - Hiện tại",
      description: [
        "Chủ trì phát triển tính năng Tiết kiệm & Đầu tư thông minh tích hợp AI gợi ý tài chính.",
        "Tăng 34% chỉ số giữ chân người dùng (Retention Rate Day 30) sau khi tối ưu luồng onboarding.",
      ],
    },
    {
      role: "Product Owner",
      company: "Tiki Corporation",
      duration: "2019 - 2022",
      description: [
        "Phụ trách nhóm thanh toán và checkout, tối ưu tỉ lệ bỏ giỏ hàng (Cart Abandonment) giảm 18%.",
        "Làm việc trực tiếp với đội ngũ 15 kỹ sư, thiết kế và QA theo quy trình Scrum 2 tuần/sprint.",
      ],
    },
  ],
  education: [
    {
      degree: "Cử nhân Khoa học Máy tính & Quản trị Kinh doanh",
      institution: "Đại học RMIT Việt Nam",
      year: "2015 - 2019",
    },
  ],
  certifications: ["Certified Scrum Product Owner (CSPO)", "Reforge Product Strategy Certificate"],
  languages: ["Tiếng Việt", "Tiếng Anh (IELTS 8.0)"],
};

const DEMO_CANVA: CV["extractedData"] = {
  fullName: "Võ Mai Chi",
  title: "Creative Art Director & Visual Storyteller",
  avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&auto=format&fit=crop&q=80",
  email: "maichi.vo@canva.design",
  phone: "0944 556 677",
  location: "Hoàn Kiếm, Hà Nội",
  website: "behance.net/maichivo",
  summary:
    "Giám đốc Nghệ thuật với tư duy thị giác độc bản và khả năng biến ý tưởng trừu tượng thành trải nghiệm thương hiệu đáng nhớ. Từng nhận giải thưởng Vietnam Young Lions hạng mục Design.",
  skills: ["Art Direction", "Brand Identity", "Editorial Design", "Typography", "Adobe Creative Suite", "Figma / 3D Blender"],
  experience: [
    {
      role: "Creative Art Director",
      company: "Dentsu Redder",
      duration: "2021 - Hiện tại",
      description: [
        "Chỉ đạo nghệ thuật cho các chiến dịch nhận diện thương hiệu của Vinamilk, Biti's Hunter và Grab.",
        "Dẫn dắt đội ngũ 8 designer & copywriter, thiết kế bộ nhận diện thương hiệu đoạt giải thưởng sáng tạo.",
      ],
    },
    {
      role: "Senior Graphic Designer",
      company: "Ogilvy Vietnam",
      duration: "2018 - 2021",
      description: [
        "Thiết kế Key Visual, bao bì sản phẩm và ấn phẩm truyền thông số cho các nhãn hàng quốc tế.",
      ],
    },
  ],
  education: [
    {
      degree: "Cử nhân Thiết kế Đồ họa & Truyền thông Thị giác",
      institution: "Đại học Mỹ thuật Công nghiệp Hà Nội",
      year: "2014 - 2018",
    },
  ],
  certifications: ["Vietnam Young Lions Silver Winner", "UX/UI Design Specialization (CalArts)"],
  languages: ["Tiếng Việt", "Tiếng Anh (Thành thạo)"],
};

const DEMO_TOPCV_DYNAMIC: CV["extractedData"] = {
  fullName: "Lê Hoàng Phúc",
  title: "Digital Marketing & Social Growth Specialist",
  avatar: "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=300&auto=format&fit=crop&q=80",
  email: "hoangphuc.le@jobmatch.ai",
  phone: "0981 334 455",
  location: "Đống Đa, Hà Nội",
  summary:
    "Sinh viên năng động tốt nghiệp loại Giỏi, sở hữu kênh TikTok 150k followers về xu hướng công nghệ. Đam mê tiếp thị số, sáng tạo nội dung đa nền tảng và nắm bắt nhanh xu hướng Gen Z.",
  skills: ["TikTok Ads & Reels", "Content Marketing", "CapCut / Adobe Premiere", "SEO Content", "Canva Pro", "Community Management"],
  experience: [
    {
      role: "Junior Growth Marketer",
      company: "Công ty Truyền thông V-Media",
      duration: "2023 - Hiện tại",
      description: [
        "Sản xuất hơn 40 video ngắn triệu views trên TikTok, kéo về 25,000 khách hàng tiềm năng cho nhãn hàng.",
        "Quản trị fanpage cộng đồng 300,000 thành viên, tỉ lệ tương tác tự nhiên tăng trưởng 45%.",
      ],
    },
    {
      role: "Thực tập sinh Marketing",
      company: "Agency X-Digital",
      duration: "2022 - 2023",
      description: [
        "Hỗ trợ lên kế hoạch nội dung tuần, viết bài chuẩn SEO và theo dõi số liệu phân tích Meta Business.",
      ],
    },
  ],
  education: [
    {
      degree: "Cử nhân Marketing & Truyền thông Đa phương tiện (GPA: 3.65/4.0)",
      institution: "Học viện Báo chí và Tuyên truyền",
      year: "2020 - 2024",
    },
  ],
  certifications: ["Google Digital Garage Marketing", "HubSpot Inbound Marketing Certified"],
  languages: ["Tiếng Việt (Bản ngữ)", "Tiếng Anh (IELTS 6.5)"],
};

const DEMO_STANFORD: CV["extractedData"] = {
  fullName: "Bùi Tuấn Kiệt",
  title: "Senior Investment Analyst & Corporate Valuation",
  avatar: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=300&auto=format&fit=crop&q=80",
  email: "tuankiet.bui@stanford.alumni",
  phone: "0915 667 788",
  location: "Quận 1, TP. Hồ Chí Minh",
  website: "linkedin.com/in/tuankiet-finance",
  summary:
    "Chuyên viên Phân tích Đầu tư tài chính với nền tảng định lượng vững chắc. Đã tham gia thẩm định và thực hiện giao dịch M&A với tổng giá trị hơn 120 triệu USD trong lĩnh vực năng lượng tái tạo và công nghệ.",
  skills: ["Financial Modeling (DCF/LBO)", "M&A Due Diligence", "Corporate Valuation", "Capital IQ / Bloomberg", "Equity Research", "Python for Finance"],
  experience: [
    {
      role: "Senior Investment Analyst",
      company: "SSI Securities Corporation",
      duration: "2021 - Hiện tại",
      description: [
        "Xây dựng mô hình tài chính định giá phức tạp cho các thương vụ niêm yết (IPO) và phát hành trái phiếu.",
        "Soạn thảo báo cáo phân tích ngành bán lẻ và năng lượng phục vụ hơn 50 quỹ đầu tư tổ chức trong nước và quốc tế.",
      ],
    },
    {
      role: "Corporate Finance Associate",
      company: "KPMG Vietnam",
      duration: "2018 - 2021",
      description: [
        "Thực hiện rà soát đặc biệt về tài chính (Financial Due Diligence) cho các quỹ Private Equity.",
      ],
    },
  ],
  education: [
    {
      degree: "Cử nhân Tài chính & Ngân hàng Quốc tế (Thủ khoa tốt nghiệp)",
      institution: "Đại học Ngoại Thương Hà Nội (FTU)",
      year: "2014 - 2018",
    },
  ],
  certifications: ["CFA Charterholder (Level 3 Passed)", "Financial Modeling & Valuation Analyst (FMVA)"],
  languages: ["Tiếng Việt (Bản ngữ)", "Tiếng Anh (IELTS 8.0)"],
};

const DEMO_ENHANCV: CV["extractedData"] = {
  fullName: "Đặng Phương Linh",
  title: "HR Business Partner (HRBP) & Culture Lead",
  avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=300&auto=format&fit=crop&q=80",
  email: "phuonglinh.dang@enhancv.com",
  phone: "0972 998 877",
  location: "Cầu Giấy, Hà Nội",
  summary:
    "Đối tác Nhân sự Chiến lược (HRBP) với 6+ năm kinh nghiệm đồng hành cùng ban điều hành xây dựng văn hóa doanh nghiệp minh bạch, triển khai hệ thống OKRs và thu hút nhân tài công nghệ cấp cao.",
  skills: ["HR Strategic Partnering", "OKRs / KPIs Implementation", "Talent Acquisition", "Employee Engagement", "Leadership Coaching", "Labor Law"],
  experience: [
    {
      role: "Senior HR Business Partner",
      company: "FPT Software",
      duration: "2021 - Hiện tại",
      description: [
        "Đồng hành cùng 3 đơn vị kinh doanh với quy mô 450 kỹ sư phần mềm, giảm 15% tỉ lệ nghỉ việc tự nguyện.",
        "Thiết kế chương trình phát triển năng lực lãnh đạo trẻ (Young Leadership Track) cho công ty.",
      ],
    },
    {
      role: "Talent Acquisition Lead",
      company: "Viettel Group",
      duration: "2018 - 2021",
      description: [
        "Xây dựng thương hiệu nhà tuyển dụng trên LinkedIn, tuyển dụng thành công hơn 120 vị trí Senior & Manager.",
      ],
    },
  ],
  education: [
    {
      degree: "Cử nhân Quản trị Nhân lực",
      institution: "Đại học Kinh tế Quốc dân (NEU)",
      year: "2014 - 2018",
    },
  ],
  certifications: ["SHRM Senior Certified Professional (SHRM-SCP)", "Certified Agile HR Practitioner"],
  languages: ["Tiếng Việt", "Tiếng Anh (IELTS 7.5)"],
};

const DEFAULT_DEMO_CV: CV["extractedData"] = {
  fullName: "Nguyễn Văn A",
  title: "Kỹ sư Kỹ thuật Phần mềm (React / Next.js / AI)",
  email: "candidate@jobmatch.ai",
  phone: "+84 912 345 678",
  location: "TP. Hồ Chí Minh, Việt Nam",
  website: "https://portfolio.me",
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
      role: "Frontend Developer",
      company: "Digital Solutions Corp",
      duration: "06/2024 - Hiện tại",
      description: [
        "Phát triển giao diện web dashboard ứng dụng Next.js và Tailwind CSS.",
        "Tối ưu Core Web Vitals, giảm thời gian tải trang từ 2.4s xuống 1.1s.",
        "Tích hợp API gợi ý việc làm thông minh và tối ưu trải nghiệm người dùng.",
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
      institution: "Đại học Công nghệ Thông tin",
      year: "2020 - 2024",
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

const TEMPLATE_OPTIONS: TemplateOption[] = [
  {
    id: "simple-dung",
    name: "Mẫu CV Đơn giản 01 - Tiêu Chuẩn",
    styleTitle: "Tiêu chuẩn (Kinh doanh)",
    tags: ["ATS", "Đơn giản", "Chuyên nghiệp"],
    colorPalette: [
      { name: "Obsidian Black", hex: "#18181b" },
      { name: "Executive Navy", hex: "#1e3a8a" },
      { name: "Classic Slate", hex: "#475569" },
      { name: "Emerald Standard", hex: "#00b14f" },
      { name: "Crimson Red", hex: "#dc2626" },
    ],
    candidateName: "Nguyễn Hoàng Nam",
    roleName: "Business Development Executive",
    category: "simple",
    styles: ["simple", "ats"],
    tag: "Đơn giản • Dễ đọc",
    badge: "Chuẩn JobMatch",
    icon: "📄",
    description: "Tuyển chọn thiết kế tinh giản chuẩn 2026, tối ưu tính dễ đọc và phân tách đề mục rõ ràng.",
    recommendedFor: "Kinh doanh, Sales, Văn phòng, Hành chính",
    highlights: ["Bố cục 1 cột tối ưu", "Thông tin liên hệ trực quan", "Thang đo thành tựu rõ ràng"],
    demoData: DEMO_DUNG,
  },
  {
    id: "simple-trang",
    name: "Mẫu CV Đơn giản 02 - Tinh Tế",
    styleTitle: "Tiêu chuẩn (ít kinh nghiệm)",
    tags: ["ATS", "Đơn giản", "Chuyên nghiệp"],
    colorPalette: [
      { name: "Obsidian Black", hex: "#18181b" },
      { name: "Executive Navy", hex: "#1e3a8a" },
      { name: "Classic Charcoal", hex: "#334155" },
      { name: "Emerald Standard", hex: "#00b14f" },
      { name: "Bordeaux Ruby", hex: "#9f1239" },
    ],
    candidateName: "Nguyễn Minh Trang",
    roleName: "Audit Intern",
    category: "simple",
    styles: ["simple", "ats"],
    tag: "Đơn giản • Tinh tế",
    badge: "Sinh viên & Fresher",
    icon: "✨",
    description: "Bố cục căn giữa trang nhã, làm nổi bật mục tiêu nghề nghiệp, học vấn và hoạt động ngoại khóa.",
    recommendedFor: "Sinh viên mới ra trường, Thực tập sinh, Kế toán, Kiểm toán",
    highlights: ["Avatar tròn thanh lịch", "Nổi bật hoạt động ngoại khóa", "Phù hợp hồ sơ chưa nhiều kinh nghiệm"],
    demoData: DEMO_TRANG,
  },
  {
    id: "professional-nhu",
    name: "Mẫu CV Chuyên nghiệp - Quản Lý",
    styleTitle: "Thanh lịch",
    tags: ["ATS", "Đơn giản", "Hiện đại"],
    colorPalette: [
      { name: "Đen Obsidian", hex: "#18181b" },
      { name: "Xanh Indigo", hex: "#4f658d" },
      { name: "Đỏ Ruby", hex: "#b91c1c" },
      { name: "Xanh Rêu", hex: "#4b7a5a" },
    ],
    candidateName: "Nguyễn Quỳnh Như",
    roleName: "Quản lý nhà hàng",
    category: "professional",
    styles: ["professional", "simple"],
    tag: "Chuyên nghiệp • Quản lý",
    badge: "Được dùng nhiều nhất",
    icon: "🏆",
    description: "Cột đôi với vệt màu phân cách sang trọng, làm nổi bật quá trình công tác và năng lực lãnh đạo.",
    recommendedFor: "Quản lý nhà hàng, Khách sạn, Bán lẻ, Giám sát vận hành",
    highlights: ["Phân tách học vấn & chứng chỉ", "Cột kinh nghiệm chi tiết", "Điểm nhấn màu thanh lịch"],
    demoData: DEMO_NHU,
  },
  {
    id: "it-modern",
    name: "Mẫu CV Hiện đại IT & Tech",
    styleTitle: "Hiện đại IT & Tech",
    tags: ["Hiện đại", "Công nghệ", "Chuyên nghiệp"],
    candidateName: "Nguyễn Văn A",
    roleName: "Kỹ sư Kỹ thuật Phần mềm",
    category: "modern",
    styles: ["modern", "professional"],
    tag: "Hiện đại • Công nghệ",
    badge: "Phổ biến IT",
    icon: "💻",
    description: "Bố cục 2 cột cân xứng với thanh kỹ năng chuyên sâu và mục dự án công nghệ nổi bật.",
    recommendedFor: "Frontend, Backend, Fullstack, AI, DevOps",
    highlights: ["Hiển thị thanh kỹ năng trực quan", "Khu vực Dự án công nghệ độc lập", "Tối ưu hóa từ khóa kỹ thuật"],
    demoData: DEFAULT_DEMO_CV,
  },
  {
    id: "executive",
    name: "Mẫu CV Doanh nghiệp Lãnh đạo",
    styleTitle: "Doanh nghiệp & Lãnh đạo",
    tags: ["Chuyên nghiệp", "Lãnh đạo", "Executive"],
    candidateName: "Trần Bảo Nam",
    roleName: "Giám đốc Phát triển Dự án",
    category: "professional",
    styles: ["professional"],
    tag: "Lãnh đạo • Quản lý",
    badge: "Chuyên gia",
    icon: "👔",
    description: "Phong cách chuẩn mực cổ điển, đường nét sắc sảo, tôn vinh kinh nghiệm công tác và thành tích quản lý.",
    recommendedFor: "Project Manager, Quản lý cấp cao, Tài chính, Ngân hàng",
    highlights: ["Phông chữ Serif trang trọng", "Tập trung đo lường thành tựu kinh doanh", "Bố cục lãnh đạo uy tín"],
    demoData: DEFAULT_DEMO_CV,
  },
  {
    id: "creative",
    name: "Mẫu CV Ấn tượng Sáng tạo",
    styleTitle: "Ấn tượng & Sáng tạo",
    tags: ["Ấn tượng", "Sáng tạo", "Portfolio"],
    candidateName: "Đỗ Thùy Linh",
    roleName: "Senior UI/UX Designer",
    category: "impressive",
    styles: ["impressive", "modern"],
    tag: "Ấn tượng • Sáng tạo",
    badge: "Thị giác ấn tượng",
    icon: "🎨",
    description: "Phối màu cá tính, làm nổi bật Portfolio sản phẩm và năng lực tư duy thẩm mỹ thị giác.",
    recommendedFor: "UI/UX Designer, Graphic Design, Marketing Sáng tạo",
    highlights: ["Phong cách hiện đại phóng khoáng", "Nổi bật portfolio & sản phẩm", "Điểm nhấn thị giác cá tính"],
    demoData: DEFAULT_DEMO_CV,
  },
  {
    id: "harvard-ats",
    name: "Mẫu CV Harvard Chuẩn ATS",
    styleTitle: "Harvard Chuẩn ATS",
    tags: ["ATS", "Harvard", "Quốc tế"],
    candidateName: "Vũ Hoàng Long",
    roleName: "Chuyên viên Phân tích Dữ liệu",
    category: "harvard",
    styles: ["harvard", "ats", "simple"],
    tag: "Chuẩn ATS Quốc Tế",
    badge: "Tỉ lệ đậu cao",
    icon: "🏛️",
    description: "Thiết kế tinh giản chuẩn mực Harvard Business School, tối ưu 100% cho bot lọc hồ sơ tự động.",
    recommendedFor: "Ứng tuyển tập đoàn đa quốc gia, Du học, Fresher",
    highlights: ["Tương thích 100% phần mềm ATS", "Bố cục 1 cột kinh điển", "Tối đa hóa từ khóa chuyên môn"],
    demoData: DEMO_LONG,
  },
  {
    id: "novoresume-compact",
    name: "Mẫu CV Novorésumé Chuẩn Quốc Tế",
    styleTitle: "Novorésumé Hiện Đại",
    tags: ["Novorésumé", "Quốc tế", "2 Cột"],
    colorPalette: [
      { name: "Obsidian Black", hex: "#18181b" },
      { name: "Ocean Blue", hex: "#0284c7" },
      { name: "Slate Dark", hex: "#334155" },
      { name: "Emerald Pro", hex: "#00b14f" },
      { name: "Violet", hex: "#7c3aed" },
    ],
    candidateName: "Phạm Hải Đăng",
    roleName: "Tech Lead & Fullstack Engineer",
    category: "modern",
    styles: ["modern", "professional", "ats", "simple"],
    tag: "Chuẩn Quốc Tế • 2 Cột",
    badge: "Chuẩn Novorésumé",
    icon: "🌐",
    description: "Lấy cảm hứng từ nền tảng Novorésumé Đan Mạch, bố cục 2 cột cân đối 35/65 với thanh đo kỹ năng chuyên môn.",
    recommendedFor: "Kỹ sư phần mềm, Công ty Đa quốc gia, Tech Lead",
    highlights: ["Sidebar kỹ năng đánh giá trực quan", "Chuẩn mực tuyển dụng Châu Âu", "Tối ưu hóa không gian A4"],
    demoData: DEMO_NOVORESUME,
  },
  {
    id: "zety-cascade",
    name: "Mẫu CV Zety Cascade Sang Trọng",
    styleTitle: "Zety Sang Trọng (Cascade)",
    tags: ["Zety", "Sang trọng", "Timeline"],
    colorPalette: [
      { name: "Executive Navy", hex: "#1e3a8a" },
      { name: "Burgundy Red", hex: "#991b1b" },
      { name: "Forest Green", hex: "#166534" },
      { name: "Anthracite", hex: "#1e293b" },
    ],
    candidateName: "Hoàng Thảo My",
    roleName: "Brand Marketing Lead & Growth",
    category: "professional",
    styles: ["professional", "modern", "simple"],
    tag: "Zety Sang Trọng • Timeline",
    badge: "Top Toàn Cầu",
    icon: "⭐",
    description: "Cảm hứng từ mẫu Cascade trứ danh của Zety với thanh bên màu nhấn tương phản cao và dòng thời gian công tác chi tiết.",
    recommendedFor: "Brand Marketing, Sales B2B, Quan hệ công chúng, Quản lý",
    highlights: ["Cột bên tương phản cao", "Thanh đo tiến độ kỹ năng", "Dòng thời gian sự nghiệp nổi bật"],
    demoData: DEMO_ZETY,
  },
  {
    id: "vietnamworks-senior",
    name: "Mẫu CV VietnamWorks Chuyên Gia",
    styleTitle: "VietnamWorks Chuyên Gia",
    tags: ["VietnamWorks", "Senior", "Thành tựu"],
    colorPalette: [
      { name: "Corporate Slate", hex: "#0f172a" },
      { name: "Deep Navy", hex: "#1e3a8a" },
      { name: "Ruby", hex: "#b91c1c" },
      { name: "Emerald", hex: "#00b14f" },
    ],
    candidateName: "Trần Anh Khoa",
    roleName: "Head of Operations & Supply Chain",
    category: "professional",
    styles: ["professional", "simple"],
    tag: "Chuyên Gia • KPI Cao Cấp",
    badge: "Navigos Search",
    icon: "💼",
    description: "Mẫu hồ sơ chuẩn mực dành cho chuyên viên cấp cao và lãnh đạo theo khuyến nghị của VietnamWorks & Navigos Group.",
    recommendedFor: "Giám đốc vận hành, Trưởng phòng, Quản lý cấp cao, Logistics",
    highlights: ["Khung số liệu KPI & Thành tựu nổi bật", "Định vị cấp bậc lãnh đạo", "Bố cục doanh nghiệp chuẩn mực"],
    demoData: DEMO_VIETNAMWORKS,
  },
  {
    id: "cakeresume-product",
    name: "Mẫu CV CakeResume Product & Tech",
    styleTitle: "CakeResume Product & Tech",
    tags: ["CakeResume", "Sản phẩm", "Tech"],
    colorPalette: [
      { name: "Tech Blue", hex: "#2563eb" },
      { name: "Cyber Teal", hex: "#0d9488" },
      { name: "Indigo", hex: "#4f46e5" },
      { name: "Dark Carbon", hex: "#18181b" },
    ],
    candidateName: "Ngô Quốc Huy",
    roleName: "Senior Product Manager",
    category: "modern",
    styles: ["modern", "simple", "ats"],
    tag: "Dạng Thẻ Module • Tech",
    badge: "CakeResume Style",
    icon: "🍰",
    description: "Thiết kế thẻ module độc đáo từ CakeResume, phân tách rõ ràng tech stack và dự án công nghệ thực chiến.",
    recommendedFor: "Product Manager, Product Owner, UI/UX, Fullstack Dev",
    highlights: ["Thẻ module khối hộp hiện đại", "Huy hiệu kỹ năng & công nghệ", "Tập trung sản phẩm & tác động"],
    demoData: DEMO_CAKERESUME,
  },
  {
    id: "canva-editorial",
    name: "Mẫu CV Canva Sáng Tạo & Editorial",
    styleTitle: "Canva Sáng Tạo & Editorial",
    tags: ["Canva", "Nghệ thuật", "Editorial"],
    colorPalette: [
      { name: "Purple Chic", hex: "#7c3aed" },
      { name: "Rose Gold", hex: "#e11d48" },
      { name: "Warm Amber", hex: "#d97706" },
      { name: "Sage Green", hex: "#059669" },
    ],
    candidateName: "Võ Mai Chi",
    roleName: "Creative Art Director",
    category: "impressive",
    styles: ["impressive", "modern"],
    tag: "Canva Editorial • Tạp Chí",
    badge: "Thẩm mỹ cao",
    icon: "✨",
    description: "Phong cách tạp chí thời thượng từ thư viện thiết kế Canva, phông chữ có chân sang trọng dành riêng cho khối ngành sáng tạo.",
    recommendedFor: "Art Director, Brand Designer, Content Creator, Fashion",
    highlights: ["Phông chữ Serif nghệ thuật", "Khung châm ngôn sáng tạo", "Tỉ lệ thị giác thẩm mỹ tinh tế"],
    demoData: DEMO_CANVA,
  },
  {
    id: "topcv-dynamic",
    name: "Mẫu CV Năng Động (Fresher)",
    styleTitle: "Năng Động (Fresher)",
    tags: ["JobMatch", "Năng động", "Gen Z"],
    colorPalette: [
      { name: "Obsidian Black", hex: "#18181b" },
      { name: "Vibrant Orange", hex: "#ea580c" },
      { name: "Emerald", hex: "#00b14f" },
      { name: "Sky Blue", hex: "#0284c7" },
    ],
    candidateName: "Lê Hoàng Phúc",
    roleName: "Digital Marketing & Growth",
    category: "simple",
    styles: ["simple", "modern", "ats"],
    tag: "Năng Động • Gen Z",
    badge: "Chuẩn JobMatch",
    icon: "🚀",
    description: "Mẫu CV Năng Động được yêu thích nhất trên JobMatch AI dành cho sinh viên mới ra trường và nhân sự trẻ tuổi bứt phá.",
    recommendedFor: "Sinh viên mới tốt nghiệp, Thực tập sinh, Gen Z Marketer",
    highlights: ["Avatar viền tròn nổi bật", "Ưu tiên hoạt động & dự án", "Màu sắc tươi trẻ năng động"],
    demoData: DEMO_TOPCV_DYNAMIC,
  },
  {
    id: "stanford-classic",
    name: "Mẫu CV Stanford Chuẩn Ivy League",
    styleTitle: "Stanford Chuẩn Ivy League",
    tags: ["Stanford", "Chuẩn ATS", "Tài chính"],
    colorPalette: [
      { name: "Stanford Cardinal", hex: "#8c1515" },
      { name: "Ivy Navy", hex: "#1e3a8a" },
      { name: "Oxford Green", hex: "#166534" },
      { name: "Classic Black", hex: "#111827" },
    ],
    candidateName: "Bùi Tuấn Kiệt",
    roleName: "Senior Investment Analyst",
    category: "harvard",
    styles: ["harvard", "ats", "simple", "professional"],
    tag: "Ivy League • 1 Cột ATS",
    badge: "Chuẩn Stanford",
    icon: "🏛️",
    description: "Mẫu CV 1 cột theo chuẩn Career Development Center của Đại học Stanford, tối đa hóa tỉ lệ đậu phỏng vấn vòng hồ sơ.",
    recommendedFor: "Tài chính, Ngân hàng, Tư vấn chiến lược, Quỹ đầu tư, Du học",
    highlights: ["Tương thích 100% phần mềm ATS", "Phông chữ học thuật trang trọng", "Bố cục 1 cột chuẩn mực"],
    demoData: DEMO_STANFORD,
  },
  {
    id: "enhancv-impact",
    name: "Mẫu CV Enhancv Điểm Nhấn (Impact)",
    styleTitle: "Enhancv Điểm Nhấn (Impact)",
    tags: ["Enhancv", "Điểm nhấn", "Hiện đại"],
    colorPalette: [
      { name: "Mint Emerald", hex: "#059669" },
      { name: "Teal Cyan", hex: "#0891b2" },
      { name: "Indigo Modern", hex: "#4338ca" },
      { name: "Coral Flame", hex: "#ea580c" },
    ],
    candidateName: "Đặng Phương Linh",
    roleName: "HR Business Partner (HRBP)",
    category: "impressive",
    styles: ["impressive", "professional", "modern"],
    tag: "Enhancv Điểm Nhấn • Triết Lý",
    badge: "Enhancv Global",
    icon: "💡",
    description: "Cảm hứng từ Enhancv, kết hợp khối triết lý làm việc và hộp năng lực cốt lõi giúp ứng viên ghi điểm trong 3 giây đầu tiên.",
    recommendedFor: "HRBP, Chuyên gia Nhân sự, Quản lý dự án, Giảng viên",
    highlights: ["Khung triết lý làm việc (Philosophy)", "Năng lực cốt lõi trực quan", "Điểm nhấn thị giác tạo ấn tượng"],
    demoData: DEMO_ENHANCV,
  },
];

const STYLE_TABS = [
  { id: "all", label: "Tất cả", icon: LayoutGrid },
  { id: "simple", label: "Đơn giản", icon: CheckCircle2 },
  { id: "professional", label: "Chuyên nghiệp", icon: Briefcase },
  { id: "modern", label: "Hiện đại", icon: Sparkles },
  { id: "impressive", label: "Ấn tượng", icon: Palette },
  { id: "harvard", label: "Harvard", icon: GraduationCap },
  { id: "ats", label: "ATS", icon: FileCheck },
];

const STYLE_METADATA: Record<string, { name: string; highlight: string; description: string; count: number }> = {
  all: {
    name: "Tất cả phong cách",
    highlight: "Đa dạng phong cách",
    description: "Tuyển chọn các mẫu CV chuẩn mực tối ưu cho từng ngành nghề và mục tiêu ứng tuyển.",
    count: TEMPLATE_OPTIONS.length,
  },
  simple: {
    name: "Đơn giản",
    highlight: "Đơn giản",
    description: "Tuyển chọn các mẫu CV có thiết kế đơn giản, ưu tiên tính dễ đọc và truyền tải thông tin đầy đủ, rõ ràng.",
    count: TEMPLATE_OPTIONS.filter((t) => t.styles.includes("simple")).length,
  },
  professional: {
    name: "Chuyên nghiệp",
    highlight: "Chuyên nghiệp",
    description: "Bộ sưu tập mẫu CV trang trọng, lịch thiệp, phù hợp cho chuyên viên giàu kinh nghiệm, quản lý và cấp lãnh đạo doanh nghiệp.",
    count: TEMPLATE_OPTIONS.filter((t) => t.styles.includes("professional")).length,
  },
  modern: {
    name: "Hiện đại",
    highlight: "Hiện đại",
    description: "Thiết kế đột phá với bố cục thông minh, hỗ trợ tối ưu hiển thị danh mục kỹ năng và dự án thực chiến.",
    count: TEMPLATE_OPTIONS.filter((t) => t.styles.includes("modern")).length,
  },
  impressive: {
    name: "Ấn tượng",
    highlight: "Ấn tượng",
    description: "Dành riêng cho khối ngành sáng tạo, nghệ thuật số và truyền thông, giúp tạo dấu ấn thị giác độc bản trong mắt nhà tuyển dụng.",
    count: TEMPLATE_OPTIONS.filter((t) => t.styles.includes("impressive")).length,
  },
  harvard: {
    name: "Harvard",
    highlight: "Harvard",
    description: "Chuẩn mực kinh điển của Đại học Harvard, định dạng 1 cột truyền thống tối ưu cho các công ty đa quốc gia và học bổng du học.",
    count: TEMPLATE_OPTIONS.filter((t) => t.styles.includes("harvard")).length,
  },
  ats: {
    name: "ATS",
    highlight: "Chuẩn ATS",
    description: "Được kiểm nghiệm tương thích 100% với hệ thống quét tự động ATS (Applicant Tracking System), đảm bảo tỉ lệ qua vòng lọc tối đa.",
    count: TEMPLATE_OPTIONS.filter((t) => t.styles.includes("ats")).length,
  },
};

function mergeCandidateProfileData(
  base: CV["extractedData"],
  cand?: {
    name?: string;
    email?: string;
    phone?: string;
    title?: string;
    location?: string;
    bio?: string;
    skills?: string[];
  }
): CV["extractedData"] {
  if (!cand) return base;
  const resolvedName = cand.name && cand.name !== "Ứng viên" ? cand.name : base.fullName;
  return {
    ...base,
    fullName: resolvedName,
    email: cand.email || base.email,
    phone: cand.phone || base.phone,
    title: cand.title || base.title,
    location: cand.location || base.location,
    summary: cand.bio || base.summary,
    skills: cand.skills && cand.skills.length > 0 ? cand.skills : base.skills,
  };
}

function CVBuilderContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { cvs, candidate, uploadCvFile, updateCvFile, fetchBackendCvs } = useAppStore();

  const urlTemplate = searchParams.get("template") as CVTemplateId | null;
  const urlCvId = searchParams.get("id");
  const urlStyle = searchParams.get("style") as "all" | "simple" | "professional" | "modern" | "impressive" | "harvard" | "ats" | null;

  const [editingCvId, setEditingCvId] = useState<string | null>(urlCvId);
  const hydratedCvIdRef = useRef<string | null>(null);

  // View mode: 'gallery' to browse templates, 'editor' to edit CV
  const [viewMode, setViewMode] = useState<"gallery" | "editor">(
    urlTemplate || urlCvId ? "editor" : "gallery"
  );

  const [selectedCategory, setSelectedCategory] = useState<"all" | "simple" | "professional" | "modern" | "impressive" | "harvard" | "ats">(
    urlStyle || "simple"
  );
  const [selectedTemplate, setSelectedTemplate] = useState<CVTemplateId>(urlTemplate || "simple-dung");
  const [accentColor, setAccentColor] = useState<string>("#18181b");
  const [cardColors, setCardColors] = useState<Record<string, string>>({});
  const [lang, setLang] = useState<"vi" | "en">("vi");
  const [showLangDropdown, setShowLangDropdown] = useState(false);

  const [activeTab, setActiveTab] = useState<"personal" | "summary" | "experience" | "education" | "skills" | "projects">("personal");
  const [mobileView, setMobileView] = useState<"form" | "preview">("form");

  // CV Data State
  const [cvTitle, setCvTitle] = useState(
    "CV " + (candidate.title || "Chuyên Nghiệp") + " - " + (candidate.name || "Ứng viên")
  );
  const [formData, setFormData] = useState<CV["extractedData"]>(() =>
    mergeCandidateProfileData(DEMO_DUNG, candidate)
  );
  const [toastMessage, setToastMessage] = useState<string>("");

  // Zoom modal state for gallery
  const [previewModalTemplate, setPreviewModalTemplate] = useState<TemplateOption | null>(null);

  // Success toast state
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveIsError, setSaveIsError] = useState(false);
  const [isSavingCv, setIsSavingCv] = useState(false);
  const [isAIOptimizing, setIsAIOptimizing] = useState(false);

  // Skill / cert / language helpers
  const [newSkill, setNewSkill] = useState("");
  const [newCert, setNewCert] = useState("");
  const [newLang, setNewLang] = useState("");
  const [activeSkillCat, setActiveSkillCat] = useState<string>("recommended");

  // Canvas zoom & expansion controls
  const [previewZoom, setPreviewZoom] = useState<number>(100);
  const [isExpandedPreview, setIsExpandedPreview] = useState<boolean>(false);

  // Avatar upload ref & URL input toggle
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [showAvatarUrlInput, setShowAvatarUrlInput] = useState<boolean>(false);

  // Handle local image file upload and convert to Data URL
  const handleAvatarFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setToastMessage("Kích thước ảnh vượt quá 5MB. Vui lòng chọn ảnh nhỏ hơn.");
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      if (base64) {
        setFormData((prev) => ({ ...prev, avatar: base64 }));
        setToastMessage("Đã tải ảnh đại diện lên thành công!");
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
      }
    };
    reader.readAsDataURL(file);
    // Reset file input so user can pick the same file again if desired
    e.target.value = "";
  };

  // Lock window scroll in editor mode so only internal panels scroll
  useEffect(() => {
    if (viewMode === "editor") {
      document.body.style.overflow = "hidden";
      window.scrollTo(0, 0);
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [viewMode]);

  // Sync with URL params if an existing CV is passed
  useEffect(() => {
    if (urlCvId) {
      if (cvs.length === 0) {
        fetchBackendCvs().catch(() => {});
        return;
      }
      const existing = cvs.find((c) => c.id === urlCvId);
      if (existing && hydratedCvIdRef.current !== existing.id) {
        hydratedCvIdRef.current = existing.id;
        setEditingCvId(existing.id);
        setCvTitle(existing.title || "CV của tôi");
        if (existing.templateId && TEMPLATE_OPTIONS.some((t) => t.id === existing.templateId)) {
          setSelectedTemplate(existing.templateId as CVTemplateId);
        }
        if (existing.accentColor) {
          setAccentColor(existing.accentColor);
        }
        setFormData({
          fullName: existing.extractedData?.fullName || candidate.name || "",
          email: existing.extractedData?.email || candidate.email || "",
          phone: existing.extractedData?.phone || candidate.phone || "",
          title: existing.extractedData?.title || candidate.title || "",
          location: existing.extractedData?.location || candidate.location || "",
          avatar: existing.extractedData?.avatar,
          website: existing.extractedData?.website || "",
          summary: existing.extractedData?.summary || "",
          skills: existing.extractedData?.skills || [],
          experience: existing.extractedData?.experience || [],
          education: existing.extractedData?.education || [],
          certifications: existing.extractedData?.certifications || [],
          languages:
            existing.extractedData?.languages && existing.extractedData.languages.length > 0
              ? existing.extractedData.languages
              : ["Tiếng Việt"],
          projects: existing.extractedData?.projects || [],
        });
        setViewMode("editor");
      }
    } else if (urlTemplate) {
      setEditingCvId(null);
      hydratedCvIdRef.current = null;
      const targetTpl = TEMPLATE_OPTIONS.find((t) => t.id === urlTemplate);
      setSelectedTemplate(urlTemplate);
      if (targetTpl?.demoData) {
        const merged = mergeCandidateProfileData(targetTpl.demoData, candidate);
        setFormData(merged);
        setCvTitle(`CV ${targetTpl.roleName} - ${merged.fullName || candidate.name}`);
      }
      if (targetTpl?.colorPalette && targetTpl.colorPalette.length > 0) {
        setAccentColor(targetTpl.colorPalette[0].hex);
      }
      setViewMode("editor");
    }
  }, [urlCvId, urlTemplate, cvs, candidate, fetchBackendCvs]);

  // Filter templates
  const filteredTemplates = TEMPLATE_OPTIONS.filter((t) => {
    if (selectedCategory === "all") return true;
    return t.styles.includes(selectedCategory as any);
  });

  // Directly use the selected template and go straight to editor
  const handleDirectUseTemplate = (template: TemplateOption) => {
    setEditingCvId(null);
    hydratedCvIdRef.current = null;
    const tplId = template.id;
    const chosenColor = cardColors[tplId] || template.colorPalette?.[0]?.hex || COLOR_OPTIONS[0].hex;
    setSelectedTemplate(tplId);
    setAccentColor(chosenColor);
    setCardColors((prev) => ({ ...prev, [tplId]: chosenColor }));

    // Overlay signed-in candidate profile data over template demo structure
    const templateData = mergeCandidateProfileData(template.demoData || DEFAULT_DEMO_CV, candidate);
    setFormData(templateData);
    setCvTitle(`CV ${templateData.title || template.roleName} - ${templateData.fullName || candidate.name}`);

    // Go straight into editor
    setViewMode("editor");
    window.scrollTo({ top: 0, behavior: "smooth" });
    setToastMessage(`Đã mở mẫu "${template.styleTitle || template.name}"! Bạn có thể chỉnh sửa nội dung bên dưới.`);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3500);
  };

  const handleSelectTemplateAndEdit = (tplId: CVTemplateId, customDemoData?: CV["extractedData"]) => {
    const tpl = TEMPLATE_OPTIONS.find((t) => t.id === tplId);
    if (tpl) {
      handleDirectUseTemplate(tpl);
    } else {
      setSelectedTemplate(tplId);
      if (customDemoData) {
        setFormData(customDemoData);
        setCvTitle(`${customDemoData.title || "CV"} - ${customDemoData.fullName || candidate.name}`);
      }
      setViewMode("editor");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleFillDemo = () => {
    const currentTpl = TEMPLATE_OPTIONS.find((t) => t.id === selectedTemplate);
    const demoDataToUse = currentTpl?.demoData || DEFAULT_DEMO_CV;
    setFormData(demoDataToUse);
    setCvTitle(`CV ${currentTpl?.roleName || "Chuyên Nghiệp"} - ${demoDataToUse.fullName || candidate.name}`);
    setToastMessage(`Đã nạp lại dữ liệu mẫu của "${currentTpl?.name || "Mẫu hiện tại"}"`);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  const handleAIOptimizeSummary = async () => {
    setIsAIOptimizing(true);
    setSaveIsError(false);
    try {
      const res = await optimizeCvSummaryApi({
        currentSummary: formData.summary || "",
        targetTitle: formData.title || cvTitle || "Chuyên viên",
        skills: formData.skills || [],
        experiences: (formData.experience || []).map((e) => ({
          role: e.role,
          company: e.company,
          duration: e.duration,
        })),
        language: lang,
      });

      if (res?.optimizedSummary) {
        setFormData((prev) => ({
          ...prev,
          summary: res.optimizedSummary,
        }));
        setToastMessage("AI Gemini đã tối ưu phần Tóm tắt nghề nghiệp của bạn!");
        setSaveIsError(false);
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3500);
      }
    } catch (err: any) {
      setToastMessage(
        err?.message || "Không thể kết nối AI tối ưu tóm tắt CV lúc này. Vui lòng đăng nhập và thử lại."
      );
      setSaveIsError(true);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 4500);
    } finally {
      setIsAIOptimizing(false);
    }
  };

  const handleAddSkill = (skillToAdd?: string) => {
    const clean = (skillToAdd ?? newSkill).trim();
    if (!clean) return;
    if (!formData.skills.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setFormData((prev) => ({
        ...prev,
        skills: [...prev.skills, clean],
      }));
    }
    if (!skillToAdd) setNewSkill("");
  };

  const handleRemoveSkill = (idx: number) => {
    setFormData((prev) => ({
      ...prev,
      skills: prev.skills.filter((_, i) => i !== idx),
    }));
  };

  const handleAddCert = (certToAdd?: string) => {
    const clean = (certToAdd ?? newCert).trim();
    if (!clean) return;
    if (!(formData.certifications || []).some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setFormData((prev) => ({
        ...prev,
        certifications: [...(prev.certifications || []), clean],
      }));
    }
    if (!certToAdd) setNewCert("");
  };

  const handleRemoveCert = (idx: number) => {
    setFormData((prev) => ({
      ...prev,
      certifications: (prev.certifications || []).filter((_, i) => i !== idx),
    }));
  };

  const handleAddLanguage = (langToAdd?: string) => {
    const clean = (langToAdd ?? newLang).trim();
    if (!clean) return;
    if (!(formData.languages || []).some((l) => l.toLowerCase() === clean.toLowerCase())) {
      setFormData((prev) => ({
        ...prev,
        languages: [...(prev.languages || []), clean],
      }));
    }
    if (!langToAdd) setNewLang("");
  };

  const handleRemoveLanguage = (idx: number) => {
    setFormData((prev) => ({
      ...prev,
      languages: (prev.languages || []).filter((_, i) => i !== idx),
    }));
  };

  const handleAddExperience = () => {
    setFormData((prev) => ({
      ...prev,
      experience: [
        ...(prev.experience || []),
        {
          role: "Vị trí công việc mới",
          company: "Tên công ty / Doanh nghiệp",
          duration: "2024 - Hiện tại",
          description: [
            "Mô tả trách nhiệm công việc chính.",
            "Thành tựu hoặc kết quả nổi bật đạt được.",
          ],
        },
      ],
    }));
    setToastMessage("Đã thêm một vị trí kinh nghiệm mới!");
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  const handleRemoveExperience = (idx: number) => {
    setFormData((prev) => ({
      ...prev,
      experience: (prev.experience || []).filter((_, i) => i !== idx),
    }));
    setToastMessage("Đã xóa vị trí kinh nghiệm.");
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2000);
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

  const buildStudioMetadata = (): Record<string, unknown> => ({
    source: "builder",
    cv_title: cvTitle.trim() || "CV JobMatch",
    full_name: formData.fullName,
    email: formData.email,
    phone: formData.phone,
    title: formData.title,
    location: formData.location,
    summary: formData.summary,
    skills: formData.skills,
    experiences: (formData.experience || []).map((exp) => ({
      title: exp.role,
      company: exp.company,
      duration: exp.duration,
      description: exp.description,
    })),
    educations: (formData.education || []).map((edu) => ({
      degree: edu.degree,
      institution: edu.institution,
      year: edu.year,
      gpa: edu.gpa,
    })),
    certifications: formData.certifications || [],
    languages: formData.languages || [],
    projects: formData.projects || [],
    studio: {
      source: "builder",
      templateId: selectedTemplate,
      accentColor,
      cvTitle: cvTitle.trim() || "CV JobMatch",
      formData,
    },
  });

  const handleSaveCV = async (mode: "update" | "new" = editingCvId ? "update" : "new") => {
    if (isSavingCv) return;
    setIsSavingCv(true);
    setSaveIsError(false);
    try {
      const printEl = document.getElementById("cv-print-area");
      const pdfFile = await generateVisualCvPdfFile(cvTitle || "CV_JobMatch", formData, printEl);
      const studioMetadata = buildStudioMetadata();

      const isUpdatingExisting = mode === "update" && Boolean(editingCvId);
      const result = isUpdatingExisting
        ? await updateCvFile(editingCvId!, pdfFile, studioMetadata)
        : await uploadCvFile(pdfFile, studioMetadata);

      if (result?.cv) {
        setEditingCvId(result.cv.id);
        hydratedCvIdRef.current = result.cv.id;
        if (urlCvId !== result.cv.id) {
          router.replace(`/cv/builder?id=${result.cv.id}`);
        }
        setToastMessage(
          isUpdatingExisting
            ? `Đã lưu thay đổi vào bản CV hiện tại (v${result.cv.version || 2}) — giữ nguyên giao diện mẫu!`
            : "Đã xuất PDF đúng mẫu thiết kế & lưu bản CV mới thành công!"
        );
        setSaveIsError(false);
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 4500);
      } else {
        setToastMessage(
          result?.error || "Không thể lưu CV lên máy chủ. Vui lòng đăng nhập tài khoản Ứng viên và thử lại."
        );
        setSaveIsError(true);
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 4500);
      }
    } catch (err: any) {
      setToastMessage(err?.message || "Đã có lỗi xảy ra khi xuất PDF và lưu CV.");
      setSaveIsError(true);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 4500);
    } finally {
      setIsSavingCv(false);
    }
  };

  const handlePrintPDF = () => {
    const originalTitle = document.title;
    // Set meaningful filename for browser "Save as PDF" dialog
    const cleanFileName = (cvTitle || "CV_JobMatch").replace(/[\\/:\*\?"<>\|]/g, "_");
    document.title = cleanFileName;

    // Trigger print
    window.print();

    // Restore title after print dialog closes
    setTimeout(() => {
      document.title = originalTitle;
    }, 1500);
  };

  const activeMeta = STYLE_METADATA[selectedCategory] || STYLE_METADATA.simple;

  return (
    <div className="w-full min-h-screen bg-[#f8faf9] flex flex-col cv-builder-main">
      {/* Explicit Print Stylesheet for 100% Guaranteed CV-Only PDF Export */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @media print {
              @page {
                size: A4 portrait;
                margin: 6mm 6mm;
              }
              *, *::before, *::after {
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              html, body {
                background: #ffffff !important;
                margin: 0 !important;
                padding: 0 !important;
                height: auto !important;
                overflow: visible !important;
              }
              nav, header, footer, aside, button, input, textarea, select,
              .no-print, .cv-studio-topbar, .cv-editor-sidebar, .cv-preview-status-bar,
              .fixed, .sticky {
                display: none !important;
                visibility: hidden !important;
                height: 0 !important;
                margin: 0 !important;
                padding: 0 !important;
              }
              body > *:not(main) {
                display: none !important;
              }
              main {
                display: block !important;
                padding: 0 !important;
                margin: 0 !important;
                background: transparent !important;
                overflow: visible !important;
              }
              .cv-preview-column {
                display: block !important;
                width: 100% !important;
                max-width: 100% !important;
                margin: 0 !important;
                padding: 0 !important;
                border: none !important;
                background: transparent !important;
                position: static !important;
                box-shadow: none !important;
              }
              #cv-print-area {
                display: block !important;
                visibility: visible !important;
                width: 100% !important;
                max-width: 100% !important;
                margin: 0 auto !important;
                padding: 0 !important;
                box-shadow: none !important;
                border: none !important;
                border-radius: 0 !important;
                background: #ffffff !important;
                position: static !important;
              }
              #cv-print-area * {
                visibility: visible !important;
              }
            }
          `,
        }}
      />
      {/* ------------------------------------------------------------- */}
      {/* 1. MÀN HÌNH THƯ VIỆN MẪU CV (GALLERY MODE) */}
      {/* ------------------------------------------------------------- */}
      {viewMode === "gallery" && (
        <div className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 w-full">
          {/* Breadcrumb matching home page tone */}
          <div className="flex items-center gap-1.5 text-xs text-zinc-400 mb-4">
            <Link href="/" className="hover:text-zinc-900 transition">
              Trang chủ
            </Link>
            <span>›</span>
            <span
              onClick={() => setSelectedCategory("all")}
              className="hover:text-zinc-900 transition cursor-pointer"
            >
              Mẫu CV theo style
            </span>
            <span>›</span>
            <span className="text-zinc-800 font-medium truncate">
              Mẫu CV xin việc tiếng Việt {activeMeta.name} chuẩn 2026
            </span>
          </div>

          {/* Hero Header with Big Title & 3D AI Robot Mascot */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8 pt-1">
            <div className="max-w-3xl">
              <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-black text-zinc-950 tracking-tight leading-tight">
                {`Mẫu CV xin việc tiếng Việt `}
                <span className="text-zinc-900 underline underline-offset-8 decoration-zinc-300">
                  {activeMeta.highlight}
                </span>
                {` chuẩn 2026`}
              </h1>
              <p className="mt-3 text-xs sm:text-sm text-zinc-600 leading-relaxed max-w-2xl font-normal">
                {activeMeta.description}
              </p>
            </div>

            {/* Mascot Image on the right with Rich Hover Interaction */}
            <div className="shrink-0 flex items-center justify-center md:justify-end">
              <div className="relative group cursor-pointer">
                {/* Luminous ambient aura on hover */}
                <div className="absolute -inset-3 bg-gradient-to-r from-zinc-900/10 to-zinc-700/10 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-all duration-500 scale-90 group-hover:scale-110 pointer-events-none" />

                {/* Interactive Mascot Speech Bubble on Hover */}
                <div className="absolute -top-10 left-1/2 -translate-x-1/2 md:translate-x-0 md:left-auto md:right-0 w-max max-w-[calc(100vw-2.5rem)] px-4 py-2 bg-white/95 backdrop-blur-md rounded-2xl border border-zinc-200 shadow-xl flex items-center gap-2 text-xs font-bold text-zinc-800 opacity-0 group-hover:opacity-100 translate-y-1.5 group-hover:translate-y-0 transition-all duration-300 pointer-events-none z-20 whitespace-nowrap">
                  <span className="text-zinc-900 text-sm shrink-0">✨</span>
                  <span>Cùng mình tạo CV điểm 10 chuẩn ATS nhé!</span>
                  <span className="w-2.5 h-2.5 bg-white border-r border-b border-zinc-200 absolute -bottom-1.5 left-1/2 -translate-x-1/2 md:left-auto md:right-14 md:translate-x-0 rotate-45" />
                </div>

                <img
                  src="/images/robot_mascot.png"
                  alt="JobMatch AI Mascot"
                  className="w-28 h-28 sm:w-36 sm:h-36 object-contain drop-shadow-md select-none transition-all duration-300 group-hover:scale-110 group-hover:-translate-y-2 group-hover:rotate-2 group-hover:drop-shadow-xl"
                />

                {/* Tactile Subtitle badge matching home page AI trigger */}
                <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap px-3 py-1 rounded-full bg-zinc-900 border border-zinc-700/80 shadow-md text-[10px] font-semibold text-white flex items-center gap-1.5 group-hover:border-zinc-500 transition">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                  <span>AI CV Designer</span>
                </div>
              </div>
            </div>
          </div>

          {/* Filter Bar: Style Pills on Left & Language Dropdown on Right */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 mb-8">
            {/* Style Pill Buttons matching home page criterion chips */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
              {STYLE_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = selectedCategory === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedCategory(tab.id as any)}
                    className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-xs transition-all cursor-pointer whitespace-nowrap ${
                      isActive
                        ? "bg-zinc-900 text-white font-semibold shadow-xs border border-zinc-900"
                        : "bg-white text-zinc-700 hover:text-zinc-950 hover:bg-zinc-100 border border-zinc-200/90 shadow-2xs font-medium"
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 transition-colors ${isActive ? "text-white" : "text-zinc-500"}`} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Language Selector Dropdown */}
            <div className="relative self-end sm:self-auto shrink-0">
              <button
                type="button"
                onClick={() => setShowLangDropdown(!showLangDropdown)}
                className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-white border border-zinc-200 hover:border-zinc-900 text-xs font-semibold text-zinc-800 shadow-2xs transition cursor-pointer"
              >
                <span className="w-4 h-4 rounded-full bg-red-600 flex items-center justify-center text-amber-300 text-[10px] leading-none shrink-0">
                  ★
                </span>
                <span>{lang === "vi" ? "Tiếng Việt" : "English"}</span>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
              </button>

              {showLangDropdown && (
                <div className="absolute right-0 mt-1.5 w-36 bg-white rounded-xl shadow-xl border border-zinc-200 py-1.5 z-30 animate-in fade-in slide-in-from-top-1 duration-150">
                  <button
                    type="button"
                    onClick={() => {
                      setLang("vi");
                      setShowLangDropdown(false);
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 flex items-center gap-2 transition cursor-pointer"
                  >
                    <span className="w-3.5 h-3.5 rounded-full bg-red-600 flex items-center justify-center text-amber-300 text-[8px] leading-none">
                      ★
                    </span>
                    <span>Tiếng Việt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLang("en");
                      setShowLangDropdown(false);
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 flex items-center gap-2 transition cursor-pointer"
                  >
                    <span>🇬🇧</span>
                    <span>English</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Template Gallery Grid - 3 Columns on Desktop matching Home Page Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7 lg:gap-8">
            {filteredTemplates.map((template) => {
              const templateColor = cardColors[template.id] || accentColor;
              return (
                <div
                  key={template.id}
                  className="rounded-2xl p-4 bg-zinc-50/70 hover:bg-zinc-100/80 border border-zinc-200/90 hover:border-zinc-900/30 hover:-translate-y-1 hover:shadow-xl transition-all duration-300 flex flex-col group relative"
                >
                  {/* Visual A4 Mount Box: Uniform 475px height across ALL templates */}
                  <div
                    onClick={() => setPreviewModalTemplate(template)}
                    className="relative w-full h-[475px] bg-white rounded-xl shadow-xs border border-zinc-200/80 p-4 sm:p-5 flex flex-col justify-start overflow-hidden select-none cursor-pointer"
                  >
                    {/* Live rendered CV with full width and dynamic accent color */}
                    <div className="w-full flex-1 flex flex-col justify-start pointer-events-none">
                      <CVRenderView
                        data={template.demoData}
                        templateId={template.id}
                        accentColor={templateColor}
                        isCardPreview={true}
                      />
                    </div>

                    {/* Elegant Bottom Gradient Fade */}
                    <div className="absolute bottom-0 left-0 right-0 h-28 bg-gradient-to-t from-white via-white/85 to-transparent pointer-events-none rounded-b-xl" />

                    {/* Hover Action: Centered wide "Dùng mẫu" button slides up smoothly matching home CTA buttons */}
                    <div className="absolute bottom-6 inset-x-0 flex justify-center z-20 pointer-events-none group-hover:pointer-events-auto">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDirectUseTemplate(template);
                        }}
                        className="w-[84%] py-3 px-6 bg-zinc-900 hover:bg-black text-white rounded-xl text-base font-bold shadow-xl shadow-zinc-950/20 flex items-center justify-center cursor-pointer transition-all duration-300 ease-out transform opacity-0 translate-y-4 group-hover:opacity-100 group-hover:translate-y-0 active:scale-95"
                      >
                        <span>Dùng mẫu</span>
                      </button>
                    </div>
                  </div>

                  {/* Card Bottom Meta */}
                  {/* 1. Color Swatch Dots */}
                  <div className="flex items-center gap-2 mt-3.5 px-1">
                    {(template.colorPalette || COLOR_OPTIONS).map((c) => {
                      const isSelected = templateColor.toLowerCase() === c.hex.toLowerCase();
                      return (
                        <button
                          key={c.hex}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCardColors((prev) => ({ ...prev, [template.id]: c.hex }));
                          }}
                          title={c.name}
                          className={`w-5 h-5 rounded-full transition-all cursor-pointer border border-black/10 ${
                            isSelected
                              ? "ring-2 ring-zinc-950 ring-offset-1 scale-110 shadow-xs"
                              : "opacity-75 hover:opacity-100 hover:scale-110"
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      );
                    })}
                  </div>

                  {/* 2. Style Title (e.g. Tiêu chuẩn (ít kinh nghiệm), Thanh lịch) */}
                  <h3 className="font-bold text-zinc-950 text-xl sm:text-2xl mt-2.5 mb-2 px-1 truncate">
                    {template.styleTitle || template.name}
                  </h3>

                  {/* 3. Style Tags Pills */}
                  <div className="flex flex-wrap items-center gap-1.5 px-1">
                    {(template.tags || ["ATS", "Đơn giản", "Chuyên nghiệp"]).map((t, idx) => (
                      <span
                        key={idx}
                        className="px-3 py-1 bg-white border border-zinc-200/90 text-zinc-700 text-xs font-medium rounded-full shadow-2xs"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Quick FAQ / Guide Section */}
          <div className="mt-14 bg-white rounded-2xl p-6 sm:p-8 border border-zinc-200/90 shadow-2xs">
            <h2 className="text-base sm:text-lg font-bold text-zinc-950 mb-4 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-zinc-900" />
              <span>Tại sao nên sử dụng Mẫu CV chuẩn 2026 của JobMatch AI?</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-zinc-600">
              <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200/70">
                <h4 className="font-bold text-zinc-950 mb-1 text-sm">1. Chuẩn ATS Quốc Tế 100%</h4>
                <p className="leading-relaxed">
                  Cấu trúc chuẩn hóa phân tầng rõ ràng, đảm bảo không bị lỗi font hay mất dữ liệu khi các hệ thống bot tuyển dụng tự động quét qua.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200/70">
                <h4 className="font-bold text-zinc-950 mb-1 text-sm">2. AI Gợi Ý Tối Ưu Nội Dung</h4>
                <p className="leading-relaxed">
                  Tích hợp AI phân tích từ khóa và gợi ý câu từ chuyên nghiệp, nâng cấp phần tóm tắt sự nghiệp để gây ấn tượng mạnh trong 6 giây đầu tiên.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200/70">
                <h4 className="font-bold text-zinc-950 mb-1 text-sm">3. Đồng Bộ Hệ Sinh Thái Ứng Tuyển</h4>
                <p className="leading-relaxed">
                  CV được lưu trực tiếp vào tài khoản ứng viên, cho phép nộp đơn 1-Click vào các vị trí việc làm hot và kích hoạt ngay buổi Phỏng vấn giả lập AI.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 2. MÀN HÌNH SOẠN THẢO CV STUDIO (EDITOR MODE) */}
      {/* ------------------------------------------------------------- */}
      {viewMode === "editor" && (
        <div className="flex flex-col w-full h-[calc(100vh-64px)] overflow-hidden bg-slate-100/70">
          {/* Top Fixed Action Bar */}
          <header className="shrink-0 bg-white border-b border-slate-200/90 shadow-2xs px-4 sm:px-6 py-2.5 z-30 no-print cv-studio-topbar">
            <div className="max-w-[1720px] mx-auto flex flex-col md:flex-row items-center justify-between gap-3">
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
                    aria-label="Tên CV"
                    className="font-bold text-zinc-900 text-sm bg-zinc-50 hover:bg-zinc-100 focus:bg-white px-2.5 py-1 rounded-lg border border-zinc-200 focus:border-zinc-900 focus:outline-none transition w-full sm:w-64 md:w-80"
                    placeholder="Đặt tên phân biệt cho CV..."
                  />
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-900 border border-zinc-200 shrink-0 hidden lg:inline">
                    {TEMPLATE_OPTIONS.find((t) => t.id === selectedTemplate)?.styleTitle || TEMPLATE_OPTIONS.find((t) => t.id === selectedTemplate)?.name}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0 hidden md:inline">
                    <Sparkles className="w-3 h-3 text-emerald-600" /> {editingCvId ? "Đang sửa CV" : "Studio Editor"}
                  </span>
                </div>
              </div>

              {/* Right: Template switch, Colors, Demo autofill, Save & Export */}
              <div className="flex items-center gap-2 w-full md:w-auto justify-end flex-wrap">
                {/* Template quick switcher */}
                <div className="relative">
                  <select
                    value={selectedTemplate}
                    onChange={(e) => {
                      const newTplId = e.target.value as CVTemplateId;
                      setSelectedTemplate(newTplId);
                      const tpl = TEMPLATE_OPTIONS.find((t) => t.id === newTplId);
                      if (tpl?.colorPalette && tpl.colorPalette.length > 0) {
                        const newColor = cardColors[newTplId] || tpl.colorPalette[0].hex;
                        setAccentColor(newColor);
                      }
                    }}
                    aria-label="Chọn mẫu CV"
                    className="text-xs font-semibold text-zinc-700 bg-zinc-100 hover:bg-zinc-200 border border-zinc-300 rounded-lg px-2.5 py-1.5 cursor-pointer focus:outline-none focus:ring-1 focus:ring-zinc-900"
                  >
                    {TEMPLATE_OPTIONS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.styleTitle || t.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Color swatches based on active template */}
                <div className="flex items-center gap-1 bg-zinc-100 p-1 rounded-lg border border-zinc-200">
                  {((TEMPLATE_OPTIONS.find((t) => t.id === selectedTemplate)?.colorPalette) || COLOR_OPTIONS).map((c) => {
                    const isSelected = accentColor.toLowerCase() === c.hex.toLowerCase();
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => {
                          setAccentColor(c.hex);
                          setCardColors((prev) => ({ ...prev, [selectedTemplate]: c.hex }));
                        }}
                        title={c.name}
                        className={`w-5 h-5 rounded-full transition cursor-pointer flex items-center justify-center ${
                          isSelected ? "ring-2 ring-zinc-950 scale-110 shadow-xs" : "hover:scale-105 opacity-80 hover:opacity-100"
                        }`}
                        style={{ backgroundColor: c.hex }}
                      >
                        {isSelected && <Check className="w-3 h-3 text-white stroke-[3]" />}
                      </button>
                    );
                  })}
                </div>

                {/* Demo Autofill */}
                <button
                  type="button"
                  onClick={handleFillDemo}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-zinc-600 bg-zinc-100 hover:bg-zinc-200 transition cursor-pointer flex items-center gap-1"
                  title="Điền dữ liệu mẫu của template hiện tại"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-zinc-500" />
                  <span className="hidden sm:inline">Dữ liệu mẫu</span>
                </button>

                {/* Print / PDF Button */}
                <button
                  type="button"
                  onClick={handlePrintPDF}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold text-zinc-700 bg-white border border-zinc-300 hover:bg-zinc-50 shadow-2xs transition cursor-pointer flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5 text-zinc-600" />
                  <span>In / PDF</span>
                </button>

                {/* Save CV Buttons */}
                {editingCvId ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSaveCV("new")}
                      disabled={isSavingCv}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-zinc-700 bg-zinc-100 hover:bg-zinc-200 border border-zinc-300 disabled:opacity-60 transition cursor-pointer flex items-center gap-1"
                      title="Tạo một bản CV mới tách biệt từ nội dung đang sửa"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Lưu bản mới</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveCV("update")}
                      disabled={isSavingCv}
                      className="px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-zinc-900 hover:bg-black disabled:opacity-60 shadow-sm transition cursor-pointer flex items-center gap-1.5"
                    >
                      {isSavingCv ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      <span>{isSavingCv ? "Đang lưu..." : "Lưu thay đổi"}</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSaveCV("new")}
                    disabled={isSavingCv}
                    className="px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-zinc-900 hover:bg-black disabled:opacity-60 shadow-sm transition cursor-pointer flex items-center gap-1.5"
                  >
                    {isSavingCv ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>{isSavingCv ? "Đang xuất PDF & Lưu..." : "Lưu CV (PDF)"}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Mobile View Toggle Bar */}
            <div className="flex lg:hidden items-center justify-center gap-2 mt-2 pt-2 border-t border-zinc-100 no-print">
              <button
                type="button"
                onClick={() => setMobileView("form")}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
                  mobileView === "form" ? "bg-zinc-900 text-white" : "bg-zinc-100 text-zinc-600"
                }`}
              >
                ✏️ Chỉnh sửa nội dung
              </button>
              <button
                type="button"
                onClick={() => setMobileView("preview")}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
                  mobileView === "preview" ? "bg-zinc-900 text-white" : "bg-zinc-100 text-zinc-600"
                }`}
              >
                👁️ Xem trước A4
              </button>
            </div>
          </header>

          {/* Success / Error Toast Notification */}
          {saveSuccess && (
            <div
              className={`fixed bottom-6 right-6 z-50 text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-3 border animate-in fade-in slide-in-from-bottom-4 duration-300 ${
                saveIsError
                  ? "bg-rose-800 border-rose-600"
                  : "bg-emerald-900 border-emerald-700"
              }`}
            >
              <CheckCircle2 className={`w-5 h-5 shrink-0 ${saveIsError ? "text-rose-200" : "text-emerald-400"}`} />
              <div>
                <p className="text-xs font-bold">{toastMessage || "Đã lưu CV thành công vào danh sách quản lý!"}</p>
                {!saveIsError && (
                  <div className="flex items-center gap-3 mt-1 text-[11px] text-emerald-200">
                    <Link href="/cv" className="underline font-semibold hover:text-white">
                      Xem tại Quản lý CV
                    </Link>
                    <span>•</span>
                    <Link href="/jobs" className="underline font-semibold hover:text-white">
                      Ứng tuyển việc làm ngay
                    </Link>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Main Studio Area: Cockpit 2-Panels (Form Editor + Live A4 Canvas) */}
          <div className="flex-1 min-h-0 w-full max-w-[1720px] mx-auto p-3 sm:p-4 flex gap-4 overflow-hidden">
            {/* --------------------------------------------------- */}
            {/* Left Column: Form Editor (Pinned Tabs + Scrollable Fields) */}
            {/* --------------------------------------------------- */}
            <div
              className={`${
                isExpandedPreview ? "hidden" : "w-full lg:w-[480px] xl:w-[520px] shrink-0"
              } bg-white rounded-2xl border border-slate-200/90 shadow-xs flex flex-col h-full overflow-hidden no-print cv-editor-sidebar ${
                mobileView === "preview" ? "hidden lg:flex" : "flex"
              }`}
            >
              {/* Form Navigation Tabs - PERMANENTLY PINNED AT TOP OF FORM */}
              <div className="shrink-0 flex items-center overflow-x-auto bg-slate-50 border-b border-slate-200 p-1.5 scrollbar-none gap-1">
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
                          ? "bg-white text-zinc-950 shadow-xs border border-zinc-200"
                          : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Form Scrollable Body - ONLY THE FORM FIELDS SCROLL */}
              <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">

                {/* Tab 1: Thông tin cá nhân */}
                {activeTab === "personal" && (
                  <div className="p-5 space-y-4">
                    <h3 className="text-sm font-bold text-zinc-900 flex items-center gap-1.5">
                      <User className="w-4 h-4 text-zinc-900" />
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
                        <SmartAutocompleteInput
                          value={formData.title}
                          onChange={(val) => setFormData({ ...formData, title: val })}
                          suggestions={JOB_TITLES}
                          placeholder="Gõ để chọn hoặc nhập chức danh (vd: Backend, Marketing, Audit)..."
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
                          <SmartAutocompleteInput
                            value={formData.location}
                            onChange={(val) => setFormData({ ...formData, location: val })}
                            suggestions={VIETNAM_LOCATIONS}
                            placeholder="Chọn hoặc nhập thành phố..."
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

                      {/* Avatar Upload Feature */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Ảnh đại diện CV (Profile Avatar)
                        </label>
                        <div className="flex items-center gap-3.5 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                          {/* Image preview */}
                          <div className="relative group shrink-0">
                            <div className="w-16 h-16 rounded-xl overflow-hidden border-2 border-emerald-500/50 shadow-xs bg-white flex items-center justify-center">
                              {formData.avatar ? (
                                <img
                                  src={formData.avatar}
                                  alt="Avatar"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <User className="w-8 h-8 text-slate-300" />
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => avatarInputRef.current?.click()}
                              className="absolute inset-0 bg-black/40 text-white rounded-xl flex items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer"
                              title="Đổi ảnh đại diện"
                            >
                              <Camera className="w-5 h-5" />
                            </button>
                          </div>

                          {/* Action Buttons */}
                          <div className="flex-1 min-w-0">
                            <input
                              type="file"
                              ref={avatarInputRef}
                              accept="image/*"
                              onChange={handleAvatarFileUpload}
                              className="hidden"
                            />
                            <div className="flex items-center gap-2 flex-wrap">
                              <button
                                type="button"
                                onClick={() => avatarInputRef.current?.click()}
                                className="px-3 py-1.5 bg-[#009951] hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-2xs transition cursor-pointer flex items-center gap-1.5"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                <span>Tải ảnh từ máy</span>
                              </button>

                              {formData.avatar && (
                                <button
                                  type="button"
                                  onClick={() => setFormData((prev) => ({ ...prev, avatar: "" }))}
                                  className="px-2.5 py-1.5 bg-white border border-slate-300 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 text-slate-600 text-xs font-semibold rounded-lg transition cursor-pointer flex items-center gap-1"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Xóa</span>
                                </button>
                              )}
                            </div>

                            <p className="text-[11px] text-slate-400 mt-1">
                              Hỗ trợ ảnh JPG, PNG, WebP (tối đa 5MB)
                            </p>

                            <button
                              type="button"
                              onClick={() => setShowAvatarUrlInput((v) => !v)}
                              className="text-[11px] text-[#009951] hover:underline mt-1 font-semibold cursor-pointer block"
                            >
                              {showAvatarUrlInput ? "Ẩn liên kết URL" : "Hoặc dán link ảnh trực tuyến"}
                            </button>
                          </div>
                        </div>

                        {showAvatarUrlInput && (
                          <div className="mt-2 animate-in fade-in duration-200">
                            <input
                              type="text"
                              value={formData.avatar || ""}
                              onChange={(e) => setFormData({ ...formData, avatar: e.target.value })}
                              placeholder="https://images.unsplash.com/photo-..."
                              className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 bg-white"
                            />
                          </div>
                        )}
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

                      <div className="mt-3 pt-3 border-t border-slate-100">
                        <span className="text-[11px] font-semibold text-slate-600 block mb-1.5">
                          Mẫu gợi ý nhanh theo cấp độ:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {SUMMARY_TEMPLATES.map((tpl) => (
                            <button
                              key={tpl.label}
                              type="button"
                              onClick={() =>
                                setFormData((prev) => ({ ...prev, summary: tpl.text(prev.title) }))
                              }
                              className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-semibold transition cursor-pointer"
                            >
                              + {tpl.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Tab 3: Kinh nghiệm làm việc */}
                {activeTab === "experience" && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <Briefcase className="w-4 h-4 text-[#009951]" />
                        <span>Kinh nghiệm công tác ({formData.experience?.length || 0})</span>
                      </h3>
                      <button
                        type="button"
                        onClick={handleAddExperience}
                        className="px-2.5 py-1 bg-[#009951] text-white rounded-lg text-xs font-bold hover:bg-emerald-700 transition cursor-pointer flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Thêm vị trí</span>
                      </button>
                    </div>

                    {/* Empty state */}
                    {(!formData.experience || formData.experience.length === 0) && (
                      <div className="text-center py-8 px-4 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                        <Briefcase className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                        <p className="text-xs font-semibold text-slate-600 mb-1">Chưa có kinh nghiệm làm việc nào</p>
                        <p className="text-[11px] text-slate-400 mb-3">Thêm các vị trí thực tập, part-time hoặc full-time đã từng làm</p>
                        <button
                          type="button"
                          onClick={handleAddExperience}
                          className="px-3 py-1.5 bg-[#009951] text-white rounded-lg text-xs font-bold hover:bg-emerald-700 transition cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Thêm vị trí kinh nghiệm</span>
                        </button>
                      </div>
                    )}

                    <div className="space-y-4">
                      {(formData.experience || []).map((exp, idx) => (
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
                              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Chức danh / Vị trí</label>
                              <SmartAutocompleteInput
                                value={exp.role}
                                onChange={(val) => {
                                  const updated = [...(formData.experience || [])];
                                  updated[idx] = { ...updated[idx], role: val };
                                  setFormData({ ...formData, experience: updated });
                                }}
                                suggestions={JOB_TITLES}
                                placeholder="Gõ chức danh..."
                                className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Công ty / Doanh nghiệp</label>
                              <input
                                type="text"
                                value={exp.company}
                                onChange={(e) => {
                                  const updated = [...(formData.experience || [])];
                                  updated[idx] = { ...updated[idx], company: e.target.value };
                                  setFormData({ ...formData, experience: updated });
                                }}
                                className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Thời gian làm việc</label>
                            <input
                              type="text"
                              value={exp.duration}
                              onChange={(e) => {
                                const updated = [...(formData.experience || [])];
                                updated[idx] = { ...updated[idx], duration: e.target.value };
                                setFormData({ ...formData, experience: updated });
                              }}
                              placeholder="06/2023 - Hiện tại"
                              className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {EXPERIENCE_DURATION_PRESETS.map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => {
                                    const updated = [...(formData.experience || [])];
                                    updated[idx] = { ...updated[idx], duration: preset };
                                    setFormData({ ...formData, experience: updated });
                                  }}
                                  className="px-2 py-0.5 text-[10px] rounded bg-white hover:bg-emerald-50 text-slate-600 hover:text-emerald-800 border border-slate-200 transition cursor-pointer"
                                >
                                  {preset}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                              Mô tả đóng góp & thành tựu (nhấn Enter xuống dòng để tạo từng ý)
                            </label>
                            <textarea
                              rows={4}
                              value={Array.isArray(exp.description) ? exp.description.join("\n") : (exp.description || "")}
                              onChange={(e) => {
                                const lines = e.target.value.split("\n");
                                const updated = [...(formData.experience || [])];
                                updated[idx] = { ...updated[idx], description: lines };
                                setFormData({ ...formData, experience: updated });
                              }}
                              placeholder="• Chịu trách nhiệm thực hiện...&#10;• Đạt kết quả tăng trưởng...&#10;• Xây dựng và tối ưu..."
                              className="w-full text-xs p-2.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500 leading-relaxed font-sans"
                            />
                            <div className="mt-2 space-y-1">
                              <span className="text-[10.5px] font-semibold text-slate-500 block">
                                Gợi ý câu mô tả thành tựu (bấm để chèn):
                              </span>
                              <div className="flex flex-col gap-1">
                                {getExperienceBulletSuggestions(exp.role || formData.title).map((bullet, bIdx) => (
                                  <button
                                    key={bIdx}
                                    type="button"
                                    onClick={() => {
                                      const currentLines = Array.isArray(exp.description)
                                        ? exp.description.filter((l) => l.trim().length > 0)
                                        : (exp.description ? [String(exp.description)] : []);
                                      const updated = [...(formData.experience || [])];
                                      updated[idx] = { ...updated[idx], description: [...currentLines, bullet] };
                                      setFormData({ ...formData, experience: updated });
                                    }}
                                    className="text-left text-[11px] px-2 py-1 rounded bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-700 transition cursor-pointer"
                                  >
                                    <span className="text-emerald-600 font-bold mr-1">+</span>
                                    {bullet}
                                  </button>
                                ))}
                              </div>
                            </div>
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
                        <span>Học vấn & Bằng cấp ({formData.education.length})</span>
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

                    {formData.education.length === 0 && (
                      <div className="text-center py-8 px-4 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                        <GraduationCap className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                        <p className="text-xs font-semibold text-slate-600 mb-1">Chưa có thông tin học vấn</p>
                        <p className="text-[11px] text-slate-400 mb-3">
                          Thêm trường đại học, cao đẳng hoặc khóa đào tạo chuyên ngành có hỗ trợ gợi ý tự động
                        </p>
                        <button
                          type="button"
                          onClick={handleAddEducation}
                          className="px-3 py-1.5 bg-[#009951] text-white rounded-lg text-xs font-bold hover:bg-emerald-700 transition cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Thêm học vấn đầu tiên</span>
                        </button>
                      </div>
                    )}

                    <div className="space-y-4">
                      {formData.education.map((edu, idx) => (
                        <div key={idx} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5 relative">
                          <button
                            type="button"
                            onClick={() => handleRemoveEducation(idx)}
                            className="absolute top-3 right-3 text-slate-400 hover:text-rose-600 transition cursor-pointer p-1"
                            title="Xóa học vấn này"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>

                          <div className="pr-6">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Bằng cấp / Ngành học</label>
                            <SmartAutocompleteInput
                              value={edu.degree}
                              onChange={(val) => {
                                const updated = [...formData.education];
                                updated[idx] = { ...updated[idx], degree: val };
                                setFormData({ ...formData, education: updated });
                              }}
                              suggestions={DEGREES_AND_MAJORS}
                              placeholder="Gõ ngành học (vd: cong nghe, ke toan, quan tri)..."
                              className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Trường đào tạo</label>
                            <SmartAutocompleteInput
                              value={edu.institution}
                              onChange={(val) => {
                                const updated = [...formData.education];
                                updated[idx] = { ...updated[idx], institution: val };
                                setFormData({ ...formData, education: updated });
                              }}
                              suggestions={VIETNAM_UNIVERSITIES}
                              placeholder="Gõ tên trường (vd: bach khoa, fpt, uit, ftu)..."
                              className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Niên khóa / Tốt nghiệp</label>
                              <input
                                type="text"
                                value={edu.year}
                                onChange={(e) => {
                                  const updated = [...formData.education];
                                  updated[idx] = { ...updated[idx], year: e.target.value };
                                  setFormData({ ...formData, education: updated });
                                }}
                                placeholder="2021 - 2025"
                                className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
                              />
                              <div className="flex flex-wrap gap-1 mt-1">
                                {EDUCATION_YEARS_PRESETS.slice(0, 4).map((yr) => (
                                  <button
                                    key={yr}
                                    type="button"
                                    onClick={() => {
                                      const updated = [...formData.education];
                                      updated[idx] = { ...updated[idx], year: yr };
                                      setFormData({ ...formData, education: updated });
                                    }}
                                    className="px-1.5 py-0.5 text-[10px] rounded bg-white hover:bg-emerald-50 text-slate-600 hover:text-emerald-800 border border-slate-200 transition cursor-pointer"
                                  >
                                    {yr}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">GPA / Xếp loại (tùy chọn)</label>
                              <input
                                type="text"
                                value={edu.gpa || ""}
                                onChange={(e) => {
                                  const updated = [...formData.education];
                                  updated[idx] = { ...updated[idx], gpa: e.target.value };
                                  setFormData({ ...formData, education: updated });
                                }}
                                placeholder="vd: 3.6/4.0 hoặc Loại Giỏi"
                                className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Tab 5: Kỹ năng, Chứng chỉ & Ngoại ngữ */}
                {activeTab === "skills" && (
                  <div className="p-5 space-y-5">
                    {/* Skills list */}
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 mb-2.5">
                        <Layers className="w-4 h-4 text-[#009951]" />
                        <span>Kỹ năng chuyên môn ({formData.skills.length})</span>
                      </h3>

                      <div className="flex items-center gap-2 mb-3">
                        <SmartAutocompleteInput
                          value={newSkill}
                          onChange={setNewSkill}
                          suggestions={ALL_SKILL_SUGGESTIONS}
                          onSelectItem={(val) => handleAddSkill(val)}
                          onEnterPress={() => handleAddSkill()}
                          clearOnSelect
                          placeholder="Gõ để chọn hoặc nhập kỹ năng (vd: React, SQL, Figma)..."
                          className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddSkill()}
                          className="px-3 py-2 bg-[#009951] text-white text-xs font-bold rounded-lg hover:bg-emerald-700 transition cursor-pointer shrink-0"
                        >
                          Thêm
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-2 bg-slate-50 rounded-lg border border-slate-200 min-h-[44px]">
                        {formData.skills.length === 0 ? (
                          <span className="text-[11px] text-slate-400 italic px-1">
                            Chưa có kỹ năng nào — bấm các gợi ý bên dưới để thêm nhanh.
                          </span>
                        ) : (
                          formData.skills.map((skill, idx) => (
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
                          ))
                        )}
                      </div>

                      {/* Smart Contextual Skill Suggestions */}
                      <div className="mt-3 p-3 rounded-xl bg-emerald-50/50 border border-emerald-200/80 space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[11px] font-bold text-emerald-950">
                            Gợi ý nhanh theo vị trí & nhóm ngành:
                          </span>
                        </div>
                        <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-none">
                          <button
                            type="button"
                            onClick={() => setActiveSkillCat("recommended")}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap cursor-pointer transition ${
                              activeSkillCat === "recommended"
                                ? "bg-emerald-700 text-white"
                                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                            }`}
                          >
                            Phù hợp vị trí
                          </button>
                          {SKILL_CATEGORIES.map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setActiveSkillCat(cat.id)}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap cursor-pointer transition ${
                                activeSkillCat === cat.id
                                  ? "bg-emerald-700 text-white"
                                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                              }`}
                            >
                              {cat.label}
                            </button>
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {(activeSkillCat === "recommended"
                            ? getContextualSkillSuggestions(formData.title, formData.skills)
                            : (SKILL_CATEGORIES.find((c) => c.id === activeSkillCat)?.skills || []).filter(
                                (s) => !formData.skills.some((ex) => ex.toLowerCase() === s.toLowerCase())
                              )
                          )
                            .slice(0, 12)
                            .map((suggestion) => (
                              <button
                                key={suggestion}
                                type="button"
                                onClick={() => handleAddSkill(suggestion)}
                                className="px-2 py-1 rounded-md bg-white hover:bg-emerald-100 text-slate-700 hover:text-emerald-900 border border-emerald-200/80 text-[11px] font-medium transition cursor-pointer"
                              >
                                + {suggestion}
                              </button>
                            ))}
                        </div>
                      </div>
                    </div>

                    {/* Certifications */}
                    <div className="pt-4 border-t border-slate-100">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 mb-2.5">
                        <Star className="w-4 h-4 text-amber-500" />
                        <span>Chứng chỉ quốc tế</span>
                      </h3>

                      <div className="flex items-center gap-2 mb-2.5">
                        <SmartAutocompleteInput
                          value={newCert}
                          onChange={setNewCert}
                          suggestions={CERTIFICATIONS_SUGGESTIONS}
                          onSelectItem={(val) => handleAddCert(val)}
                          onEnterPress={() => handleAddCert()}
                          clearOnSelect
                          placeholder="Gõ để chọn chứng chỉ (vd: IELTS, AWS, ACCA)..."
                          className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddCert()}
                          className="px-3 py-2 bg-[#009951] text-white text-xs font-bold rounded-lg hover:bg-emerald-700 transition cursor-pointer shrink-0"
                        >
                          Thêm
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1 mb-2.5">
                        {CERTIFICATIONS_SUGGESTIONS.slice(0, 6)
                          .filter((c) => !(formData.certifications || []).includes(c.value))
                          .map((c) => (
                            <button
                              key={c.value}
                              type="button"
                              onClick={() => handleAddCert(c.value)}
                              className="px-2 py-0.5 rounded bg-slate-100 hover:bg-amber-50 text-slate-600 hover:text-amber-800 border border-slate-200 text-[10.5px] cursor-pointer transition"
                            >
                              + {c.value}
                            </button>
                          ))}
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

                    {/* Languages */}
                    <div className="pt-4 border-t border-slate-100">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 mb-2.5">
                        <FileText className="w-4 h-4 text-sky-600" />
                        <span>Ngoại ngữ</span>
                      </h3>

                      <div className="flex items-center gap-2 mb-2.5">
                        <SmartAutocompleteInput
                          value={newLang}
                          onChange={setNewLang}
                          suggestions={LANGUAGES_SUGGESTIONS}
                          onSelectItem={(val) => handleAddLanguage(val)}
                          onEnterPress={() => handleAddLanguage()}
                          clearOnSelect
                          placeholder="Gõ để chọn ngoại ngữ (vd: Tiếng Anh IELTS 7.0, JLPT N2)..."
                          className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddLanguage()}
                          className="px-3 py-2 bg-[#009951] text-white text-xs font-bold rounded-lg hover:bg-emerald-700 transition cursor-pointer shrink-0"
                        >
                          Thêm
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1 mb-2.5">
                        {LANGUAGES_SUGGESTIONS.slice(0, 4)
                          .filter((l) => !(formData.languages || []).includes(l.value))
                          .map((l) => (
                            <button
                              key={l.value}
                              type="button"
                              onClick={() => handleAddLanguage(l.value)}
                              className="px-2 py-0.5 rounded bg-slate-100 hover:bg-sky-50 text-slate-600 hover:text-sky-800 border border-slate-200 text-[10.5px] cursor-pointer transition"
                            >
                              + {l.value}
                            </button>
                          ))}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {(formData.languages || []).map((langItem, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-sky-50/70 border border-sky-200 text-sky-900 text-xs rounded-md"
                          >
                            <span>{langItem}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveLanguage(idx)}
                              className="text-sky-500 hover:text-rose-500 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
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
                              value={proj.tech || proj.technologies || ""}
                              onChange={(e) => {
                                const updated = [...(formData.projects || [])];
                                updated[idx] = { ...updated[idx], tech: e.target.value, technologies: e.target.value };
                                setFormData({ ...formData, projects: updated });
                              }}
                              placeholder="React, Next.js, Node.js, AI..."
                              className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {TECH_STACK_SUGGESTIONS.slice(0, 8).map((tk) => (
                                <button
                                  key={tk}
                                  type="button"
                                  onClick={() => {
                                    const cur = (proj.tech || proj.technologies || "").trim();
                                    const next = cur
                                      ? cur.toLowerCase().includes(tk.toLowerCase())
                                        ? cur
                                        : `${cur}, ${tk}`
                                      : tk;
                                    const updated = [...(formData.projects || [])];
                                    updated[idx] = { ...updated[idx], tech: next, technologies: next };
                                    setFormData({ ...formData, projects: updated });
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-white hover:bg-emerald-50 border border-slate-200 text-[10px] text-slate-600 hover:text-emerald-800 cursor-pointer transition"
                                >
                                  + {tk}
                                </button>
                              ))}
                            </div>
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
            </div>

            {/* --------------------------------------------------- */}
            {/* Right Column: Live A4 Preview Studio Canvas */}
            {/* --------------------------------------------------- */}
            <div
              className={`flex-1 min-h-0 h-full bg-slate-200/70 rounded-2xl border border-slate-300/80 flex flex-col overflow-hidden shadow-inner cv-preview-column print:bg-white print:p-0 print:m-0 print:border-none print:shadow-none print:overflow-visible print:max-h-none print:static print:w-full ${
                mobileView === "form" ? "hidden lg:flex" : "flex"
              }`}
            >
              {/* Preview Header status with Zoom & Expand controls */}
              <div className="shrink-0 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs no-print cv-preview-status-bar">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="font-bold text-slate-800 text-xs sm:text-sm">Khổ chuẩn A4 • Cập nhật trực tiếp</span>
                </div>

                {/* Zoom Controls & Expand View */}
                <div className="flex items-center gap-2">
                  {/* Zoom buttons */}
                  <div className="flex items-center gap-1 bg-slate-100 border border-slate-200 rounded-lg p-0.5">
                    <button
                      type="button"
                      onClick={() => setPreviewZoom((z) => Math.max(75, z - 10))}
                      className="p-1 hover:bg-white rounded text-slate-600 transition cursor-pointer"
                      title="Thu nhỏ"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewZoom(100)}
                      className="px-2 py-0.5 text-xs font-bold text-slate-700 hover:bg-white rounded transition cursor-pointer"
                      title="Khôi phục kích thước 100%"
                    >
                      {previewZoom}%
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewZoom((z) => Math.min(130, z + 10))}
                      className="p-1 hover:bg-white rounded text-slate-600 transition cursor-pointer"
                      title="Phóng to"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Toggle Expand / Split */}
                  <button
                    type="button"
                    onClick={() => setIsExpandedPreview((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                      isExpandedPreview
                        ? "bg-[#009951] text-white border-emerald-700 shadow-2xs"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                    }`}
                    title={isExpandedPreview ? "Quay lại chế độ chia đôi" : "Mở rộng toàn màn hình bản in A4"}
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>{isExpandedPreview ? "Hiện form" : "Mở rộng A4"}</span>
                  </button>
                </div>
              </div>

              {/* The A4 Canvas Sheet Scroll Container */}
              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 lg:p-8 flex justify-center items-start print:block print:w-full print:p-0 print:overflow-visible">
                <div
                  id="cv-print-area"
                  style={{
                    transform: previewZoom !== 100 ? `scale(${previewZoom / 100})` : undefined,
                    transformOrigin: "top center",
                  }}
                  className="w-full max-w-[820px] transition-transform duration-200 print:transform-none shadow-2xl shadow-slate-900/15 rounded-md print:shadow-none print:max-w-none print:w-full print:m-0 print:p-0 bg-white"
                >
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
                  data={previewModalTemplate.demoData || DEFAULT_DEMO_CV}
                  templateId={previewModalTemplate.id}
                  accentColor={cardColors[previewModalTemplate.id] || accentColor}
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
                      onClick={() => {
                        setAccentColor(c.hex);
                        setCardColors((prev) => ({ ...prev, [previewModalTemplate.id]: c.hex }));
                      }}
                      className={`w-6 h-6 rounded-full border transition cursor-pointer flex items-center justify-center ${
                        (cardColors[previewModalTemplate.id] || accentColor) === c.hex
                          ? "ring-2 ring-zinc-950 scale-110"
                          : ""
                      }`}
                      style={{ backgroundColor: c.hex }}
                    >
                      {(cardColors[previewModalTemplate.id] || accentColor) === c.hex && (
                        <Check className="w-3.5 h-3.5 text-white" />
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewModalTemplate(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-600 hover:bg-zinc-100 transition cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const tpl = previewModalTemplate;
                    setPreviewModalTemplate(null);
                    if (tpl) {
                      handleDirectUseTemplate(tpl);
                    }
                  }}
                  className="px-5 py-2.5 bg-zinc-900 hover:bg-black text-white rounded-xl text-xs font-bold shadow-md shadow-zinc-950/20 transition cursor-pointer flex items-center gap-2"
                >
                  <Sparkles className="w-4 h-4 text-white" />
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
