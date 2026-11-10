"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Job, MatchBreakdown } from "@/types";
import { listPublicJobsApi, listJobRequirementsApi } from "@/lib/api/job";
import { getJobMatchApi } from "@/lib/api/match";
import { adaptBackendJob, parseJobDescriptionSections } from "@/lib/adapters/jobAdapter";
import { useAppStore } from "@/store/useAppStore";
import { formatSalary, formatDate } from "@/lib/utils";
import { MatchScoreCard } from "@/components/candidate/MatchScoreCard";
import { SkillGapView } from "@/components/candidate/SkillGapView";
import { CareerCoachingCard } from "@/components/candidate/CareerCoachingCard";
import { ApplyModal } from "@/components/candidate/ApplyModal";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Search,
  MapPin,
  Briefcase,
  Bookmark,
  Sparkles,
  DollarSign,
  Clock,
  Send,
  BookOpen,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  CheckCircle2,
  Users,
  Building2,
  Share2,
  ExternalLink,
  Award,
  Gift,
  Check,
  Filter,
  ArrowUpDown,
  FileText,
} from "lucide-react";

function JobsPageContent() {
  const searchParams = useSearchParams();
  const queryParam = searchParams.get("query") || "";
  const jobIdParam = searchParams.get("jobId") || "";
  const filterParam = searchParams.get("filter") || "";

  const [jobs, setJobs] = useState<(Job & { matchScore: number; matchExplanation?: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedJob, setSelectedJob] = useState<(Job & { matchScore: number; matchExplanation?: string }) | null>(null);
  const [matchAnalysis, setMatchAnalysis] = useState<MatchBreakdown | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);

  // Responsive mobile view tab (list vs detail)
  const [mobileView, setMobileView] = useState<"list" | "detail">("list");

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [locationFilter, setLocationFilter] = useState("Tất cả địa điểm");
  const [workplaceFilter, setWorkplaceFilter] = useState("Tất cả");
  const [minScoreFilter, setMinScoreFilter] = useState<number>(0);
  const [onlySaved, setOnlySaved] = useState(filterParam === "saved");
  const [scoreSortOrder, setScoreSortOrder] = useState<"desc" | "asc">("desc");

  // Detail View Tab
  const [activeTab, setActiveTab] = useState<"desc" | "match" | "gap">("desc");

  // Apply Modal state
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [appliedSuccess, setAppliedSuccess] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [previewCvId, setPreviewCvId] = useState<string | null>(null);
  const [refreshingScore, setRefreshingScore] = useState(false);

  const { language, savedJobIds, toggleSaveJob, appliedJobIds, syncAppliedJobs, cvs } = useAppStore();
  const isEn = language === "en";

  useEffect(() => {
    syncAppliedJobs();
  }, [syncAppliedJobs]);

  useEffect(() => {
    setPreviewCvId(null);
  }, [selectedJob?.id]);

  useEffect(() => {
    if (filterParam === "saved") {
      setOnlySaved(true);
    }
  }, [filterParam]);

  useEffect(() => {
    if (queryParam) {
      setSearchQuery(queryParam);
    }
  }, [queryParam]);

  const loadJobs = async () => {
    setLoading(true);
    try {
      const pageRes = await listPublicJobsApi({
        keyword: searchQuery || queryParam,
        location: locationFilter === "Tất cả địa điểm" ? undefined : locationFilter,
        size: 100,
      });

      if (pageRes && pageRes.content) {
        // Fetch real AI match scores for jobs in parallel
        const adaptedJobs: (Job & { matchScore: number; matchExplanation?: string })[] = await Promise.all(
          pageRes.content.map(async (bJob) => {
            const adapted = adaptBackendJob(bJob);
            try {
              const matchRes = await getJobMatchApi(bJob.id, undefined, false, language);
              if (matchRes && matchRes.overallScore !== undefined && matchRes.overallScore !== null) {
                const s = Number(matchRes.overallScore);
                const normalized = s <= 1 ? Math.round(s * 100) : Math.round(s);
                return {
                  ...adapted,
                  matchScore: normalized,
                  matchExplanation: matchRes.explanation,
                };
              }
            } catch {
              // Graceful fallback
            }
            return {
              ...adapted,
              matchScore: 70,
            };
          })
        );

        // Sort jobs by matchScore: highest first by default ("desc") or lowest first ("asc")
        adaptedJobs.sort((a, b) =>
          scoreSortOrder === "desc" ? b.matchScore - a.matchScore : a.matchScore - b.matchScore
        );

        let filtered = adaptedJobs;
        if (minScoreFilter > 0) {
          filtered = filtered.filter((j) => j.matchScore >= minScoreFilter);
        }
        if (workplaceFilter !== "Tất cả") {
          filtered = filtered.filter((j) => j.workplaceType === workplaceFilter);
        }
        if (onlySaved) {
          filtered = filtered.filter((j) => savedJobIds.includes(j.id));
        }

        setJobs(filtered);
        if (filtered.length > 0) {
          if (jobIdParam) {
            const target = filtered.find((j) => j.id === jobIdParam);
            setSelectedJob(target || filtered[0]);
          } else {
            // When entering, always highlight the highest match score job (filtered[0])
            setSelectedJob(filtered[0]);
          }
        } else {
          setSelectedJob(null);
        }
        setLoading(false);
        return;
      }
    } catch {
      // Backend error
    }

    setJobs([]);
    setSelectedJob(null);
    setLoading(false);
  };

  useEffect(() => {
    loadJobs();
  }, [searchQuery, queryParam, locationFilter, workplaceFilter, minScoreFilter, jobIdParam, onlySaved, savedJobIds, language]);

  // Re-sort existing jobs immediately when user changes score sort order
  useEffect(() => {
    setJobs((prevJobs) => {
      const sorted = [...prevJobs].sort((a, b) =>
        scoreSortOrder === "desc" ? b.matchScore - a.matchScore : a.matchScore - b.matchScore
      );
      if (sorted.length > 0 && !jobIdParam) {
        setSelectedJob(sorted[0]);
      }
      return sorted;
    });
  }, [scoreSortOrder]);

  useEffect(() => {
    if (selectedJob) {
      setAnalysisLoading(true);

      const fetchDetail = async () => {
        try {
          const isAlreadyApplied = appliedJobIds.includes(selectedJob.id);
          const effectiveCvId = isAlreadyApplied ? undefined : (previewCvId || undefined);

          const [reqs, matchResult] = await Promise.all([
            listJobRequirementsApi(selectedJob.id).catch(() => []),
            getJobMatchApi(selectedJob.id, effectiveCvId, false, language).catch(() => null),
          ]);

          if (reqs && reqs.length > 0) {
            setSelectedJob((prev) => {
              if (!prev || prev.id !== selectedJob.id) return prev;
              const reqSkills = reqs.filter((r) => r.isRequired).map((r) => r.name);
              const prefSkills = reqs.filter((r) => !r.isRequired).map((r) => r.name);
              const allReqs = reqs.map((r) => r.name + (r.minimumYears ? ` (${r.minimumYears}+ năm)` : ""));
              return {
                ...prev,
                skillsRequired: reqSkills.length > 0 ? reqSkills : prev.skillsRequired,
                skillsPreferred: prefSkills.length > 0 ? prefSkills : prev.skillsPreferred,
                requirements: allReqs.length > 0 ? allReqs : prev.requirements,
              };
            });
          }

          if (matchResult && matchResult.overallScore !== undefined) {
            const overall = Number(matchResult.overallScore);
            const normalizedScore = overall <= 1 ? Math.round(overall * 100) : Math.round(overall);

            // Strictly take the real response from API - NO mock, NO fallback slicing
            const realMatched: string[] = Array.isArray(matchResult.matchedSkills)
              ? matchResult.matchedSkills
              : (Array.isArray((matchResult as any).matched_skills) ? (matchResult as any).matched_skills : []);
            const realMissing: string[] = Array.isArray(matchResult.missingSkills)
              ? matchResult.missingSkills
              : (Array.isArray((matchResult as any).missing_skills) ? (matchResult as any).missing_skills : []);

            const subSkill = matchResult.skillScore !== undefined && matchResult.skillScore !== null
              ? Math.round(Number(matchResult.skillScore) <= 1 ? Number(matchResult.skillScore) * 100 : Number(matchResult.skillScore))
              : normalizedScore;
            const subExp = matchResult.experienceScore !== undefined && matchResult.experienceScore !== null
              ? Math.round(Number(matchResult.experienceScore) <= 1 ? Number(matchResult.experienceScore) * 100 : Number(matchResult.experienceScore))
              : normalizedScore;
            const subEdu = matchResult.educationScore !== undefined && matchResult.educationScore !== null
              ? Math.round(Number(matchResult.educationScore) <= 1 ? Number(matchResult.educationScore) * 100 : Number(matchResult.educationScore))
              : undefined;

            const breakdown: MatchBreakdown = {
              overallScore: normalizedScore,
              categoryScores: {
                skills: subSkill,
                experience: subExp,
                education: subEdu ?? 100,
                certifications: 100,
                language: 100,
              },
              matchedSkills: realMatched,
              missingSkills: realMissing,
              relevantExperienceSummary: isEn
                ? "Your experience and skills have been matched via AI Vector Matching & Explainable Fast Match."
                : "Kinh nghiệm và kỹ năng của bạn đã được đối sánh qua AI Vector Matching & Explainable Fast Match.",
              explanation: matchResult.explanation || (isEn ? `Match score reaches ${normalizedScore}%.` : `Độ tương thích đạt ${normalizedScore}%.`),
              skillGapAnalysis: realMissing.map((s) => ({
                missingSkill: s,
                importance: "Medium",
                recommendation: isEn
                  ? `Acquire hands-on knowledge of ${s} to optimize your match score.`
                  : `Bổ sung kiến thức thực tế về ${s} để đạt điểm tương thích tối đa.`,
              })),
              interviewPreparationTips: isEn
                ? [
                    "Review architecture and hands-on experience with core required skills.",
                    "Focus on situational questions related to performance optimization and system design.",
                  ]
                : [
                    "Chuẩn bị kỹ phần kiến trúc và kinh nghiệm thực chiến với các kỹ năng cốt lõi.",
                    "Tập trung trả lời các câu hỏi tình huống liên quan đến tối ưu hóa hiệu năng.",
                  ],
            };
            setMatchAnalysis(breakdown);
            setSelectedJob((prev) => (prev ? { ...prev, matchScore: normalizedScore } : null));
            setJobs((prevJobs) =>
              prevJobs.map((j) => (j.id === selectedJob.id ? { ...j, matchScore: normalizedScore } : j))
            );
            setAnalysisLoading(false);
            return;
          }

          // Fallback only when match calculation failed or no response from AI
          setMatchAnalysis({
            overallScore: 0,
            matchedSkills: [],
            missingSkills: [],
            relevantExperienceSummary: "",
            explanation: isEn
              ? `No AI match analysis available yet for ${selectedJob.title}.`
              : `Chưa có dữ liệu phân tích tương thích AI cho vị trí ${selectedJob.title}.`,
            skillGapAnalysis: [],
            interviewPreparationTips: [],
          });
          setAnalysisLoading(false);
        } catch {
          setAnalysisLoading(false);
        }
      };

      fetchDetail();
    }
  }, [selectedJob?.id, previewCvId, appliedJobIds, language]);

  const handleShare = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard?.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handleRefreshMatchScore = async () => {
    if (!selectedJob) return;
    setRefreshingScore(true);
    try {
      const isAlreadyApplied = appliedJobIds.includes(selectedJob.id);
      const effectiveCvId = isAlreadyApplied ? undefined : (previewCvId || undefined);
      const matchResult = await getJobMatchApi(selectedJob.id, effectiveCvId, true, language);
      if (matchResult && matchResult.overallScore !== undefined) {
        const overall = Number(matchResult.overallScore);
        const normalizedScore = overall <= 1 ? Math.round(overall * 100) : Math.round(overall);
        const realMatched: string[] = Array.isArray(matchResult.matchedSkills)
          ? matchResult.matchedSkills
          : (Array.isArray((matchResult as any).matched_skills) ? (matchResult as any).matched_skills : []);
        const realMissing: string[] = Array.isArray(matchResult.missingSkills)
          ? matchResult.missingSkills
          : (Array.isArray((matchResult as any).missing_skills) ? (matchResult as any).missing_skills : []);

        const subSkill = matchResult.skillScore !== undefined && matchResult.skillScore !== null
          ? Math.round(Number(matchResult.skillScore) <= 1 ? Number(matchResult.skillScore) * 100 : Number(matchResult.skillScore))
          : normalizedScore;
        const subExp = matchResult.experienceScore !== undefined && matchResult.experienceScore !== null
          ? Math.round(Number(matchResult.experienceScore) <= 1 ? Number(matchResult.experienceScore) * 100 : Number(matchResult.experienceScore))
          : normalizedScore;
        const subEdu = matchResult.educationScore !== undefined && matchResult.educationScore !== null
          ? Math.round(Number(matchResult.educationScore) <= 1 ? Number(matchResult.educationScore) * 100 : Number(matchResult.educationScore))
          : undefined;

        const breakdown: MatchBreakdown = {
          overallScore: normalizedScore,
          categoryScores: {
            skills: subSkill,
            experience: subExp,
            education: subEdu ?? 100,
            certifications: 100,
            language: 100,
          },
          matchedSkills: realMatched,
          missingSkills: realMissing,
          relevantExperienceSummary: isEn
            ? "Your experience and skills have been matched via AI Vector Matching & Explainable Fast Match."
            : "Kinh nghiệm và kỹ năng của bạn đã được đối sánh qua AI Vector Matching & Explainable Fast Match.",
          explanation: matchResult.explanation || (isEn ? `Match score reaches ${normalizedScore}%.` : `Độ tương thích đạt ${normalizedScore}%.`),
          skillGapAnalysis: realMissing.map((s) => ({
            missingSkill: s,
            importance: "Medium",
            recommendation: isEn
              ? `Acquire hands-on knowledge of ${s} to optimize your match score.`
              : `Bổ sung kiến thức thực tế về ${s} để đạt điểm tương thích tối đa.`,
          })),
          interviewPreparationTips: isEn
            ? [
                "Review architecture and hands-on experience with core required skills.",
                "Focus on situational questions related to performance optimization and system design.",
              ]
            : [
                "Chuẩn bị kỹ phần kiến trúc và kinh nghiệm thực chiến với các kỹ năng cốt lõi.",
                "Tập trung trả lời các câu hỏi tình huống liên quan đến tối ưu hóa hiệu năng.",
              ],
        };
        setMatchAnalysis(breakdown);
        setSelectedJob((prev) => (prev ? { ...prev, matchScore: normalizedScore } : null));
        setJobs((prevJobs) =>
          prevJobs.map((j) => (j.id === selectedJob.id ? { ...j, matchScore: normalizedScore } : j))
        );
      }
    } finally {
      setRefreshingScore(false);
    }
  };

  // Cleanly parse and structure sections for the selected job to ensure no raw headers or duplicate sections
  const jobSections = useMemo(() => {
    if (!selectedJob) return null;

    const parsed = parseJobDescriptionSections(selectedJob.description || "");

    // 1. Summary: prefer roleSummary, or parsed summary, or first line (no markdown headers!)
    const summary =
      (selectedJob.roleSummary && selectedJob.roleSummary !== selectedJob.title
        ? selectedJob.roleSummary
        : parsed.summary) ||
      (selectedJob.description
        ? selectedJob.description.split("\n")[0].replace(/^[#•\-\*\+]\s*/, "").trim()
        : "Chưa có mô tả chi tiết.");

    // 2. Responsibilities: only clean responsibility bullet points
    const rawResp =
      parsed.responsibilities.length > 0
        ? parsed.responsibilities
        : (selectedJob.responsibilities || []);

    const responsibilities = rawResp
      .map((r) => r.replace(/^[•\-\*\+]\s*/, "").replace(/^\d+[\.\)]\s*/, "").trim())
      .filter(
        (r) =>
          r.length > 0 &&
          !r.startsWith("#") &&
          !/^(?:trách nhiệm|yêu cầu|quyền lợi|mô tả)/i.test(r) &&
          r !== summary
      );

    // 3. Requirements: unified list without headers
    const rawReqs =
      selectedJob.requirements && selectedJob.requirements.length > 0
        ? selectedJob.requirements
        : parsed.requirements.length > 0
        ? parsed.requirements
        : [];

    const requirements = rawReqs
      .map((r) => r.replace(/^[•\-\*\+]\s*/, "").replace(/^\d+[\.\)]\s*/, "").trim())
      .filter(
        (r) =>
          r.length > 0 &&
          !r.startsWith("#") &&
          !/^(?:trách nhiệm|yêu cầu|quyền lợi|mô tả)/i.test(r)
      );

    // Distinct skills that are NOT already represented in requirements
    const skills = selectedJob.skillsRequired || [];
    const distinctSkillTags = skills.filter(
      (s) =>
        s.trim().length > 0 &&
        !requirements.some((r) => {
          const rLow = r.toLowerCase().trim();
          const sLow = s.toLowerCase().trim();
          return rLow === sLow || rLow.includes(sLow) || sLow.includes(rLow);
        })
    );

    // 4. Benefits
    const rawBenefits =
      parsed.benefits.length > 0
        ? parsed.benefits
        : (selectedJob.benefits && selectedJob.benefits.length > 0
            ? selectedJob.benefits
            : [
                "Thưởng tháng 13 + thưởng hiệu quả kinh doanh dự án",
                "Bảo hiểm sức khỏe cao cấp cho nhân viên và người thân",
                "Môi trường công nghệ hiện đại, khuyến khích ứng dụng GenAI",
                "Trợ cấp đào tạo và thi chứng chỉ quốc tế",
              ]);

    const benefits = rawBenefits
      .map((b) => b.replace(/^[•\-\*\+★]\s*/, "").trim())
      .filter((b) => b.length > 0 && !b.startsWith("#") && !/^(?:quyền lợi|chế độ)/i.test(b));

    return {
      summary,
      responsibilities: responsibilities.length > 0 ? responsibilities : ["Tham gia thực hiện công việc chuyên môn theo phân công."],
      requirements: requirements.length > 0 ? requirements : (skills.length > 0 ? skills : ["Có tinh thần trách nhiệm và sẵn sàng học hỏi."]),
      distinctSkillTags,
      benefits: benefits.length > 0 ? benefits : ["Chế độ đãi ngộ cạnh tranh theo năng lực."],
    };
  }, [selectedJob]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 w-full flex-1 flex flex-col">
      {/* Search & Filter Header (LinkedIn / TopCV Unified Console) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-2 sm:p-2.5 mb-6">
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2">
          {/* Keyword Search */}
          <div className="flex-1 relative flex items-center min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
            <input
              type="text"
              placeholder="Chức danh, từ khóa hoặc kỹ năng (React, Next.js, AI...)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  loadJobs();
                }
              }}
              className="w-full pl-10 pr-3 py-2.5 text-xs sm:text-sm bg-transparent border-0 focus:ring-0 outline-none text-slate-900 placeholder:text-slate-400 font-medium"
            />
          </div>

          <div className="hidden md:block w-px h-8 bg-slate-200" />

          {/* Location Dropdown */}
          <div className="md:w-52 relative flex items-center">
            <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
            <select
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm bg-transparent border-0 focus:ring-0 outline-none text-slate-700 font-medium cursor-pointer"
            >
              <option value="Tất cả địa điểm">Tất cả địa điểm</option>
              <option value="Hồ Chí Minh">TP. Hồ Chí Minh</option>
              <option value="Hà Nội">Hà Nội</option>
              <option value="Remote">Làm việc từ xa (Remote)</option>
            </select>
          </div>

          <div className="hidden md:block w-px h-8 bg-slate-200" />

          {/* Workplace Dropdown */}
          <div className="md:w-48 relative flex items-center">
            <Briefcase className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
            <select
              value={workplaceFilter}
              onChange={(e) => setWorkplaceFilter(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm bg-transparent border-0 focus:ring-0 outline-none text-slate-700 font-medium cursor-pointer"
            >
              <option value="Tất cả">Tất cả hình thức</option>
              <option value="On-site">Tại văn phòng</option>
              <option value="Hybrid">Linh hoạt (Hybrid)</option>
              <option value="Remote">Từ xa (Remote)</option>
            </select>
          </div>

          {/* Primary CTA Search Button */}
          <button
            type="button"
            onClick={loadJobs}
            className="flex items-center justify-center gap-2 py-2.5 px-6 rounded-xl bg-zinc-900 hover:bg-black text-white text-xs sm:text-sm font-semibold shadow-xs hover:shadow transition cursor-pointer shrink-0"
          >
            <Search className="w-4 h-4" />
            <span>Tìm việc</span>
          </button>
        </div>

        {/* Quick Filter Tags */}
        <div className="flex items-center gap-2 mt-2 pt-2 border-t border-zinc-100 text-xs overflow-x-auto pb-1 scrollbar-none flex-nowrap">
          <span className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider mr-1 flex items-center gap-1 shrink-0">
            <Filter className="w-3 h-3" /> Lọc nhanh:
          </span>

          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setLocationFilter("Tất cả địa điểm");
              setWorkplaceFilter("Tất cả");
              setMinScoreFilter(0);
              setOnlySaved(false);
            }}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer shrink-0 ${
              !onlySaved && minScoreFilter === 0 && locationFilter === "Tất cả địa điểm" && workplaceFilter === "Tất cả"
                ? "bg-zinc-900 text-white border-zinc-900"
                : "bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-zinc-100"
            }`}
          >
            Tất cả ({jobs.length})
          </button>

          <button
            type="button"
            onClick={() => setOnlySaved(!onlySaved)}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer shrink-0 ${
              onlySaved
                ? "bg-zinc-900 text-white border-zinc-900 shadow-2xs font-bold"
                : "bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-zinc-100"
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${onlySaved ? "fill-white text-white" : "text-zinc-500"}`} />
            <span>Việc đã lưu ({savedJobIds.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setMinScoreFilter(minScoreFilter === 85 ? 0 : 85)}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer shrink-0 ${
              minScoreFilter === 85
                ? "bg-zinc-900 text-white border-zinc-900 shadow-xs"
                : "bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100"
            }`}
          >
            <Sparkles className="w-3 h-3 text-amber-500" />
            <span>Độ phù hợp AI &ge; 85%</span>
          </button>

          <button
            type="button"
            onClick={() => setWorkplaceFilter(workplaceFilter === "Hybrid" ? "Tất cả" : "Hybrid")}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer shrink-0 ${
              workplaceFilter === "Hybrid"
                ? "bg-zinc-900 text-white border-zinc-900 shadow-2xs"
                : "bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-zinc-100"
            }`}
          >
            Làm việc Hybrid
          </button>

          <button
            type="button"
            onClick={() => setWorkplaceFilter(workplaceFilter === "Remote" ? "Tất cả" : "Remote")}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer shrink-0 ${
              workplaceFilter === "Remote"
                ? "bg-zinc-900 text-white border-zinc-900 shadow-2xs"
                : "bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-zinc-100"
            }`}
          >
            Làm việc từ xa (Remote)
          </button>

          <span className="ml-auto text-xs font-medium text-zinc-600 bg-zinc-50 px-2.5 py-0.5 rounded-full border border-zinc-200/80 hidden sm:inline-flex items-center gap-1 shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 text-zinc-700" />
            100% Tin tuyển dụng đã kiểm duyệt
          </span>
        </div>
      </div>

      {/* Mobile View Switcher (Only visible on < lg screens) */}
      <div className="lg:hidden flex items-center p-1 bg-zinc-100 rounded-2xl mb-4 text-xs font-bold border border-zinc-200/80">
        <button
          type="button"
          onClick={() => setMobileView("list")}
          className={`flex-1 py-2.5 rounded-xl text-center transition cursor-pointer ${
            mobileView === "list"
              ? "bg-white text-zinc-900 shadow-xs border border-zinc-200/60 font-black"
              : "text-zinc-500 hover:text-zinc-900"
          }`}
        >
          Danh sách việc làm ({jobs.length})
        </button>
        <button
          type="button"
          onClick={() => setMobileView("detail")}
          disabled={!selectedJob}
          className={`flex-1 py-2.5 rounded-xl text-center transition cursor-pointer ${
            mobileView === "detail"
              ? "bg-white text-zinc-950 shadow-xs border border-zinc-200/60 font-black"
              : "text-zinc-500 hover:text-zinc-900"
          }`}
        >
          Chi tiết & Ứng tuyển {selectedJob ? `(${selectedJob.matchScore}%)` : ""}
        </button>
      </div>

      {/* Main Split-View Layout (LinkedIn & TopCV Pro Style) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1 items-start">
        {/* Left Column: Job Cards List (5 cols) - Independent Scroll */}
        <div
          className={`lg:col-span-5 space-y-3 lg:max-h-[calc(100vh-170px)] lg:overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-zinc-300 scrollbar-track-transparent ${
            mobileView === "detail" ? "hidden lg:block" : "block"
          }`}
        >
          <div className="flex items-center justify-between px-1 mb-1 sticky top-0 bg-white/95 backdrop-blur-xs py-1 z-10">
            <span className="text-xs font-bold text-zinc-700 flex items-center gap-1.5 flex-wrap">
              <span>Tìm thấy</span>
              <span className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-900 border border-zinc-200 font-bold text-[11px]">
                {jobs.length}
              </span>
              <span>việc làm phù hợp</span>
            </span>

            <div className="flex items-center gap-2">
              <Link
                href="/jobs/all"
                className="text-[11px] font-bold text-zinc-900 hover:text-black flex items-center gap-1 hover:underline"
              >
                <span>Xem dạng lưới ({jobs.length})</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
              <div className="relative inline-flex items-center">
                <select
                  value={scoreSortOrder}
                  onChange={(e) => setScoreSortOrder(e.target.value as "desc" | "asc")}
                  className="text-[11px] font-bold text-zinc-800 bg-white border border-zinc-200/90 rounded-lg pl-6 pr-6 py-1 cursor-pointer hover:border-zinc-400 focus:outline-none focus:ring-1 focus:ring-zinc-900 transition shadow-2xs appearance-none"
                  aria-label="Sắp xếp việc làm theo điểm AI"
                >
                  <option value="desc">Điểm AI: Cao → Thấp</option>
                  <option value="asc">Điểm AI: Thấp → Cao</option>
                </select>
                <Sparkles className="w-3 h-3 text-amber-500 absolute left-2 pointer-events-none" />
                <ArrowUpDown className="w-3 h-3 text-zinc-400 absolute right-2 pointer-events-none" />
              </div>
            </div>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-32 bg-white rounded-2xl border border-slate-200 animate-pulse p-4" />
              ))}
            </div>
          ) : jobs.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
              <Briefcase className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">
                {onlySaved ? "Chưa có việc làm nào được lưu" : "Không tìm thấy việc làm phù hợp"}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {onlySaved
                  ? "Bấm vào biểu tượng Lưu tin ở các công việc để xem lại sau bất cứ lúc nào."
                  : "Hãy thử nới lỏng các tiêu chí lọc hoặc tìm từ khóa khác"}
              </p>
              {onlySaved && (
                <button
                  type="button"
                  onClick={() => setOnlySaved(false)}
                  className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-zinc-900 text-white hover:bg-black transition cursor-pointer"
                >
                  Xem tất cả việc làm
                </button>
              )}
            </div>
          ) : (
            <>
              {jobs.slice(0, 10).map((job) => {
                const isSelected = selectedJob?.id === job.id;
                const isSaved = savedJobIds.includes(job.id);
                const isApplied = appliedJobIds.includes(job.id);
                const score = job.matchScore;

                return (
                  <div
                    key={job.id}
                    onClick={() => {
                      setSelectedJob(job);
                      setMobileView("detail");
                      if (typeof window !== "undefined" && window.innerWidth < 1024) {
                        window.scrollTo({ top: 160, behavior: "smooth" });
                      }
                    }}
                    className={`p-4 rounded-xl border cursor-pointer transition-all ${
                      isSelected
                        ? "bg-zinc-50 border-zinc-900 shadow-xs ring-1 ring-zinc-900/10"
                        : "bg-white border-zinc-200 hover:border-zinc-300 hover:shadow-2xs"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <img
                          src={job.companyLogo}
                          alt={job.company}
                          className="w-10 h-10 rounded-lg object-contain p-1 border border-zinc-200 bg-white shrink-0"
                        />
                        <div className="min-w-0">
                          <h3 className="font-bold text-sm text-zinc-900 truncate hover:text-black transition">
                            {job.title}
                          </h3>
                          <p className="text-xs text-zinc-600 truncate mt-0.5 font-medium">
                            {job.company}
                          </p>
                          <p className="text-xs text-zinc-400 mt-1 flex items-center gap-1.5">
                            <span>{job.location}</span>
                            <span>•</span>
                            <span>{job.workplaceType}</span>
                          </p>
                        </div>
                      </div>

                      {/* Bookmark Button */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSaveJob(job.id);
                        }}
                        className="text-zinc-400 hover:text-zinc-950 p-1.5 rounded-lg hover:bg-zinc-100 transition cursor-pointer shrink-0"
                        title={isSaved ? "Bỏ lưu tin" : "Lưu tin tuyển dụng"}
                      >
                        <Bookmark className={`w-4 h-4 ${isSaved ? "fill-zinc-900 text-zinc-900" : ""}`} />
                      </button>
                    </div>

                    {/* Skills tags preview */}
                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                      {job.skillsRequired.slice(0, 3).map((s) => (
                        <span
                          key={s}
                          className="px-2 py-0.5 bg-zinc-100 text-zinc-700 text-[11px] font-medium rounded-md"
                        >
                          {s}
                        </span>
                      ))}
                      {job.skillsRequired.length > 3 && (
                        <span className="text-[11px] text-zinc-400 self-center">
                          +{job.skillsRequired.length - 3}
                        </span>
                      )}
                    </div>

                    {/* Bottom Footer with Salary & Match Badge */}
                    <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-zinc-100 text-xs">
                      <span className="font-bold text-zinc-950 text-xs">
                        {formatSalary(job.minSalary, job.maxSalary)} / tháng
                      </span>

                      <div className="flex items-center gap-1.5">
                        {isApplied && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <Check className="w-3 h-3 text-emerald-600" />
                            Đã nộp
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 font-bold px-2 py-0.5 rounded-md text-xs border ${
                            score >= 85
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                              : score >= 70
                              ? "bg-sky-50 text-sky-800 border-sky-200"
                              : "bg-zinc-50 text-zinc-700 border-zinc-200"
                          }`}
                        >
                          <Sparkles className="w-3 h-3 text-amber-500" />
                          <span>{score}% Match</span>
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* View All Button */}
              <div className="pt-2 pb-6">
                <Link
                  href="/jobs/all"
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-zinc-900 hover:bg-black text-white text-xs sm:text-sm font-bold shadow-xs hover:shadow transition cursor-pointer group"
                >
                  <span>Xem tất cả {jobs.length} việc làm</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </Link>
                {jobs.length > 10 && (
                  <p className="text-center text-[11px] text-zinc-500 mt-2 font-medium">
                    Đang hiển thị 10 / {jobs.length} việc làm phù hợp AI nhất
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        {/* Right Column: Sticky Job Details View (7 cols) - Fixed / Stationary */}
        <div
          className={`lg:col-span-7 lg:sticky lg:top-20 lg:max-h-[calc(100vh-120px)] lg:overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-zinc-300 scrollbar-track-transparent ${
            mobileView === "list" ? "hidden lg:block" : "block"
          }`}
        >
          {/* Mobile Back Button to return to list */}
          <button
            type="button"
            onClick={() => setMobileView("list")}
            className="lg:hidden mb-3.5 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-zinc-200/90 text-xs font-bold text-zinc-700 shadow-2xs hover:bg-zinc-50 transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-zinc-900" />
            <span>&larr; Quay lại danh sách việc làm</span>
          </button>

          {selectedJob ? (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              {/* Header Details */}
              <div className="p-6 border-b border-slate-100">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <img
                      src={selectedJob.companyLogo}
                      alt={selectedJob.company}
                      className="w-14 h-14 rounded-xl object-contain p-1 border border-slate-200 bg-white shadow-2xs shrink-0"
                    />
                    <div>
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="text-sm font-bold text-slate-700">{selectedJob.company}</span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-700 bg-zinc-100 px-2 py-0.5 rounded-full border border-zinc-200">
                          <ShieldCheck className="w-3.5 h-3.5 text-zinc-900" />
                          Doanh nghiệp đã xác thực
                        </span>
                      </div>
                      <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug">
                        {selectedJob.title}
                      </h2>
                      <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-3">
                        <span className="flex items-center gap-1 text-slate-600 font-medium">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          {selectedJob.location} ({selectedJob.workplaceType})
                        </span>
                        <span>•</span>
                        <span className="font-bold text-zinc-950">
                          {formatSalary(selectedJob.minSalary, selectedJob.maxSalary)} / tháng
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1 text-slate-500">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          Đăng ngày {formatDate(selectedJob.postedDate)}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0 hidden sm:block">
                    <div className="bg-zinc-50 border border-zinc-200/80 rounded-xl px-3.5 py-2 text-center">
                      <span className="text-[10px] text-zinc-600 font-semibold uppercase block">Điểm so khớp</span>
                      <span className="text-lg font-black text-zinc-950 flex items-center justify-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                        {selectedJob.matchScore}%
                      </span>
                    </div>
                  </div>
                </div>

                {/* AI Intelligence Match Summary Bar */}
                <div className="mt-4 p-3 rounded-xl bg-zinc-50 border border-zinc-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-zinc-900">
                    <Sparkles className="w-4 h-4 text-zinc-900 shrink-0" />
                    <span>
                      <strong>Đánh giá AI:</strong>{" "}
                      {matchAnalysis?.explanation ||
                        selectedJob.matchExplanation ||
                        `Hồ sơ của bạn đạt ${selectedJob.matchScore}% độ tương thích với các yêu cầu của vị trí này.`}
                    </span>
                  </div>
                  <button
                    onClick={() => setActiveTab("match")}
                    className="text-xs font-bold text-zinc-900 hover:text-black underline self-end sm:self-auto shrink-0 cursor-pointer"
                  >
                    Xem chi tiết so khớp &rarr;
                  </button>
                </div>

                {/* Main Action CTAs */}
                <div className="flex flex-wrap items-center gap-2.5 mt-4">
                  {appliedJobIds.includes(selectedJob.id) ? (
                    <div className="flex items-center gap-2 px-5 py-2.5 bg-emerald-50 text-emerald-800 font-bold text-xs rounded-xl border border-emerald-200 shadow-2xs">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Đã nộp hồ sơ ứng tuyển</span>
                    </div>
                  ) : (
                    <button
                      onClick={() => setIsApplyModalOpen(true)}
                      className="flex items-center gap-2 px-5 py-2.5 bg-zinc-900 hover:bg-black text-white font-semibold text-xs rounded-xl shadow-xs hover:shadow transition cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      <span>Ứng tuyển ngay</span>
                    </button>
                  )}

                  <Link
                    href={`/interview/new?jobId=${selectedJob.id}`}
                    className="flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-zinc-50 text-zinc-900 font-semibold text-xs rounded-xl border border-zinc-300 shadow-2xs transition"
                  >
                    <BookOpen className="w-4 h-4 text-zinc-900" />
                    <span>Luyện phỏng vấn AI trước</span>
                  </Link>

                  <button
                    onClick={() => toggleSaveJob(selectedJob.id)}
                    className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      savedJobIds.includes(selectedJob.id)
                        ? "bg-zinc-100 text-zinc-900 border-zinc-300 font-bold"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <Bookmark className={`w-4 h-4 ${savedJobIds.includes(selectedJob.id) ? "fill-zinc-900 text-zinc-900" : ""}`} />
                    <span>{savedJobIds.includes(selectedJob.id) ? "Đã lưu tin" : "Lưu tin"}</span>
                  </button>

                  <button
                    onClick={handleShare}
                    className="p-2.5 text-slate-500 hover:text-slate-800 rounded-xl border border-slate-200 hover:bg-slate-50 transition cursor-pointer"
                    title={copiedLink ? "Đã sao chép liên kết!" : "Chia sẻ tin tuyển dụng"}
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                  {copiedLink && (
                    <span className="text-xs text-zinc-900 font-semibold animate-in fade-in">
                      ✓ Đã copy link!
                    </span>
                  )}
                </div>

                {/* Trust & Security Guarantee Bar */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2 text-[11px] text-slate-500">
                  <ShieldCheck className="w-4 h-4 text-zinc-900 shrink-0" />
                  <span>
                    <strong>Cam kết uy tín:</strong> Hồ sơ ứng tuyển được gửi trực tiếp đến Bộ phận Tuyển dụng • Bảo mật thông tin tuyệt đối • Cam kết phản hồi trong 48h.
                  </span>
                </div>
              </div>

              {/* 6-Grid Specifications Box */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-6 bg-slate-50/50 border-b border-slate-100 text-xs">
                <div className="p-3 bg-white rounded-xl border border-slate-200/70">
                  <span className="text-[11px] text-slate-400 font-medium block">Mức thu nhập</span>
                  <span className="font-bold text-zinc-950 text-xs mt-0.5 block">
                    {formatSalary(selectedJob.minSalary, selectedJob.maxSalary)} / tháng
                  </span>
                </div>

                <div className="p-3 bg-white rounded-xl border border-slate-200/70">
                  <span className="text-[11px] text-slate-400 font-medium block">Hình thức làm việc</span>
                  <span className="font-bold text-slate-800 text-xs mt-0.5 block">
                    {selectedJob.workplaceType}
                  </span>
                </div>

                <div className="p-3 bg-white rounded-xl border border-slate-200/70">
                  <span className="text-[11px] text-slate-400 font-medium block">Kinh nghiệm yêu cầu</span>
                  <span className="font-bold text-slate-800 text-xs mt-0.5 block">
                    {selectedJob.experienceLevel}
                  </span>
                </div>

                <div className="p-3 bg-white rounded-xl border border-slate-200/70">
                  <span className="text-[11px] text-slate-400 font-medium block">Địa điểm làm việc</span>
                  <span className="font-bold text-slate-800 text-xs mt-0.5 block line-clamp-1">
                    {selectedJob.location}
                  </span>
                </div>

                <div className="p-3 bg-white rounded-xl border border-slate-200/70">
                  <span className="text-[11px] text-slate-400 font-medium block">Số lượng tuyển</span>
                  <span className="font-bold text-slate-800 text-xs mt-0.5 block">
                    02 người
                  </span>
                </div>

                <div className="p-3 bg-white rounded-xl border border-slate-200/70">
                  <span className="text-[11px] text-slate-400 font-medium block">Hạn nộp hồ sơ</span>
                  <span className="font-bold text-slate-800 text-xs mt-0.5 block">
                    {formatDate(selectedJob.deadline)}
                  </span>
                </div>
              </div>

              {/* Sub Navigation Tabs (Segmented Control) */}
              <div className="flex border-b border-zinc-200 px-6 bg-white gap-2 pt-2">
                <button
                  onClick={() => setActiveTab("desc")}
                  className={`py-3 px-4 text-xs font-bold border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
                    activeTab === "desc"
                      ? "border-zinc-900 text-zinc-950"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Briefcase className="w-3.5 h-3.5" />
                  <span>Mô tả & Yêu cầu công việc</span>
                </button>

                <button
                  onClick={() => setActiveTab("match")}
                  className={`py-3 px-4 text-xs font-bold border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
                    activeTab === "match"
                      ? "border-zinc-900 text-zinc-950"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>Phân tích Điểm So khớp AI</span>
                  <span className="px-1.5 py-0.2 text-[10px] bg-zinc-100 text-zinc-900 rounded-full font-bold">
                    {selectedJob.matchScore}%
                  </span>
                </button>

                <button
                  onClick={() => setActiveTab("gap")}
                  className={`py-3 px-4 text-xs font-bold border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
                    activeTab === "gap"
                      ? "border-zinc-900 text-zinc-950"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-zinc-900" />
                  <span>Lỗ hổng Kỹ năng & Lời khuyên</span>
                </button>
              </div>

              {/* Tab Content Body */}
              <div className="p-6 max-h-[calc(100vh-280px)] overflow-y-auto">
                {activeTab === "desc" && (
                  <div className="space-y-6 text-xs text-slate-700 leading-relaxed">
                    {/* Section 1: Overview */}
                    <div className="bg-slate-50/60 p-4 rounded-xl border border-slate-200/80">
                      <h4 className="font-bold text-sm text-slate-900 mb-2 flex items-center gap-2">
                        <Briefcase className="w-4 h-4 text-zinc-900" />
                        <span>Mô tả công việc & Mục tiêu vị trí</span>
                      </h4>
                      <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                        {jobSections?.summary || selectedJob.description}
                      </p>
                    </div>

                    {/* Section 2: Responsibilities */}
                    <div>
                      <h4 className="font-bold text-sm text-slate-900 mb-3 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-zinc-900" />
                        <span>Trách nhiệm công việc chính</span>
                      </h4>
                      <div className="space-y-2.5">
                        {jobSections?.responsibilities.map((r, i) => (
                          <div key={i} className="flex items-start gap-2.5 p-2 rounded-lg hover:bg-slate-50/80 transition">
                            <span className="w-5 h-5 rounded-full bg-zinc-100 text-zinc-900 flex items-center justify-center font-bold text-[11px] shrink-0 mt-0.5 border border-zinc-200">
                              {i + 1}
                            </span>
                            <span className="text-slate-700">{r}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Section 3: Requirements & Core Skills (Combined) */}
                    <div>
                      <h4 className="font-bold text-sm text-slate-900 mb-3 flex items-center gap-2">
                        <Award className="w-4 h-4 text-zinc-900" />
                        <span>Yêu cầu ứng viên & Tiêu chuẩn tuyển dụng</span>
                      </h4>
                      <div className="space-y-2">
                        {jobSections?.requirements.map((req, i) => (
                          <div key={i} className="flex items-start gap-2.5">
                            <CheckCircle2 className="w-4 h-4 text-zinc-900 shrink-0 mt-0.5" />
                            <span className="text-slate-700">{req}</span>
                          </div>
                        ))}
                      </div>

                      {/* Display complementary skills if distinct from the requirements list */}
                      {jobSections?.distinctSkillTags && jobSections.distinctSkillTags.length > 0 && (
                        <div className="mt-4 pt-3.5 border-t border-slate-200/80">
                          <h5 className="font-semibold text-xs text-slate-800 mb-2">
                            Kỹ năng chuyên môn bổ trợ
                          </h5>
                          <div className="flex flex-wrap gap-2">
                            {jobSections.distinctSkillTags.map((s) => (
                              <span
                                key={s}
                                className="px-3 py-1 bg-zinc-100 text-zinc-900 font-semibold rounded-lg border border-zinc-200/90 text-xs shadow-2xs"
                              >
                                {s}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Section 4: Benefits */}
                    <div className="bg-amber-50/40 p-4 rounded-xl border border-amber-200/70">
                      <h4 className="font-bold text-sm text-amber-950 mb-3 flex items-center gap-2">
                        <Gift className="w-4 h-4 text-amber-600" />
                        <span>Chế độ đãi ngộ & Quyền lợi nhân sự</span>
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-700">
                        {jobSections?.benefits.map((b, i) => (
                          <div key={i} className="flex items-start gap-2">
                            <span className="text-amber-500 font-bold shrink-0">★</span>
                            <span className="text-xs">{b}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Section 6: Employer Verified Info */}
                    <div className="p-4 rounded-xl border border-slate-200 bg-white flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center font-bold text-slate-600 border border-slate-200 shrink-0">
                          <Building2 className="w-5 h-5 text-slate-700" />
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5 font-bold text-slate-900 text-xs">
                            <span>{selectedJob.company}</span>
                            <span className="text-[10px] text-zinc-700 bg-zinc-100 px-1.5 py-0.2 rounded font-medium border border-zinc-200">
                              Đã xác thực
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-500 block mt-0.5">
                            Doanh nghiệp được xác minh giấy phép kinh doanh bởi JobMatch
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => setIsApplyModalOpen(true)}
                        className="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-zinc-900 hover:text-black hover:underline"
                      >
                        Nộp hồ sơ ngay &rarr;
                      </button>
                    </div>
                  </div>
                )}

                {activeTab === "match" && (
                  <div>
                    {appliedJobIds.includes(selectedJob.id) ? (
                      <div className="mb-4 p-3.5 bg-emerald-50 border border-emerald-200/90 rounded-2xl flex items-center gap-3 text-emerald-950 text-xs animate-in fade-in">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                        <div>
                          <span className="font-bold">Đã nộp hồ sơ ứng tuyển: </span>
                          Điểm số và phân tích dưới đây được đo lường chính xác từ bản CV bạn đã nộp cho vị trí này.
                        </div>
                      </div>
                    ) : cvs && cvs.length > 0 ? (
                      <div className="mb-4 p-3.5 bg-zinc-50 border border-zinc-200/90 rounded-2xl flex flex-wrap items-center justify-between gap-3 animate-in fade-in">
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-zinc-900" />
                          <span className="text-xs font-bold text-zinc-800">
                            Xem trước điểm theo từng CV:
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewCvId(null)}
                            className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
                              previewCvId === null
                                ? "bg-zinc-900 text-white shadow-xs"
                                : "bg-white text-zinc-700 hover:bg-zinc-100 border border-zinc-200"
                            }`}
                          >
                            Hồ sơ mặc định
                          </button>
                          {cvs.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setPreviewCvId(c.id)}
                              className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
                                previewCvId === c.id
                                  ? "bg-zinc-900 text-white shadow-xs"
                                  : "bg-white text-zinc-700 hover:bg-zinc-100 border border-zinc-200"
                              }`}
                            >
                              {c.title}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {analysisLoading || !matchAnalysis ? (
                      <div className="py-12 text-center text-xs text-slate-500">
                        Đang phân tích điểm tương thích với CV...
                      </div>
                    ) : (
                      <>
                        <MatchScoreCard
                          jobId={selectedJob.id}
                          jobTitle={selectedJob.title}
                          match={matchAnalysis}
                          onRefresh={handleRefreshMatchScore}
                          refreshing={refreshingScore}
                        />
                        <CareerCoachingCard
                          jobId={selectedJob.id}
                          jobTitle={selectedJob.title}
                          companyName={selectedJob.company}
                          cvId={appliedJobIds.includes(selectedJob.id) ? undefined : (previewCvId || undefined)}
                          matchScore={matchAnalysis.overallScore}
                        />
                      </>
                    )}
                  </div>
                )}

                {activeTab === "gap" && (
                  <div>
                    {analysisLoading || !matchAnalysis ? (
                      <div className="py-12 text-center text-xs text-slate-500">
                        Đang nạp dữ liệu Skill Gap...
                      </div>
                    ) : (
                      <SkillGapView match={matchAnalysis} />
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400">
              Chọn một công việc ở danh sách bên trái để xem chi tiết
            </div>
          )}
        </div>
      </div>

      {/* Apply Modal */}
      {selectedJob && (
        <ApplyModal
          job={selectedJob}
          matchScore={selectedJob.matchScore}
          isOpen={isApplyModalOpen}
          onClose={() => setIsApplyModalOpen(false)}
          onSuccess={() => setAppliedSuccess(true)}
        />
      )}
    </div>
  );
}

export default function JobsPage() {
  return (
    <React.Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 py-16 text-center text-slate-400">
          Đang tải danh sách việc làm...
        </div>
      }
    >
      <JobsPageContent />
    </React.Suspense>
  );
}
