"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Job, MatchBreakdown } from "@/types";
import { listPublicJobsApi, listJobRequirementsApi } from "@/lib/api/job";
import { getJobMatchApi, getRecommendedJobsPagedApi, isAiMatchCircuitOpen } from "@/lib/api/match";
import { adaptBackendJob, parseJobDescriptionSections } from "@/lib/adapters/jobAdapter";
import { useAppStore } from "@/store/useAppStore";
import { formatSalary, formatDate } from "@/lib/utils";
import { MatchScoreCard } from "@/components/candidate/MatchScoreCard";
import { SkillGapView } from "@/components/candidate/SkillGapView";
import { CareerCoachingCard } from "@/components/candidate/CareerCoachingCard";
import { ApplyModal } from "@/components/candidate/ApplyModal";
import { SmartAutocompleteInput } from "@/components/shared/SmartAutocompleteInput";
import { JOB_SEARCH_SUGGESTIONS } from "@/lib/data/cvSuggestions";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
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

function normalizeLocationParam(rawLoc: string | null): string {
  if (!rawLoc) return "Tất cả địa điểm";
  const lower = rawLoc.trim().toLowerCase();
  if (!lower || lower === "địa điểm" || lower === "tất cả địa điểm") return "Tất cả địa điểm";
  if (lower.includes("hồ chí minh") || lower.includes("hcm")) return "Hồ Chí Minh";
  if (lower.includes("hà nội") || lower.includes("hanoi")) return "Hà Nội";
  if (lower.includes("remote")) return "Remote";
  return rawLoc.trim();
}

function JobsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryParam = searchParams.get("query") || "";
  const locationParam = searchParams.get("location");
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
  const [searchQuery, setSearchQuery] = useState(queryParam);
  const [debouncedQuery, setDebouncedQuery] = useState(queryParam);
  const [locationFilter, setLocationFilter] = useState(() => normalizeLocationParam(locationParam));
  const [workplaceFilter, setWorkplaceFilter] = useState("Tất cả");
  const [minScoreFilter, setMinScoreFilter] = useState<number>(0);
  const [onlySaved, setOnlySaved] = useState(filterParam === "saved");
  const [onlyMatched, setOnlyMatched] = useState(filterParam === "matched");
  const [recPage, setRecPage] = useState(0);
  const [recTotalPages, setRecTotalPages] = useState(0);
  const [recTotalElements, setRecTotalElements] = useState(0);
  const [scoreSortOrder, setScoreSortOrder] = useState<"desc" | "asc">("desc");

  // Detail View Tab
  const [activeTab, setActiveTab] = useState<"desc" | "match" | "gap">("desc");

  // Apply Modal state
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [appliedSuccess, setAppliedSuccess] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [previewCvId, setPreviewCvId] = useState<string | null>(null);

  const {
    language,
    isAuthenticated,
    currentRole,
    openAuthModal,
    savedJobIds,
    toggleSaveJob,
    appliedJobIds,
    appliedJobScores,
    syncAppliedJobs,
    cvs,
  } = useAppStore();
  const isEn = language === "en";
  const canUseCandidateAi = isAuthenticated && currentRole === "candidate";
  const [aiUnavailable, setAiUnavailable] = useState(false);

  const handleApplyClick = () => {
    if (!isAuthenticated) {
      openAuthModal("login");
      return;
    }
    setIsApplyModalOpen(true);
  };

  useEffect(() => {
    if (canUseCandidateAi) {
      syncAppliedJobs();
    }
  }, [canUseCandidateAi, syncAppliedJobs]);

  useEffect(() => {
    setPreviewCvId(null);
  }, [selectedJob?.id]);

  useEffect(() => {
    setOnlySaved(filterParam === "saved");
    setOnlyMatched(filterParam === "matched");
    setRecPage(0);
  }, [filterParam]);

  useEffect(() => {
    if (queryParam) {
      setSearchQuery(queryParam);
    }
  }, [queryParam]);

  const loadJobs = async () => {
    setLoading(true);
    try {
      let rawJobs = [] as (Awaited<ReturnType<typeof listPublicJobsApi>>["content"][number] & { score?: number | null })[];
      if (onlyMatched) {
        if (!canUseCandidateAi) {
          rawJobs = [];
          setRecTotalPages(0);
          setRecTotalElements(0);
        } else {
          try {
            const recPageRes = await getRecommendedJobsPagedApi(recPage, 12);
            rawJobs = Array.isArray(recPageRes?.content) ? recPageRes.content : [];
            setRecTotalPages(recPageRes?.totalPages ?? 0);
            setRecTotalElements(recPageRes?.totalElements ?? rawJobs.length);
          } catch {
            rawJobs = [];
            setRecTotalPages(0);
            setRecTotalElements(0);
          }
        }
      } else {
        setRecTotalPages(0);
        setRecTotalElements(0);
        const pageRes = await listPublicJobsApi({
          keyword: debouncedQuery.trim() || undefined,
          location: locationFilter === "Tất cả địa điểm" ? undefined : locationFilter,
          size: 100,
        });
        rawJobs = pageRes?.content || [];
      }

      if (rawJobs.length > 0) {
        // Hydrate saved FastMatch score only for already-applied jobs; avoid inconsistent pre-click scores on recommendation cards
        const adaptedJobs: (Job & { matchScore: number; matchExplanation?: string })[] = rawJobs.map(
          (bJob) => {
            const adapted = adaptBackendJob(bJob);
            const savedAppliedScore = appliedJobScores[bJob.id] || 0;
            return {
              ...adapted,
              matchScore: savedAppliedScore > 0 ? savedAppliedScore : 0,
            };
          }
        );

        let filtered = adaptedJobs;
        if (onlyMatched && debouncedQuery.trim()) {
          const q = debouncedQuery.toLowerCase();
          filtered = filtered.filter(
            (j) =>
              j.title.toLowerCase().includes(q) ||
              j.company.toLowerCase().includes(q) ||
              j.skillsRequired.some((s) => s.toLowerCase().includes(q))
          );
        }
        if (onlyMatched && locationFilter !== "Tất cả địa điểm") {
          filtered = filtered.filter((j) =>
            j.location.toLowerCase().includes(locationFilter.toLowerCase())
          );
        }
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
    setSearchQuery(queryParam);
    setDebouncedQuery(queryParam);
  }, [queryParam]);

  useEffect(() => {
    setLocationFilter(normalizeLocationParam(locationParam));
  }, [locationParam]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    loadJobs();
  }, [debouncedQuery, locationFilter, workplaceFilter, minScoreFilter, jobIdParam, onlySaved, onlyMatched, recPage, savedJobIds, language, canUseCandidateAi]);

  // Hydrate saved FastMatch score onto already-applied job cards once syncAppliedJobs() resolves
  useEffect(() => {
    if (!appliedJobScores || Object.keys(appliedJobScores).length === 0) return;
    setJobs((prevJobs) => {
      let changed = false;
      const next = prevJobs.map((j) => {
        const savedScore = appliedJobScores[j.id];
        if (savedScore && savedScore > 0 && j.matchScore === 0) {
          changed = true;
          return { ...j, matchScore: savedScore };
        }
        return j;
      });
      return changed ? next : prevJobs;
    });
  }, [appliedJobScores]);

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

          const shouldFetchMatch = canUseCandidateAi && !isAiMatchCircuitOpen();
          const [reqs, matchResult] = await Promise.all([
            listJobRequirementsApi(selectedJob.id).catch(() => []),
            shouldFetchMatch
              ? getJobMatchApi(selectedJob.id, effectiveCvId, false, language).catch(() => null)
              : Promise.resolve(null),
          ]);
          setAiUnavailable(canUseCandidateAi && isAiMatchCircuitOpen());

          if (reqs && reqs.length > 0) {
            setSelectedJob((prev) => {
              if (!prev || prev.id !== selectedJob.id) return prev;
              const reqSkills = reqs.filter((r) => r.isRequired).map((r) => r.name);
              const prefSkills = reqs.filter((r) => !r.isRequired).map((r) => r.name);
              const allReqs = reqs.map((r) => r.name + (r.minimumYears ? ` (${r.minimumYears}+ năm)` : ""));
              const parsedReqs = parseJobDescriptionSections(prev.description || "").requirements;
              return {
                ...prev,
                skillsRequired: reqSkills.length > 0 ? reqSkills : prev.skillsRequired,
                skillsPreferred: prefSkills.length > 0 ? prefSkills : prev.skillsPreferred,
                requirements:
                  parsedReqs.length > 0
                    ? parsedReqs
                    : allReqs.length > 0
                    ? allReqs
                    : prev.requirements,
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

            const normalizePct = (val?: number | null): number | null => {
              if (val === undefined || val === null || Number.isNaN(Number(val))) return null;
              const num = Number(val);
              return Math.min(Math.max(num <= 1 ? Math.round(num * 100) : Math.round(num), 0), 100);
            };
            const skillPct = normalizePct(matchResult.skillScore) ?? normalizedScore;
            const expPct = normalizePct(matchResult.experienceScore) ?? normalizedScore;
            const eduPct =
              matchResult.educationStatus === "NOT_REQUIRED_NA" &&
              (matchResult.educationScore === undefined || matchResult.educationScore === null)
                ? null
                : normalizePct(matchResult.educationScore);

            const breakdown: MatchBreakdown = {
              overallScore: normalizedScore,
              categoryScores: {
                skills: skillPct,
                experience: expPct,
                education: eduPct,
              },
              educationStatus: matchResult.educationStatus,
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
  }, [selectedJob?.id, previewCvId, appliedJobIds, language, canUseCandidateAi]);

  const handleShare = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard?.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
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

    // 3. Requirements: prefer written requirements from description; fall back to job_requirements only when description has none
    const rawReqs =
      parsed.requirements.length > 0
        ? parsed.requirements
        : selectedJob.requirements && selectedJob.requirements.length > 0
        ? selectedJob.requirements
        : [];

    const requirements = rawReqs
      .map((r) => r.replace(/^[•\-\*\+]\s*/, "").replace(/^\d+[\.\)]\s*/, "").trim())
      .filter(
        (r) =>
          r.length > 0 &&
          !r.startsWith("#") &&
          !/^(?:trách nhiệm|yêu cầu|quyền lợi|mô tả)/i.test(r)
      );

    // Structured skill chips from job_requirements (avoid duplicating identical standalone skill lines)
    const skills = Array.from(
      new Set([...(selectedJob.skillsRequired || []), ...(selectedJob.skillsPreferred || [])])
    ).filter((s) => s.trim().length > 0);

    const distinctSkillTags = skills.filter(
      (s) => !requirements.some((r) => r.toLowerCase().trim() === s.toLowerCase().trim())
    );

    // 4. Benefits
    const rawBenefits =
      parsed.benefits.length > 0
        ? parsed.benefits
        : (selectedJob.benefits && selectedJob.benefits.length > 0
            ? selectedJob.benefits
            : ["Chế độ đãi ngộ cạnh tranh, trao đổi chi tiết khi phỏng vấn"]);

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
          <SmartAutocompleteInput
            value={searchQuery}
            onChange={setSearchQuery}
            suggestions={JOB_SEARCH_SUGGESTIONS}
            openOnFocus={false}
            onEnterPress={() => loadJobs()}
            wrapperClassName="flex-1 relative flex items-center min-w-0"
            leftIcon={<Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none z-10" />}
            placeholder={
              isEn
                ? "Job title, keywords, or skills (React, Next.js, AI...)"
                : "Chức danh, từ khóa hoặc kỹ năng (React, Next.js, AI...)"
            }
            className="w-full pl-10 pr-3 py-2.5 text-xs sm:text-sm bg-transparent border-0 focus:ring-0 outline-none text-slate-900 placeholder:text-slate-400 font-medium"
          />

          <div className="hidden md:block w-px h-8 bg-slate-200" />

          {/* Location Dropdown */}
          <div className="md:w-52 relative flex items-center">
            <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
            <select
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm bg-transparent border-0 focus:ring-0 outline-none text-slate-700 font-medium cursor-pointer"
            >
              <option value="Tất cả địa điểm">{isEn ? "All locations" : "Tất cả địa điểm"}</option>
              <option value="Hồ Chí Minh">{isEn ? "Ho Chi Minh City" : "TP. Hồ Chí Minh"}</option>
              <option value="Hà Nội">{isEn ? "Hanoi" : "Hà Nội"}</option>
              <option value="Remote">Remote</option>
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
              <option value="Tất cả">{isEn ? "All work modes" : "Tất cả hình thức"}</option>
              <option value="On-site">{isEn ? "On-site" : "Tại văn phòng"}</option>
              <option value="Hybrid">{isEn ? "Hybrid" : "Linh hoạt (Hybrid)"}</option>
              <option value="Remote">{isEn ? "Remote" : "Từ xa (Remote)"}</option>
            </select>
          </div>

          {/* Primary CTA Search Button */}
          <button
            type="button"
            onClick={loadJobs}
            className="flex items-center justify-center gap-2 py-2.5 px-6 rounded-xl bg-[#009951] hover:bg-[#008043] text-white text-xs sm:text-sm font-semibold shadow-xs hover:shadow transition cursor-pointer shrink-0"
          >
            <Search className="w-4 h-4" />
            <span>{isEn ? "Search Jobs" : "Tìm việc"}</span>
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
              setDebouncedQuery("");
              setLocationFilter("Tất cả địa điểm");
              setWorkplaceFilter("Tất cả");
              setMinScoreFilter(0);
              setOnlySaved(false);
              setOnlyMatched(false);
              setRecPage(0);
              if (queryParam || locationParam || filterParam || jobIdParam) {
                router.replace("/jobs");
              }
            }}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer shrink-0 ${
              !onlySaved && !onlyMatched && minScoreFilter === 0 && locationFilter === "Tất cả địa điểm" && workplaceFilter === "Tất cả"
                ? "bg-[#009951] text-white border-[#009951] shadow-xs font-semibold"
                : "bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-emerald-50/70 hover:text-[#00875a]"
            }`}
          >
            Tất cả ({jobs.length})
          </button>

          {canUseCandidateAi && (
            <button
              type="button"
              onClick={() => {
                setOnlyMatched(!onlyMatched);
                setRecPage(0);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer shrink-0 ${
                onlyMatched
                  ? "bg-gradient-to-r from-[#009951] to-teal-600 text-white border-emerald-600 shadow-xs font-bold"
                  : "bg-emerald-50/60 text-emerald-800 border-emerald-200/80 hover:bg-emerald-100/70"
              }`}
            >
              <Sparkles className={`w-3 h-3 ${onlyMatched ? "text-emerald-100" : "text-emerald-600"}`} />
              <span>Gợi ý AI cho bạn</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setOnlySaved(!onlySaved)}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer shrink-0 ${
              onlySaved
                ? "bg-rose-600 text-white border-rose-600 shadow-2xs font-bold"
                : "bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-rose-50/70 hover:text-rose-700"
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${onlySaved ? "fill-white text-white" : "text-zinc-500"}`} />
            <span>Việc đã lưu ({savedJobIds.length})</span>
          </button>

          {canUseCandidateAi && jobs.some((j) => j.matchScore > 0) && (
            <button
              type="button"
              onClick={() => setMinScoreFilter(minScoreFilter === 85 ? 0 : 85)}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer shrink-0 ${
                minScoreFilter === 85
                  ? "bg-amber-500 text-white border-amber-500 shadow-xs font-bold"
                  : "bg-amber-50/60 text-amber-800 border-amber-200/80 hover:bg-amber-100/70"
              }`}
            >
              <Sparkles className={`w-3 h-3 ${minScoreFilter === 85 ? "text-white" : "text-amber-500"}`} />
              <span>Độ phù hợp AI &ge; 85%</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setWorkplaceFilter(workplaceFilter === "Hybrid" ? "Tất cả" : "Hybrid")}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer shrink-0 ${
              workplaceFilter === "Hybrid"
                ? "bg-[#009951] text-white border-[#009951] shadow-2xs font-semibold"
                : "bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-emerald-50/70 hover:text-[#00875a]"
            }`}
          >
            Làm việc Hybrid
          </button>

          <button
            type="button"
            onClick={() => setWorkplaceFilter(workplaceFilter === "Remote" ? "Tất cả" : "Remote")}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer shrink-0 ${
              workplaceFilter === "Remote"
                ? "bg-[#009951] text-white border-[#009951] shadow-2xs font-semibold"
                : "bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-emerald-50/70 hover:text-[#00875a]"
            }`}
          >
            Làm việc từ xa (Remote)
          </button>

          <span className="ml-auto text-xs font-medium text-emerald-800 bg-emerald-50/70 px-2.5 py-0.5 rounded-full border border-emerald-200/80 hidden sm:inline-flex items-center gap-1 shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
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
        {/* Left Column: Job Cards List (5 cols) */}
        <div className={`lg:col-span-5 space-y-3 ${mobileView === "detail" ? "hidden lg:block" : "block"}`}>
          <div className="flex items-center justify-between px-1 mb-1">
            <span className="text-xs font-bold text-zinc-700 flex items-center gap-1.5 flex-wrap">
              <span>Tìm thấy</span>
              <span className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-900 border border-zinc-200 font-bold text-[11px]">
                {jobs.length}
              </span>
              <span>việc làm phù hợp</span>
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-zinc-500 font-medium hidden sm:inline">Sắp xếp:</span>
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
                  className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#009951] text-white hover:bg-[#008043] transition cursor-pointer"
                >
                  Xem tất cả việc làm
                </button>
              )}
            </div>
          ) : (
            jobs.map((job) => {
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
                        <p className="text-xs text-zinc-400 mt-1 flex items-center gap-1.5 flex-wrap">
                          <span>{job.location}</span>
                          <span>•</span>
                          <span>{job.workplaceType}</span>
                          <span>•</span>
                          <span className="text-zinc-600 font-medium">{job.experienceLevel}</span>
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
                      {score > 0 ? (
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
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium px-2 py-0.5 rounded-md text-[11px] bg-zinc-50 text-zinc-500 border border-zinc-200">
                          Mới đăng
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {onlyMatched && recTotalPages > 1 && (
            <div className="flex items-center justify-between pt-2 pb-1 px-1">
              <button
                type="button"
                disabled={recPage <= 0 || loading}
                onClick={() => setRecPage((p) => Math.max(0, p - 1))}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {isEn ? "Previous" : "Trang trước"}
              </button>
              <span className="text-xs text-zinc-500 font-medium">
                {isEn
                  ? `Page ${recPage + 1} / ${recTotalPages} (${recTotalElements} jobs)`
                  : `Trang ${recPage + 1} / ${recTotalPages} (${recTotalElements} việc làm)`}
              </span>
              <button
                type="button"
                disabled={recPage + 1 >= recTotalPages || loading}
                onClick={() => setRecPage((p) => (p + 1 < recTotalPages ? p + 1 : p))}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {isEn ? "Next" : "Trang sau"}
              </button>
            </div>
          )}
        </div>

        {/* Right Column: Sticky Job Details View (7 cols) */}
        <div className={`lg:col-span-7 lg:sticky lg:top-24 ${mobileView === "list" ? "hidden lg:block" : "block"}`}>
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
                      <div className="text-xs text-slate-500 mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="flex items-center gap-1 text-slate-600 font-medium whitespace-nowrap">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          {selectedJob.location} ({selectedJob.workplaceType})
                        </span>
                        <span className="flex items-center gap-1.5 font-bold text-zinc-950 whitespace-nowrap">
                          <span className="text-slate-300 font-normal">•</span>
                          {formatSalary(selectedJob.minSalary, selectedJob.maxSalary)} / tháng
                        </span>
                        <span className="flex items-center gap-1.5 text-slate-500 whitespace-nowrap">
                          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          {isEn ? "Posted" : "Đăng ngày"}{" "}
                          {formatDate(
                            selectedJob.postedDate,
                            isEn ? "en-US" : "vi-VN",
                            isEn ? "Recently" : "Mới đăng"
                          )}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 hidden sm:block">
                    <div className="bg-zinc-50 border border-zinc-200/80 rounded-xl px-3.5 py-2 text-center">
                      <span className="text-[10px] text-zinc-600 font-semibold uppercase block">Điểm so khớp</span>
                      <span className="text-lg font-black text-zinc-950 flex items-center justify-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                        {matchAnalysis
                          ? `${matchAnalysis.overallScore}%`
                          : selectedJob.matchScore > 0
                          ? `${selectedJob.matchScore}%`
                          : "—"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* AI Intelligence Match Summary Bar */}
                <div className="mt-4 p-3 rounded-xl bg-zinc-50 border border-zinc-200/80 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs">
                  <div className="flex items-start gap-2 text-zinc-900 min-w-0">
                    <Sparkles className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <strong className="block">{isEn ? "AI Assessment:" : "Đánh giá AI:"}</strong>
                      <p className="whitespace-pre-line text-zinc-700 leading-relaxed">
                        {aiUnavailable
                          ? isEn
                            ? "AI Matching service is temporarily offline; job details and applications remain available."
                            : "Dịch vụ AI Matching tạm thời chưa sẵn sàng; bạn vẫn có thể xem chi tiết và ứng tuyển bình thường."
                          : matchAnalysis?.explanation ||
                            selectedJob.matchExplanation ||
                            (selectedJob.matchScore > 0
                              ? isEn
                                ? `Your profile matches ${selectedJob.matchScore}% of this role's requirements.`
                                : `Hồ sơ của bạn đạt ${selectedJob.matchScore}% độ tương thích với các yêu cầu của vị trí này.`
                              : isEn
                              ? "Sign in as a Candidate and upload a CV to compute your AI match score."
                              : "Đăng nhập và tải CV lên để hệ thống AI tính điểm tương thích chính xác cho vị trí này.")}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setActiveTab("match")}
                    className="text-xs font-bold text-zinc-900 hover:text-black underline self-end sm:self-center shrink-0 cursor-pointer"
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
                      onClick={handleApplyClick}
                      className="flex items-center gap-2 px-5 py-2.5 bg-zinc-900 hover:bg-black text-white font-semibold text-xs rounded-xl shadow-xs hover:shadow transition cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      <span>{isEn ? "Apply now" : "Ứng tuyển ngay"}</span>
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
                  <span className="text-[11px] text-slate-400 font-medium block">Tình trạng tiếp nhận</span>
                  <span className="font-bold text-slate-800 text-xs mt-0.5 block">
                    {selectedJob.applicantsCount && selectedJob.applicantsCount > 0
                      ? `${selectedJob.applicantsCount} hồ sơ đã nộp`
                      : "Đang nhận hồ sơ"}
                  </span>
                </div>

                <div className="p-3 bg-white rounded-xl border border-slate-200/70">
                  <span className="text-[11px] text-slate-400 font-medium block">
                    {isEn ? "Application Deadline" : "Hạn nộp hồ sơ"}
                  </span>
                  <span className="font-bold text-slate-800 text-xs mt-0.5 block">
                    {formatDate(
                      selectedJob.deadline,
                      isEn ? "en-US" : "vi-VN",
                      isEn ? "Open until filled" : "Đang mở tuyển"
                    )}
                  </span>
                </div>
              </div>

              {/* Sub Navigation Tabs (Segmented Control) */}
              <div className="flex items-center overflow-x-auto scrollbar-none border-b border-zinc-200 px-6 bg-white gap-1.5 pt-2">
                <button
                  onClick={() => setActiveTab("desc")}
                  className={`py-3 px-3.5 text-xs font-bold border-b-2 transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === "desc"
                      ? "border-zinc-900 text-zinc-950"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Briefcase className="w-3.5 h-3.5 shrink-0" />
                  <span>Mô tả công việc</span>
                </button>

                <button
                  onClick={() => setActiveTab("match")}
                  className={`py-3 px-3.5 text-xs font-bold border-b-2 transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === "match"
                      ? "border-zinc-900 text-zinc-950"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>Điểm so khớp AI</span>
                  <span className="px-1.5 py-0.2 text-[10px] bg-zinc-100 text-zinc-900 rounded-full font-bold">
                    {selectedJob.matchScore}%
                  </span>
                </button>

                <button
                  onClick={() => setActiveTab("gap")}
                  className={`py-3 px-3.5 text-xs font-bold border-b-2 transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    activeTab === "gap"
                      ? "border-zinc-900 text-zinc-950"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-zinc-900 shrink-0" />
                  <span>Lỗ hổng kỹ năng</span>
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
                        onClick={handleApplyClick}
                        className="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-zinc-900 hover:text-black hover:underline cursor-pointer"
                      >
                        {isEn ? "Apply now" : "Nộp hồ sơ ngay"} &rarr;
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
                      (() => {
                        const isAppliedToJob = appliedJobIds.includes(selectedJob.id);
                        const activePreviewCv = cvs?.find((c) => c.id === previewCvId);
                        const fastMatchSourceLabel = isAppliedToJob
                          ? isEn
                            ? "Applied CV (locked to your application)"
                            : "CV đã nộp ứng tuyển"
                          : activePreviewCv
                          ? `CV: ${activePreviewCv.title}`
                          : isEn
                          ? "Default Candidate Profile"
                          : "Hồ sơ ứng viên mặc định";
                        const deepMatchSourceLabel = isAppliedToJob
                          ? isEn
                            ? "Applied CV"
                            : "CV đã nộp ứng tuyển"
                          : activePreviewCv
                          ? `CV: ${activePreviewCv.title}`
                          : cvs && cvs.length > 0
                          ? `CV: ${cvs[0].title}${isEn ? " (latest CV)" : " (CV gần nhất)"}`
                          : isEn
                          ? "Candidate Profile"
                          : "Hồ sơ mặc định";

                        return (
                          <>
                            <MatchScoreCard
                              jobId={selectedJob.id}
                              jobTitle={selectedJob.title}
                              match={matchAnalysis}
                              sourceLabel={fastMatchSourceLabel}
                              educationStatus={matchAnalysis.educationStatus}
                              language={language}
                            />
                            <CareerCoachingCard
                              key={`${selectedJob.id}-${isAppliedToJob ? "applied" : (previewCvId ?? "profile")}`}
                              jobId={selectedJob.id}
                              jobTitle={selectedJob.title}
                              companyName={selectedJob.company}
                              cvId={isAppliedToJob ? undefined : (previewCvId || undefined)}
                              sourceLabel={deepMatchSourceLabel}
                              matchScore={matchAnalysis.overallScore}
                            />
                          </>
                        );
                      })()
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

      {/* Applied Success Toast */}
      {appliedSuccess && (
        <div className="fixed bottom-6 right-6 z-50 bg-zinc-900 text-white px-5 py-3.5 rounded-2xl shadow-2xl border border-zinc-700 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-4">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <div className="text-xs">
            <p className="font-bold">Đã nộp hồ sơ ứng tuyển thành công!</p>
            <Link
              href="/applications"
              onClick={() => setAppliedSuccess(false)}
              className="text-emerald-300 hover:text-emerald-200 underline font-semibold mt-0.5 inline-block"
            >
              Theo dõi trạng thái đơn ứng tuyển →
            </Link>
          </div>
          <button
            type="button"
            onClick={() => setAppliedSuccess(false)}
            className="text-zinc-400 hover:text-white ml-2 text-xs font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Apply Modal */}
      {selectedJob && (
        <ApplyModal
          job={selectedJob}
          matchScore={selectedJob.matchScore}
          isOpen={isApplyModalOpen}
          onClose={() => setIsApplyModalOpen(false)}
          onSuccess={() => {
            setAppliedSuccess(true);
            setTimeout(() => setAppliedSuccess(false), 6000);
          }}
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
