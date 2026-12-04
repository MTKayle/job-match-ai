"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { listPublicJobsApi } from "@/lib/api/job";
import { adaptBackendJob } from "@/lib/adapters/jobAdapter";
import { formatSalary, formatDate } from "@/lib/utils";
import {
  CompanyBrandLogo,
} from "@/components/home/FeaturedJobsSection";
import { SmartAutocompleteInput } from "@/components/shared/SmartAutocompleteInput";
import { JOB_SEARCH_SUGGESTIONS } from "@/lib/data/cvSuggestions";
import {
  Search,
  MapPin,
  Briefcase,
  Bookmark,
  Sparkles,
  Flame,
  ShieldCheck,
  CheckCircle2,
  ArrowLeft,
  ArrowUpDown,
  Filter,
  Columns2,
  Clock,
  Heart,
  ExternalLink,
} from "lucide-react";

interface GridJobItem {
  id: string;
  brand?: string;
  title: string;
  company: string;
  companyLogo?: string;
  salary: string;
  location: string;
  experience: string;
  skills: string[];
  postedTime: string;
  matchScore: number;
  badges?: string[];
  workplaceType?: string;
  isBackend?: boolean;
}

function normalizeAllJobsLocation(rawLoc: string | null): string {
  if (!rawLoc) return "Tất cả địa điểm";
  const lower = rawLoc.trim().toLowerCase();
  if (!lower || lower === "địa điểm" || lower === "tất cả địa điểm") return "Tất cả địa điểm";
  if (lower.includes("hồ chí minh") || lower.includes("hcm")) return "Hồ Chí Minh";
  if (lower.includes("hà nội") || lower.includes("hanoi")) return "Hà Nội";
  if (lower.includes("đà nẵng") || lower.includes("da nang")) return "Đà Nẵng";
  if (lower.includes("remote")) return "Remote";
  return rawLoc.trim();
}

function AllJobsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryParam = searchParams.get("query") || "";
  const locationParam = searchParams.get("location");
  const filterParam = searchParams.get("filter") || "";

  const [loading, setLoading] = useState(true);
  const [allJobs, setAllJobs] = useState<GridJobItem[]>([]);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState(queryParam);
  const [debouncedQuery, setDebouncedQuery] = useState(queryParam);
  const [locationFilter, setLocationFilter] = useState(() => normalizeAllJobsLocation(locationParam));
  const [workplaceFilter, setWorkplaceFilter] = useState("Tất cả");
  const [minScoreFilter, setMinScoreFilter] = useState<number>(0);
  const [onlySaved, setOnlySaved] = useState(filterParam === "saved");
  const [scoreSortOrder, setScoreSortOrder] = useState<"desc" | "asc">("desc");

  const { language, isAuthenticated, currentRole, savedJobIds, toggleSaveJob, appliedJobIds, appliedJobScores, syncAppliedJobs } =
    useAppStore();
  const isEn = language === "en";

  useEffect(() => {
    if (isAuthenticated && currentRole === "candidate") {
      syncAppliedJobs();
    }
  }, [isAuthenticated, currentRole, syncAppliedJobs]);

  useEffect(() => {
    setOnlySaved(filterParam === "saved");
  }, [filterParam]);

  useEffect(() => {
    setSearchQuery(queryParam);
    setDebouncedQuery(queryParam);
  }, [queryParam]);

  useEffect(() => {
    setLocationFilter(normalizeAllJobsLocation(locationParam));
  }, [locationParam]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Load live published jobs from backend (no N+1 match storm)
  useEffect(() => {
    const fetchAllJobs = async () => {
      setLoading(true);
      const combined: GridJobItem[] = [];

      try {
        const pageRes = await listPublicJobsApi({
          keyword: debouncedQuery.trim() || undefined,
          location: locationFilter === "Tất cả địa điểm" ? undefined : locationFilter,
          size: 100,
        });

        if (pageRes && pageRes.content) {
          const backendItems: GridJobItem[] = pageRes.content.map((bJob) => {
            const adapted = adaptBackendJob(bJob);
            return {
              id: adapted.id,
              title: adapted.title,
              company: adapted.company,
              companyLogo: adapted.companyLogo,
              salary: `${formatSalary(adapted.minSalary, adapted.maxSalary, adapted.currency, language)} / ${
                isEn ? "mo" : "tháng"
              }`,
              location: adapted.location,
              experience: adapted.experienceLevel || (isEn ? "Full-time" : "Toàn thời gian"),
              skills: adapted.skillsRequired || [],
              postedTime: formatDate(
                adapted.postedDate,
                isEn ? "en-US" : "vi-VN",
                isEn ? "Recently" : "Mới đăng"
              ),
              matchScore: appliedJobScores[adapted.id] || 0,
              badges: [],
              workplaceType: adapted.workplaceType || "On-site",
              isBackend: true,
            };
          });
          combined.push(...backendItems);
        }
      } catch {
        // Fallback gracefully
      }

      setAllJobs(combined);
      setLoading(false);
    };

    fetchAllJobs();
  }, [debouncedQuery, locationFilter, language, isEn]);

  // Hydrate saved FastMatch score onto already-applied job cards once syncAppliedJobs() resolves
  useEffect(() => {
    if (!appliedJobScores || Object.keys(appliedJobScores).length === 0) return;
    setAllJobs((prev) => {
      let changed = false;
      const next = prev.map((j) => {
        const savedScore = appliedJobScores[j.id];
        if (savedScore && savedScore > 0 && j.matchScore === 0) {
          changed = true;
          return { ...j, matchScore: savedScore };
        }
        return j;
      });
      return changed ? next : prev;
    });
  }, [appliedJobScores]);

  const hasAiScores = useMemo(() => allJobs.some((j) => j.matchScore > 0), [allJobs]);

  // Filter and sort jobs
  const filteredAndSortedJobs = useMemo(() => {
    let result = [...allJobs];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (j) =>
          j.title.toLowerCase().includes(q) ||
          j.company.toLowerCase().includes(q) ||
          j.skills.some((s) => s.toLowerCase().includes(q))
      );
    }

    if (locationFilter !== "Tất cả địa điểm") {
      result = result.filter((j) =>
        j.location.toLowerCase().includes(locationFilter.toLowerCase())
      );
    }

    if (workplaceFilter !== "Tất cả") {
      result = result.filter((j) => j.workplaceType === workplaceFilter);
    }

    if (minScoreFilter > 0) {
      result = result.filter((j) => j.matchScore >= minScoreFilter);
    }

    if (onlySaved) {
      result = result.filter((j) => savedJobIds.includes(j.id));
    }

    // Sort by AI score
    result.sort((a, b) =>
      scoreSortOrder === "desc"
        ? b.matchScore - a.matchScore
        : a.matchScore - b.matchScore
    );

    return result;
  }, [allJobs, searchQuery, locationFilter, workplaceFilter, minScoreFilter, onlySaved, savedJobIds, scoreSortOrder]);

  return (
    <div className="min-h-screen bg-slate-50/50 pb-16">
      {/* Top Header & Navigation Banner */}
      <div className="bg-white border-b border-zinc-200/80 sticky top-0 z-20 backdrop-blur-md bg-white/95">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/jobs"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-200 text-xs font-bold text-zinc-700 hover:text-black hover:bg-zinc-100 transition shadow-2xs cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quay lại chế độ xem chi tiết (Split-view)</span>
            </Link>
            <span className="hidden sm:inline text-zinc-300">|</span>
            <div className="flex items-center gap-2">
              <Columns2 className="w-4 h-4 text-[#00875a]" />
              <h1 className="text-sm sm:text-base font-extrabold text-zinc-900">
                Tất cả việc làm phù hợp AI
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-[#009951] text-white text-xs font-bold shadow-2xs">
                {filteredAndSortedJobs.length}
              </span>
            </div>
          </div>

          {hasAiScores && (
            <div className="flex items-center gap-2 ml-auto">
              <span className="text-xs font-medium text-zinc-500 hidden md:inline">
                Sắp xếp theo:
              </span>
              <div className="relative inline-flex items-center">
                <select
                  value={scoreSortOrder}
                  onChange={(e) => setScoreSortOrder(e.target.value as "desc" | "asc")}
                  className="text-xs font-bold text-zinc-800 bg-white border border-zinc-200 rounded-lg pl-7 pr-7 py-1.5 cursor-pointer hover:border-zinc-400 focus:outline-none focus:ring-1 focus:ring-zinc-900 transition shadow-2xs appearance-none"
                  aria-label="Sắp xếp việc làm"
                >
                  <option value="desc">Điểm AI: Cao → Thấp</option>
                  <option value="asc">Điểm AI: Thấp → Cao</option>
                </select>
                <Sparkles className="w-3.5 h-3.5 text-amber-500 absolute left-2 pointer-events-none" />
                <ArrowUpDown className="w-3 h-3 text-zinc-400 absolute right-2 pointer-events-none" />
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        {/* Search & Filter Bar */}
        <div className="bg-white rounded-2xl p-3 border border-zinc-200/90 shadow-xs mb-6">
          <div className="flex flex-col md:flex-row gap-2.5">
            {/* Input Search */}
            <SmartAutocompleteInput
              value={searchQuery}
              onChange={setSearchQuery}
              suggestions={JOB_SEARCH_SUGGESTIONS}
              openOnFocus={false}
              wrapperClassName="flex-1 relative flex items-center min-w-0"
              leftIcon={<Search className="w-4 h-4 text-zinc-400 absolute left-3.5 pointer-events-none z-10" />}
              placeholder="Chức danh, từ khóa hoặc kỹ năng (React, Next.js, AI, SQL...)"
              className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm bg-transparent border-0 focus:ring-0 outline-none text-zinc-900 placeholder:text-zinc-400 font-medium"
            />

            <div className="hidden md:block w-px h-8 bg-zinc-200 self-center" />

            {/* Location Dropdown */}
            <div className="md:w-56 relative flex items-center">
              <MapPin className="w-4 h-4 text-zinc-400 absolute left-3.5 pointer-events-none" />
              <select
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm bg-transparent border-0 focus:ring-0 outline-none text-zinc-700 font-medium cursor-pointer"
              >
                <option value="Tất cả địa điểm">Tất cả địa điểm</option>
                <option value="Hồ Chí Minh">TP. Hồ Chí Minh</option>
                <option value="Hà Nội">Hà Nội</option>
                <option value="Đà Nẵng">Đà Nẵng</option>
                <option value="Remote">Từ xa (Remote)</option>
              </select>
            </div>

            <div className="hidden md:block w-px h-8 bg-zinc-200 self-center" />

            {/* Workplace Dropdown */}
            <div className="md:w-48 relative flex items-center">
              <Briefcase className="w-4 h-4 text-zinc-400 absolute left-3.5 pointer-events-none" />
              <select
                value={workplaceFilter}
                onChange={(e) => setWorkplaceFilter(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm bg-transparent border-0 focus:ring-0 outline-none text-zinc-700 font-medium cursor-pointer"
              >
                <option value="Tất cả">Tất cả hình thức</option>
                <option value="On-site">Tại văn phòng</option>
                <option value="Hybrid">Linh hoạt (Hybrid)</option>
                <option value="Remote">Từ xa (Remote)</option>
              </select>
            </div>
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
                  ? "bg-[#009951] text-white border-[#009951] shadow-xs font-semibold"
                  : "bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-emerald-50/70 hover:text-[#00875a]"
              }`}
            >
              Tất cả ({allJobs.length})
            </button>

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

            {hasAiScores && (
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
                <span>Độ phù hợp AI ≥ 85%</span>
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

        {/* ============================================================ */}
        {/* 3-COLUMN JOB CARDS GRID (Exact Layout of Image 2 with MATCH) */}
        {/* ============================================================ */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="h-64 bg-white rounded-2xl border border-zinc-200 animate-pulse p-5"
              />
            ))}
          </div>
        ) : filteredAndSortedJobs.length === 0 ? (
          <div className="bg-white rounded-2xl border border-zinc-200 p-12 text-center my-6">
            <Briefcase className="w-12 h-12 text-zinc-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-zinc-800">
              Không tìm thấy việc làm phù hợp với tiêu chí lọc
            </h3>
            <p className="text-xs text-zinc-500 mt-1 max-w-md mx-auto">
              Hãy thử nới lỏng bộ lọc địa điểm, hình thức hoặc tìm kiếm bằng từ khóa kỹ năng khác.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setLocationFilter("Tất cả địa điểm");
                setWorkplaceFilter("Tất cả");
                setMinScoreFilter(0);
                setOnlySaved(false);
              }}
              className="mt-4 px-4 py-2 bg-[#009951] hover:bg-[#008043] text-white text-xs font-bold rounded-xl transition cursor-pointer"
            >
              Đặt lại bộ lọc
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredAndSortedJobs.map((job) => {
              const isSaved = savedJobIds.includes(job.id);
              const isApplied = appliedJobIds.includes(job.id);
              const score = job.matchScore;

              return (
                <div
                  key={job.id}
                  onClick={() => router.push(`/jobs?jobId=${job.id}`)}
                  className="group relative bg-white rounded-2xl p-4 sm:p-5 border border-zinc-200/90 hover:border-emerald-300 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between cursor-pointer"
                >
                  {/* Top Header: Logo + Badges (HOT, PRO, Match) */}
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      {/* Brand Logo */}
                      {job.brand ? (
                        <CompanyBrandLogo
                          brand={job.brand}
                          companyName={job.company}
                          className="group-hover:scale-105 transition-transform duration-200 shrink-0"
                        />
                      ) : (
                        <img
                          src={job.companyLogo || "/favicon.ico"}
                          alt={job.company}
                          className="w-12 h-12 rounded-xl object-contain p-1.5 border border-zinc-200/90 bg-white shrink-0 group-hover:scale-105 transition-transform"
                        />
                      )}

                      {/* Badges Container (HOT, PRO, and MATCH SCORE BADGE) */}
                      <div className="flex items-center gap-1.5 flex-wrap justify-end">
                        {job.badges?.includes("HOT") && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-600 border border-rose-200/80">
                            <Flame className="w-2.5 h-2.5 fill-rose-500 text-rose-500" />
                            HOT
                          </span>
                        )}

                        {job.badges?.includes("PRO") && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200/80">
                            <ShieldCheck className="w-2.5 h-2.5 text-amber-600" />
                            PRO
                          </span>
                        )}

                        {/* MATCH BADGE (Only show real AI scores) */}
                        {score > 0 ? (
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-extrabold px-2 py-0.5 rounded-full border shadow-2xs ${
                              score >= 90
                                ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                                : score >= 80
                                ? "bg-teal-50 text-teal-700 border-teal-300"
                                : score >= 70
                                ? "bg-sky-50 text-sky-700 border-sky-300"
                                : "bg-zinc-50 text-zinc-700 border-zinc-200"
                            }`}
                          >
                            <Sparkles className="w-3 h-3 text-emerald-600 fill-emerald-500/20" />
                            <span>{score}% Match</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-zinc-50 text-zinc-500 border border-zinc-200">
                            Đang tuyển
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Job Title */}
                    <h3 className="font-bold text-sm sm:text-[15px] text-zinc-900 line-clamp-2 mt-3 group-hover:text-[#00875a] transition leading-snug">
                      {job.title}
                    </h3>

                    {/* Company Name with Verified Checkmark */}
                    <div className="flex items-center gap-1.5 mt-1 text-xs text-zinc-600 font-medium">
                      <span className="truncate">{job.company}</span>
                      <CheckCircle2 className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                    </div>

                    {/* Experience & Posted Time */}
                    <div className="flex items-center justify-between text-xs text-zinc-400 mt-2.5 pt-2 border-t border-zinc-100">
                      <div className="flex items-center gap-1.5 text-zinc-600 font-medium text-[11px]">
                        <Briefcase className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <span>{job.experience}</span>
                      </div>
                      <span className="text-[11px] text-zinc-400">{job.postedTime}</span>
                    </div>

                    {/* Skills pills (capped width & count to prevent row height distortion) */}
                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                      {job.skills.slice(0, job.skills.some((s) => s.length > 26) ? 2 : 3).map((skill, sIdx) => (
                        <span
                          key={sIdx}
                          title={skill}
                          className="px-2 py-0.5 bg-zinc-100 text-zinc-700 text-[11px] font-medium rounded-md truncate max-w-full"
                        >
                          {skill}
                        </span>
                      ))}
                      {job.skills.length > (job.skills.some((s) => s.length > 26) ? 2 : 3) && (
                        <span className="px-1.5 py-0.5 bg-zinc-50 text-zinc-400 text-[10px] font-medium rounded self-center">
                          +{job.skills.length - (job.skills.some((s) => s.length > 26) ? 2 : 3)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Bottom Footer: Salary + Location + Heart Button */}
                  <div className="flex items-center justify-between mt-4 pt-3 border-t border-zinc-100">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold text-xs px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                        {job.salary}
                      </span>
                      <span className="text-xs text-zinc-400 flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-zinc-400" />
                        {job.location}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isApplied && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Đã nộp
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSaveJob(job.id);
                        }}
                        className={`p-2 rounded-xl border transition cursor-pointer ${
                          isSaved
                            ? "bg-rose-50 border-rose-200 text-rose-600"
                            : "bg-zinc-50 border-zinc-200 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100"
                        }`}
                        title={isSaved ? "Bỏ lưu tin" : "Lưu tin tuyển dụng"}
                      >
                        <Heart
                          className={`w-4 h-4 ${
                            isSaved ? "fill-rose-500 text-rose-500" : ""
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default function AllJobsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50">
          <div className="w-8 h-8 border-4 border-zinc-900 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <AllJobsContent />
    </Suspense>
  );
}
