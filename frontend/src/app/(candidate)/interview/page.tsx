"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useAppStore } from "@/store/useAppStore";
import { getMyInterviewSessionsApi } from "@/lib/api/interview";
import { getPublicJobApi, BackendJobResponse } from "@/lib/api/job";
import { InterviewSessionResponse } from "@/types";
import {
  MessageSquareCode,
  Sparkles,
  ArrowRight,
  BrainCircuit,
  Target,
  BarChart3,
  Clock,
  Play,
  Layers,
  Flame,
  Code,
  TrendingUp,
  Megaphone,
  Landmark,
  UserCheck,
  Crown,
  ChevronDown,
  Building2,
  Briefcase,
  History,
} from "lucide-react";

interface InterviewTrack {
  id: string;
  category: "all" | "tech" | "sales" | "marketing" | "finance" | "star" | "leadership";
  title: string;
  role: string;
  companyTarget: string;
  difficulty: "Tiêu chuẩn" | "Nâng cao" | "Thử thách";
  difficultyColor: string;
  questionsCount: number;
  estTime: string;
  skills: string[];
  description: string;
  hotBadge?: boolean;
}

export default function InterviewHubPage() {
  const { candidate, isAuthenticated } = useAppStore();
  const [selectedCategory, setSelectedCategory] = useState<
    "all" | "tech" | "sales" | "marketing" | "finance" | "star" | "leadership"
  >("all");
  const [language, setLanguage] = useState<"vi" | "en">("vi");
  const [isLangDropdownOpen, setIsLangDropdownOpen] = useState(false);
  const [recentSessions, setRecentSessions] = useState<InterviewSessionResponse[]>([]);
  const [totalSessionsCount, setTotalSessionsCount] = useState(0);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [jobCache, setJobCache] = useState<Record<string, BackendJobResponse>>({});

  useEffect(() => {
    if (!isAuthenticated) {
      setRecentSessions([]);
      setTotalSessionsCount(0);
      return;
    }
    let mounted = true;
    setLoadingSessions(true);
    getMyInterviewSessionsApi(0, 5)
      .then(async (page) => {
        if (!mounted) return;
        const rows = page?.content || [];
        setRecentSessions(rows);
        setTotalSessionsCount(page?.totalElements ?? rows.length);

        const jobIds = Array.from(new Set(rows.map((s) => s.jobId).filter(Boolean)));
        if (jobIds.length > 0) {
          const settled = await Promise.allSettled(
            jobIds.map(async (jid) => ({ jid, job: await getPublicJobApi(jid) }))
          );
          if (!mounted) return;
          const map: Record<string, BackendJobResponse> = {};
          settled.forEach((r) => {
            if (r.status === "fulfilled" && r.value?.job) {
              map[r.value.jid] = r.value.job;
            }
          });
          setJobCache(map);
        }
      })
      .catch(() => {
        if (mounted) {
          setRecentSessions([]);
          setTotalSessionsCount(0);
        }
      })
      .finally(() => {
        if (mounted) setLoadingSessions(false);
      });

    return () => {
      mounted = false;
    };
  }, [isAuthenticated]);

  // Tabs styled identically to the CV Builder page
  const TRACK_TABS = [
    { id: "all", label: "Tất cả", icon: Layers },
    { id: "tech", label: "Kỹ thuật & IT", icon: Code },
    { id: "sales", label: "Kinh doanh & B2B", icon: TrendingUp },
    { id: "marketing", label: "Marketing & Growth", icon: Megaphone },
    { id: "finance", label: "Tài chính & Ngân hàng", icon: Landmark },
    { id: "star", label: "Hành vi (STAR)", icon: UserCheck },
    { id: "leadership", label: "Lãnh đạo & PM", icon: Crown },
  ];

  const categoryMeta: Record<
    string,
    { name: string; highlight: string; description: string }
  > = {
    all: {
      name: "Toàn diện",
      highlight: "thích ứng thông minh",
      description:
        "Tuyển chọn các kịch bản phỏng vấn giả lập AI theo năng lực thực chiến, tự động phân tích Skill Gap so với JD tuyển dụng và đưa ra phản hồi đa chiều theo chuẩn STAR.",
    },
    tech: {
      name: "Kỹ thuật & CNTT",
      highlight: "chuyên sâu IT & AI",
      description:
        "Bộ câu hỏi kiểm tra tư duy thuật toán, cấu trúc dữ liệu, System Design và công nghệ mới (React, Next.js, Cloud, LLM) với độ sâu điều chỉnh theo từng câu trả lời.",
    },
    sales: {
      name: "Kinh doanh & Sales",
      highlight: "chốt Deal & Đàm phán",
      description:
        "Giả lập tình huống khách hàng khó tính, xử lý từ chối (Objection Handling), đàm phán hợp đồng B2B và chiến lược mở rộng thị trường.",
    },
    marketing: {
      name: "Marketing & Growth",
      highlight: "tăng trưởng đa kênh",
      description:
        "Phỏng vấn chiến lược Performance Marketing, Brand Awareness, tối ưu phễu chuyển đổi và phân tích chỉ số ROI/ROAS dữ liệu lớn.",
    },
    finance: {
      name: "Tài chính & Ngân hàng",
      highlight: "chuẩn mực kiểm toán & rủi ro",
      description:
        "Tập trung vào phân tích báo cáo tài chính, thẩm định rủi ro tín dụng, quản trị dòng tiền doanh nghiệp và các chuẩn mực kiểm toán quốc tế.",
    },
    star: {
      name: "Tình huống Hành vi (STAR)",
      highlight: "chuẩn quốc tế STAR",
      description:
        "Đánh giá năng lực xử lý xung đột, quản lý thời gian, khả năng thích nghi và giải quyết khủng hoảng theo phương pháp Situation - Task - Action - Result.",
    },
    leadership: {
      name: "Quản lý & Lãnh đạo",
      highlight: "chiến lược & quản trị con người",
      description:
        "Kịch bản quản trị mục tiêu OKRs/KPIs, giải quyết bài toán phân bổ nguồn lực, dẫn dắt đội ngũ kỹ thuật và ra quyết định trong điều kiện mơ hồ.",
    },
  };

  const activeMeta = categoryMeta[selectedCategory] || categoryMeta.all;

  // Curated Interview tracks for quick practice
  const PRACTICE_TRACKS: InterviewTrack[] = [
    {
      id: "track-1",
      category: "tech",
      title: "Senior Frontend & Web Architecture",
      role: "Senior Frontend Engineer",
      companyTarget: "FPT Software / Shopee / VNG",
      difficulty: "Nâng cao",
      difficultyColor: "bg-amber-100 text-amber-800 border-amber-200",
      questionsCount: 5,
      estTime: "15 - 20 phút",
      skills: ["React 19", "Next.js", "State Management", "Web Performance"],
      description: "Thử thách kiến trúc SSR/SSG, tối ưu Core Web Vitals và xử lý bất đồng bộ quy mô lớn.",
      hotBadge: true,
    },
    {
      id: "track-2",
      category: "tech",
      title: "AI Application & GenAI Integration",
      role: "AI / LLM Application Engineer",
      companyTarget: "Viettel AI / VNG / VinAI",
      difficulty: "Thử thách",
      difficultyColor: "bg-rose-100 text-rose-800 border-rose-200",
      questionsCount: 6,
      estTime: "20 - 25 phút",
      skills: ["LangChain", "RAG Pipeline", "Prompt Engineering", "Python"],
      description: "Kiểm tra kinh nghiệm xây dựng ứng dụng LLM, tối ưu hóa Context Window và đánh giá mô hình.",
      hotBadge: true,
    },
    {
      id: "track-3",
      category: "sales",
      title: "B2B Enterprise Account Manager",
      role: "Chuyên viên Khách hàng Doanh nghiệp",
      companyTarget: "MBBank / Techcombank / Viettel",
      difficulty: "Tiêu chuẩn",
      difficultyColor: "bg-emerald-100 text-emerald-800 border-emerald-200",
      questionsCount: 4,
      estTime: "12 - 15 phút",
      skills: ["Solution Selling", "Relationship Management", "Credit Appraisal"],
      description: "Tình huống tiếp cận doanh nghiệp lớn, xử lý cạnh tranh lãi suất và chốt hợp đồng hạn mức tín dụng.",
    },
    {
      id: "track-4",
      category: "marketing",
      title: "Growth & Performance Marketing Specialist",
      role: "Senior Growth Marketing",
      companyTarget: "MoMo / Grab / Tiki",
      difficulty: "Nâng cao",
      difficultyColor: "bg-amber-100 text-amber-800 border-amber-200",
      questionsCount: 5,
      estTime: "15 - 18 phút",
      skills: ["Data-driven Growth", "CAC/LTV Optimization", "A/B Testing"],
      description: "Bài toán tăng trưởng người dùng với ngân sách giới hạn và chiến lược giữ chân người dùng.",
    },
    {
      id: "track-5",
      category: "star",
      title: "Behavioral & Conflict Resolution (STAR)",
      role: "Phỏng vấn Tình huống & Thái độ",
      companyTarget: "Các tập đoàn đa quốc gia & Tech Giants",
      difficulty: "Tiêu chuẩn",
      difficultyColor: "bg-emerald-100 text-emerald-800 border-emerald-200",
      questionsCount: 4,
      estTime: "12 - 15 phút",
      skills: ["STAR Method", "Active Listening", "Problem Solving"],
      description: "Khai thác cách bạn xử lý khi bất đồng quan điểm với cấp trên và cách giải quyết áp lực tiến độ gấp.",
      hotBadge: true,
    },
    {
      id: "track-6",
      category: "leadership",
      title: "Technical Product Manager (TPM)",
      role: "Trưởng nhóm Sản phẩm Công nghệ",
      companyTarget: "Fintech & E-commerce Enterprises",
      difficulty: "Nâng cao",
      difficultyColor: "bg-amber-100 text-amber-800 border-amber-200",
      questionsCount: 5,
      estTime: "18 - 22 phút",
      skills: ["Product Roadmap", "Stakeholder Alignment", "Agile/Scrum"],
      description: "Xác định mức độ ưu tiên tính năng khi xung đột giữa mục tiêu kinh doanh và hạn chế công nghệ.",
    },
    {
      id: "track-7",
      category: "finance",
      title: "Financial & Credit Risk Analyst",
      role: "Chuyên viên Phân tích Tài chính & Rủi ro Tín dụng",
      companyTarget: "Vietcombank / Techcombank / MBBank",
      difficulty: "Nâng cao",
      difficultyColor: "bg-amber-100 text-amber-800 border-amber-200",
      questionsCount: 5,
      estTime: "15 - 20 phút",
      skills: ["Financial Modeling", "Credit Appraisal", "Risk Analysis", "IFRS"],
      description: "Phân tích báo cáo tài chính doanh nghiệp, đánh giá dòng tiền và thẩm định rủi ro hạn mức tín dụng.",
    },
  ];

  const filteredTracks = useMemo(() => {
    if (selectedCategory === "all") return PRACTICE_TRACKS;
    return PRACTICE_TRACKS.filter((t) => t.category === selectedCategory);
  }, [selectedCategory]);

  const features = [
    {
      icon: BrainCircuit,
      title: "Cá nhân hóa theo CV & JD",
      desc: "Câu hỏi không cố định, được AI sinh tự động dựa trên vị trí bạn ứng tuyển và hồ sơ cụ thể.",
    },
    {
      icon: Target,
      title: "Đào sâu vào Skill Gap",
      desc: "Hệ thống tự động phát hiện kỹ năng bạn còn thiếu để đặt câu hỏi thử thách, giúp bạn chuẩn bị tốt nhất.",
    },
    {
      icon: Sparkles,
      title: "Độ khó thích ứng (Adaptive)",
      desc: "Điều chỉnh độ sâu của câu hỏi tiếp theo dựa trên chất lượng và độ mạch lạc của câu trả lời trước đó.",
    },
    {
      icon: BarChart3,
      title: "Báo cáo Đánh giá Đa chiều",
      desc: "Chấm điểm từng câu hỏi theo chuẩn STAR kèm câu trả lời mẫu tham khảo và biểu đồ năng lực tổng hợp.",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50/50 pb-20">
      {/* Top Main Container styled consistently with CV page */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 w-full">
        {/* Breadcrumb matching CV page */}
        <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-4">
          <Link href="/" className="hover:text-[#00b14f] transition">
            Trang chủ
          </Link>
          <span>›</span>
          <span
            onClick={() => setSelectedCategory("all")}
            className="hover:text-zinc-900 transition cursor-pointer"
          >
            Luyện phỏng vấn AI
          </span>
          <span>›</span>
          <span className="text-slate-800 font-medium truncate">
            Giả lập phỏng vấn tiếng Việt {activeMeta.name} chuẩn 2026
          </span>
        </div>

        {/* Hero Header with Title & Cute 3D AI Robot Mascot (Interviewer Action) */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8 pt-1">
          <div className="max-w-3xl">
            {/* Header Badge */}
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-emerald-50/80 text-emerald-800 rounded-full text-xs font-bold mb-3 border border-emerald-200/80 shadow-2xs">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              <span>Giả lập phỏng vấn thích ứng thông minh</span>
              <span className="px-2 py-0.5 bg-[#009951] text-white text-[10px] font-bold rounded-full uppercase tracking-wider shadow-2xs">
                AI SIMULATOR
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-black text-slate-900 tracking-tight leading-tight">
              {`Luyện phỏng vấn cùng AI `}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#00875a] to-teal-600">
                {activeMeta.highlight}
              </span>
              {` chuẩn 2026`}
            </h1>

            <p className="mt-3 text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl font-normal">
              {activeMeta.description} Ứng viên{" "}
              <span className="font-semibold text-slate-800">
                {candidate?.name || "Ứng viên"}
              </span>{" "}
              được hệ thống tối ưu hóa câu hỏi thích ứng theo thời gian thực.
            </p>

            {/* Quick Action Button */}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link
                href={`/interview/new?language=${language}`}
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#009951] hover:bg-[#008043] text-white text-xs sm:text-sm font-bold rounded-full shadow-md shadow-emerald-600/20 transition hover:scale-[1.02] cursor-pointer"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>Bắt đầu buổi phỏng vấn mới</span>
              </Link>
              <Link
                href="/interview/history"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white hover:bg-emerald-50/70 text-slate-700 hover:text-[#00875a] text-xs sm:text-sm font-semibold rounded-full border border-slate-200/90 hover:border-emerald-200 shadow-2xs transition cursor-pointer"
              >
                <History className="w-4 h-4 text-[#00875a]" />
                <span>Lịch sử phỏng vấn</span>
              </Link>
              <a
                href="#how-it-works"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white hover:bg-emerald-50/70 text-slate-700 hover:text-[#00875a] text-xs sm:text-sm font-semibold rounded-full border border-slate-200/90 hover:border-emerald-200 shadow-2xs transition cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#00875a]" />
                <span>Cách thức hoạt động</span>
              </a>
            </div>
          </div>

          {/* Mascot Image on the right with Rich Hover Interaction */}
          <div className="shrink-0 flex items-center justify-center md:justify-end">
            <div className="relative group cursor-pointer">
              {/* Luminous aura on hover */}
              <div className="absolute -inset-3 bg-emerald-300/35 rounded-full blur-xl opacity-60 group-hover:opacity-100 transition-all duration-500 scale-95 group-hover:scale-110 pointer-events-none" />

              {/* Interactive Speech Bubble on Hover - auto-sized, no text overflow */}
              <div className="absolute -top-10 left-1/2 -translate-x-1/2 md:translate-x-0 md:left-auto md:right-0 w-max max-w-[calc(100vw-2.5rem)] px-4 py-2 bg-white/95 backdrop-blur-md rounded-2xl border border-zinc-200 shadow-xl flex items-center gap-2 text-xs font-bold text-slate-800 opacity-0 group-hover:opacity-100 translate-y-1.5 group-hover:translate-y-0 transition-all duration-300 pointer-events-none z-20 whitespace-nowrap">
                <span className="text-zinc-900 text-sm shrink-0">🎙️</span>
                <span>Sẵn sàng phỏng vấn 1-1 cùng mình chưa nào?</span>
                <span className="w-2.5 h-2.5 bg-white border-r border-b border-zinc-200 absolute -bottom-1.5 left-1/2 -translate-x-1/2 md:left-auto md:right-14 md:translate-x-0 rotate-45" />
              </div>

              <img
                src="/images/robot_interview_mascot.webp"
                alt="JobMatch AI Interview Specialist Mascot"
                className="w-32 h-32 sm:w-40 sm:h-40 lg:w-44 lg:h-44 object-contain drop-shadow-md select-none transition-all duration-300 group-hover:scale-110 group-hover:-translate-y-2 group-hover:-rotate-2 group-hover:drop-shadow-xl"
              />

              {/* Online pulse status badge */}
              <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-0.5 rounded-full bg-white/95 border border-emerald-200 shadow-xs flex items-center gap-1.5 text-[10px] font-bold text-emerald-900 group-hover:border-[#009951]/40 transition">
                <span className="w-2 h-2 rounded-full bg-[#009951] animate-pulse" />
                <span>AI Interviewer sẵn sàng</span>
              </div>
            </div>
          </div>
        </div>

        {/* Filter Bar: Style/Track Pills on Left & Language Dropdown on Right (Identical to CV page) */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 mb-8">
          {/* Track Pill Buttons */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            {TRACK_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = selectedCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedCategory(tab.id as InterviewTrack["category"])}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    isActive
                      ? "bg-zinc-900 text-white shadow-md"
                      : "bg-white text-slate-600 border border-slate-200 hover:border-slate-300 hover:bg-zinc-50"
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? "text-white" : "text-zinc-900"}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Right: Language Dropdown */}
          <div className="relative shrink-0 self-end sm:self-auto">
            <button
              type="button"
              onClick={() => setIsLangDropdownOpen(!isLangDropdownOpen)}
              className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-white border border-slate-200 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 transition cursor-pointer"
            >
              <span>{language === "vi" ? "🇻🇳 Tiếng Việt" : "🇬🇧 English"}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {isLangDropdownOpen && (
              <div className="absolute right-0 mt-1.5 w-40 bg-white rounded-2xl border border-slate-200 shadow-lg py-1.5 z-30">
                <button
                  type="button"
                  onClick={() => {
                    setLanguage("vi");
                    setIsLangDropdownOpen(false);
                  }}
                  className={`w-full text-left px-3.5 py-2 text-xs flex items-center gap-2 hover:bg-slate-50 transition ${
                    language === "vi" ? "font-bold text-zinc-950" : "text-slate-700"
                  }`}
                >
                  <span>🇻🇳</span>
                  <span>Tiếng Việt</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLanguage("en");
                    setIsLangDropdownOpen(false);
                  }}
                  className={`w-full text-left px-3.5 py-2 text-xs flex items-center gap-2 hover:bg-slate-50 transition ${
                    language === "en" ? "font-bold text-zinc-950" : "text-slate-700"
                  }`}
                >
                  <span>🇬🇧</span>
                  <span>English</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Practice Tracks Grid */}
        <div className="mb-12">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <span>Kịch bản phỏng vấn gợi ý</span>
              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold">
                {filteredTracks.length} kịch bản
              </span>
            </h2>
            <Link
              href="/interview/new"
              className="text-xs font-bold text-zinc-900 hover:underline flex items-center gap-1"
            >
              <span>Tùy chỉnh kịch bản theo JD riêng</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredTracks.map((track) => (
              <div
                key={track.id}
                className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs hover:shadow-md hover:border-zinc-300 transition-all duration-200 flex flex-col justify-between group relative overflow-hidden"
              >
                {/* Hot Badge */}
                {track.hotBadge && (
                  <div className="absolute top-4 right-4">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-50 text-rose-600 border border-rose-200 shadow-2xs">
                      <Flame className="w-3 h-3 fill-rose-500 text-rose-500" />
                      <span>PHỔ BIẾN</span>
                    </span>
                  </div>
                )}

                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${track.difficultyColor}`}>
                      {track.difficulty}
                    </span>
                    <span className="text-[11px] text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>{track.estTime}</span>
                    </span>
                  </div>

                  <h3 className="font-bold text-sm sm:text-base text-slate-900 group-hover:text-black transition-colors line-clamp-1">
                    {track.title}
                  </h3>

                  <p className="text-xs text-slate-500 font-medium mt-1 flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-slate-400" />
                    <span>{track.role}</span>
                  </p>

                  <p className="text-[11px] text-zinc-600 font-medium mt-1 flex items-center gap-1">
                    <Building2 className="w-3 h-3 text-zinc-500" />
                    <span className="truncate">Doanh nghiệp: {track.companyTarget}</span>
                  </p>

                  <p className="text-xs text-slate-600 leading-relaxed mt-3 line-clamp-2">
                    {track.description}
                  </p>

                  {/* Skills tags */}
                  <div className="flex flex-wrap items-center gap-1.5 mt-3 pt-3 border-t border-slate-100">
                    {track.skills.map((skill, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded-md text-[10px] font-semibold"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">
                    {track.questionsCount} câu hỏi thích ứng
                  </span>
                  <Link
                    href={`/interview/new?track=${track.id}&language=${language}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-900 text-zinc-900 hover:text-white text-xs font-bold transition shadow-2xs group-hover:shadow"
                  >
                    <span>Luyện tập ngay</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 4 Key Pillars (How it works) */}
        <div id="how-it-works" className="mb-12 scroll-mt-24">
          <div className="text-center max-w-2xl mx-auto mb-8">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Cách thức hoạt động thông minh của JobMatch
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1.5">
              Quy trình AI phỏng vấn chuẩn hóa quốc tế giúp bạn tự tin chinh phục mọi vòng tuyển dụng
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {features.map((f, i) => {
              const Icon = f.icon;
              return (
                <div
                  key={i}
                  className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-2xs hover:border-zinc-300 hover:shadow-xs transition group"
                >
                  <div className="w-11 h-11 rounded-2xl bg-zinc-100 text-zinc-900 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform border border-zinc-200">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-bold text-sm text-slate-900 mb-1.5">{f.title}</h3>
                  <p className="text-xs text-slate-500 leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Sessions (Live from Backend API) */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">Lịch sử phỏng vấn gần đây</h2>
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-500 font-medium">
                {totalSessionsCount > 0 ? `${totalSessionsCount} buổi đã lưu` : "Chưa có buổi nào"}
              </span>
              {totalSessionsCount > 0 && (
                <Link
                  href="/interview/history"
                  className="text-xs font-bold text-zinc-900 hover:underline flex items-center gap-1"
                >
                  <span>Xem tất cả</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          </div>

          {loadingSessions ? (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center text-xs text-slate-500">
              Đang tải lịch sử phỏng vấn của bạn...
            </div>
          ) : recentSessions.length === 0 ? (
            <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-zinc-100 text-zinc-600 flex items-center justify-center mx-auto">
                <MessageSquareCode className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-slate-800">
                {isAuthenticated
                  ? "Bạn chưa thực hiện buổi phỏng vấn AI nào"
                  : "Đăng nhập để lưu và theo dõi lịch sử phỏng vấn của bạn"}
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Bắt đầu buổi phỏng vấn đầu tiên để AI đánh giá theo 5 tiêu chí Rubric và đề xuất cải thiện cụ thể.
              </p>
              <Link
                href={`/interview/new?language=${language}`}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#009951] hover:bg-[#008043] text-white text-xs font-bold rounded-full transition"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>Bắt đầu phỏng vấn đầu tiên</span>
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {recentSessions.map((s) => {
                const job = jobCache[s.jobId];
                const isActive = s.status === "ACTIVE" || s.status === "PENDING";
                const scorePct =
                  s.overallScore !== null && s.overallScore !== undefined
                    ? Math.round(s.overallScore <= 1 ? s.overallScore * 100 : s.overallScore)
                    : null;
                const formattedDate = s.createdAt
                  ? new Intl.DateTimeFormat("vi-VN", {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    }).format(new Date(s.createdAt))
                  : "N/A";

                return (
                  <div
                    key={s.id}
                    className="bg-white rounded-3xl border border-slate-200/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs hover:shadow-xs hover:border-[#009951]/40 transition"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-[#00875a] flex items-center justify-center shrink-0 border border-emerald-200/80 shadow-2xs">
                        <MessageSquareCode className="w-6 h-6" />
                      </div>
                      <div>
                        <h3 className="font-bold text-sm text-slate-900">
                          {job?.title || `Phiên phỏng vấn #${s.id.slice(0, 8)}`}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {job?.companyName || "Phỏng vấn luyện tập AI"}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-2 flex-wrap">
                          <Clock className="w-3 h-3" />
                          <span>{formattedDate}</span>
                          <span>•</span>
                          <span>{s.maxQuestions ? `${s.maxQuestions} câu hỏi` : "Đánh giá thích ứng AI"}</span>
                          <span>•</span>
                          <span className={isActive ? "text-amber-600 font-semibold" : "text-emerald-600 font-semibold"}>
                            {isActive
                              ? "Đang diễn ra"
                              : s.status === "COMPLETED"
                              ? "Hoàn thành"
                              : s.status}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 self-end sm:self-auto">
                      <div className="text-right">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">
                          Điểm tổng kết
                        </span>
                        <span className="text-xl font-black text-zinc-950">
                          {scorePct !== null ? `${scorePct}/100` : "--"}
                        </span>
                      </div>

                      <Link
                        href={isActive ? `/interview/${s.id}` : `/interview/${s.id}/report`}
                        className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-2xl transition ${
                          isActive
                            ? "bg-amber-500 hover:bg-amber-600 text-white"
                            : "bg-slate-100 hover:bg-[#009951] hover:text-white text-slate-800"
                        }`}
                      >
                        <span>{isActive ? "Tiếp tục phỏng vấn" : "Xem báo cáo chi tiết"}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
