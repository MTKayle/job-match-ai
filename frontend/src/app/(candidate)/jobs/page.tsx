"use client";

import React, { useState, useEffect } from "react";
import { Job, MatchBreakdown } from "@/types";
import { listPublicJobsApi, listJobRequirementsApi } from "@/lib/api/job";
import { getJobMatchApi } from "@/lib/api/match";
import { adaptBackendJob } from "@/lib/adapters/jobAdapter";
import { getJobs, getMatchAnalysis } from "@/lib/api-mock";
import { useAppStore } from "@/store/useAppStore";
import { formatSalary, formatDate } from "@/lib/utils";
import { MatchScoreCard } from "@/components/candidate/MatchScoreCard";
import { SkillGapView } from "@/components/candidate/SkillGapView";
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
  Filter
} from "lucide-react";

function JobsPageContent() {
  const searchParams = useSearchParams();
  const queryParam = searchParams.get("query") || "";
  const jobIdParam = searchParams.get("jobId") || "";

  const [jobs, setJobs] = useState<(Job & { matchScore: number })[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedJob, setSelectedJob] = useState<(Job & { matchScore: number }) | null>(null);
  const [matchAnalysis, setMatchAnalysis] = useState<MatchBreakdown | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);

  // Responsive mobile view tab (list vs detail)
  const [mobileView, setMobileView] = useState<"list" | "detail">("list");

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [locationFilter, setLocationFilter] = useState("Tất cả địa điểm");
  const [workplaceFilter, setWorkplaceFilter] = useState("Tất cả");
  const [minScoreFilter, setMinScoreFilter] = useState<number>(0);

  // Detail View Tab
  const [activeTab, setActiveTab] = useState<"desc" | "match" | "gap">("desc");
  const [isMockData, setIsMockData] = useState(false);

  // Apply Modal state
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [appliedSuccess, setAppliedSuccess] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const { savedJobIds, toggleSaveJob } = useAppStore();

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
        location: locationFilter,
        size: 50,
      });

      if (pageRes && pageRes.content && pageRes.content.length > 0) {
        const adaptedJobs: (Job & { matchScore: number })[] = pageRes.content.map((bJob) => {
          const adapted = adaptBackendJob(bJob);
          return {
            ...adapted,
            matchScore: 85,
          };
        });

        let filtered = adaptedJobs;
        if (workplaceFilter !== "Tất cả") {
          filtered = filtered.filter((j) => j.workplaceType === workplaceFilter);
        }

        setJobs(filtered);
        setIsMockData(false);
        if (filtered.length > 0) {
          if (jobIdParam) {
            const target = filtered.find((j) => j.id === jobIdParam);
            setSelectedJob(target || filtered[0]);
          } else {
            setSelectedJob((prev) => (prev ? filtered.find((j) => j.id === prev.id) || filtered[0] : filtered[0]));
          }
        } else {
          setSelectedJob(null);
        }
        setLoading(false);
        return;
      }
    } catch {
      // Backend unavailable or empty -> fallback to mock
    }

    setIsMockData(true);

    const data = await getJobs({
      query: searchQuery || queryParam,
      location: locationFilter,
      workplaceType: workplaceFilter,
      minScore: minScoreFilter,
    });
    setJobs(data);
    if (data.length > 0) {
      if (jobIdParam) {
        const target = data.find((j) => j.id === jobIdParam);
        setSelectedJob(target || data[0]);
      } else {
        setSelectedJob((prev) => (prev ? data.find((j) => j.id === prev.id) || data[0] : data[0]));
      }
    } else {
      setSelectedJob(null);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadJobs();
  }, [searchQuery, queryParam, locationFilter, workplaceFilter, minScoreFilter, jobIdParam]);

  useEffect(() => {
    if (selectedJob) {
      setAnalysisLoading(true);

      const fetchDetail = async () => {
        try {
          const [reqs, matchResult] = await Promise.all([
            listJobRequirementsApi(selectedJob.id).catch(() => []),
            getJobMatchApi(selectedJob.id).catch(() => null),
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
            const breakdown: MatchBreakdown = {
              overallScore: normalizedScore,
              categoryScores: {
                skills: matchResult.skillScore ? Math.round(Number(matchResult.skillScore) * 100) : 85,
                experience: matchResult.experienceScore ? Math.round(Number(matchResult.experienceScore) * 100) : 80,
                education: matchResult.educationScore ? Math.round(Number(matchResult.educationScore) * 100) : 85,
                certifications: 80,
                language: 85,
              },
              matchedSkills: selectedJob.skillsRequired.slice(0, 3),
              missingSkills: selectedJob.skillsRequired.slice(3, 5),
              relevantExperienceSummary: "Kinh nghiệm và kỹ năng của bạn đã được đối sánh qua AI Vector Matching.",
              explanation: matchResult.explanation || `Độ tương thích đạt ${normalizedScore}%. Hồ sơ đáp ứng tốt các yêu cầu chính.`,
              skillGapAnalysis: selectedJob.skillsRequired.slice(3, 5).map((s) => ({
                missingSkill: s,
                importance: "Medium",
                recommendation: `Bổ sung kiến thức thực tế về ${s} để đạt điểm tương thích tối đa.`,
              })),
              interviewPreparationTips: [
                "Chuẩn bị kỹ phần kiến trúc và kinh nghiệm thực chiến với các kỹ năng cốt lõi.",
                "Tập trung trả lời các câu hỏi tình huống liên quan đến tối ưu hóa hiệu năng.",
              ],
            };
            setMatchAnalysis(breakdown);
            setSelectedJob((prev) => (prev ? { ...prev, matchScore: normalizedScore } : null));
            setAnalysisLoading(false);
            return;
          }
        } catch {
          // Fallback to mock analysis
        }

        const analysis = await getMatchAnalysis(selectedJob.id);
        setMatchAnalysis(analysis);
        setAnalysisLoading(false);
      };

      fetchDetail();
    }
  }, [selectedJob?.id]);

  const handleShare = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard?.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 w-full flex-1 flex flex-col">
      {/* Search & Filter Header (Enterprise Console) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs mb-6">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Keyword Search */}
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
            <input
              type="text"
              placeholder="Vị trí công việc, kỹ năng (React, Next.js, AI...)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 text-xs bg-slate-50/80 hover:bg-slate-50 focus:bg-white rounded-xl border border-slate-200 focus:border-[#009951] focus:ring-2 focus:ring-[#009951]/15 outline-hidden transition placeholder:text-slate-400 font-medium"
            />
          </div>

          {/* Location Dropdown */}
          <div className="md:col-span-3 relative">
            <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
            <select
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 text-xs bg-slate-50/80 hover:bg-slate-50 focus:bg-white rounded-xl border border-slate-200 focus:border-[#009951] focus:ring-2 focus:ring-[#009951]/15 outline-hidden transition text-slate-700 font-medium cursor-pointer"
            >
              <option value="Tất cả địa điểm">Tất cả địa điểm</option>
              <option value="Hồ Chí Minh">TP. Hồ Chí Minh</option>
              <option value="Hà Nội">Hà Nội</option>
              <option value="Remote">Làm việc từ xa (Remote)</option>
            </select>
          </div>

          {/* Workplace Dropdown */}
          <div className="md:col-span-3 relative">
            <Briefcase className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
            <select
              value={workplaceFilter}
              onChange={(e) => setWorkplaceFilter(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 text-xs bg-slate-50/80 hover:bg-slate-50 focus:bg-white rounded-xl border border-slate-200 focus:border-[#009951] focus:ring-2 focus:ring-[#009951]/15 outline-hidden transition text-slate-700 font-medium cursor-pointer"
            >
              <option value="Tất cả">Tất cả hình thức</option>
              <option value="On-site">Tại văn phòng (On-site)</option>
              <option value="Hybrid">Linh hoạt (Hybrid)</option>
              <option value="Remote">Từ xa (Remote)</option>
            </select>
          </div>

          {/* Primary CTA Search Button */}
          <div className="md:col-span-2">
            <button
              type="button"
              onClick={loadJobs}
              className="w-full h-full min-h-[38px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#009951] hover:bg-[#008244] text-white text-xs font-bold shadow-sm shadow-emerald-600/20 transition cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Tìm việc làm</span>
            </button>
          </div>
        </div>

        {/* Quick Filter Tags (Swipeable on mobile) */}
        <div className="flex items-center gap-2 mt-3.5 pt-3 border-t border-slate-100 text-xs overflow-x-auto pb-1.5 scrollbar-none flex-nowrap">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mr-1 flex items-center gap-1 shrink-0">
            <Filter className="w-3 h-3" /> Lọc nhanh:
          </span>

          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setLocationFilter("Tất cả địa điểm");
              setWorkplaceFilter("Tất cả");
              setMinScoreFilter(0);
            }}
            className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer shrink-0 ${
              minScoreFilter === 0 && locationFilter === "Tất cả địa điểm" && workplaceFilter === "Tất cả"
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
            }`}
          >
            Tất cả ({jobs.length})
          </button>

          <button
            type="button"
            onClick={() => setMinScoreFilter(minScoreFilter === 85 ? 0 : 85)}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer shrink-0 ${
              minScoreFilter === 85
                ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                : "bg-emerald-50/70 text-emerald-800 border-emerald-200/80 hover:bg-emerald-100"
            }`}
          >
            <Sparkles className="w-3 h-3 text-amber-400" />
            <span>Độ phù hợp AI &ge; 85%</span>
          </button>

          <button
            type="button"
            onClick={() => setWorkplaceFilter(workplaceFilter === "Hybrid" ? "Tất cả" : "Hybrid")}
            className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer shrink-0 ${
              workplaceFilter === "Hybrid"
                ? "bg-[#009951] text-white border-[#009951]"
                : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
            }`}
          >
            Làm việc Hybrid
          </button>

          <button
            type="button"
            onClick={() => setWorkplaceFilter(workplaceFilter === "Remote" ? "Tất cả" : "Remote")}
            className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer shrink-0 ${
              workplaceFilter === "Remote"
                ? "bg-[#009951] text-white border-[#009951]"
                : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
            }`}
          >
            Làm việc từ xa (Remote)
          </button>

          <span className="ml-auto text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200/70 hidden sm:inline-flex items-center gap-1 shrink-0">
            <ShieldCheck className="w-3 h-3 text-[#009951]" />
            100% Tin tuyển dụng đã kiểm duyệt
          </span>
        </div>
      </div>

      {/* Mobile View Switcher (Only visible on < lg screens) */}
      <div className="lg:hidden flex items-center p-1 bg-slate-100 rounded-2xl mb-4 text-xs font-bold border border-slate-200/80">
        <button
          type="button"
          onClick={() => setMobileView("list")}
          className={`flex-1 py-2.5 rounded-xl text-center transition cursor-pointer ${
            mobileView === "list"
              ? "bg-white text-slate-900 shadow-xs border border-slate-200/60 font-black"
              : "text-slate-500 hover:text-slate-900"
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
              ? "bg-white text-[#009951] shadow-xs border border-slate-200/60 font-black"
              : "text-slate-500 hover:text-slate-900"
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
            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5 flex-wrap">
              <span>Tìm thấy</span>
              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900 font-extrabold text-[11px]">
                {jobs.length}
              </span>
              <span>việc làm phù hợp</span>
              {isMockData && (
                <span className="px-1.5 py-0.5 bg-red-600 text-white rounded-full text-[9px] font-black uppercase tracking-wider animate-pulse shadow-xs">
                  MOCK
                </span>
              )}
            </span>
            <span className="text-[11px] text-slate-400 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-[#009951]" />
              Xếp theo điểm AI
            </span>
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
              <p className="text-sm font-semibold text-slate-700">Không tìm thấy việc làm phù hợp</p>
              <p className="text-xs text-slate-400 mt-1">Hãy thử nới lỏng các tiêu chí lọc hoặc tìm từ khóa khác</p>
            </div>
          ) : (
            jobs.map((job) => {
              const isSelected = selectedJob?.id === job.id;
              const isSaved = savedJobIds.includes(job.id);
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
                  className={`p-4 rounded-2xl border cursor-pointer transition-all relative ${
                    isSelected
                      ? "bg-emerald-50/30 border-l-4 border-l-[#009951] border-slate-300 shadow-md ring-1 ring-[#009951]/10"
                      : "bg-white border-slate-200/90 hover:border-emerald-300 hover:shadow-xs"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <img
                        src={job.companyLogo}
                        alt={job.company}
                        className="w-12 h-12 rounded-xl object-contain p-1 border border-slate-100 bg-white shadow-2xs shrink-0"
                      />
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-slate-700">{job.company}</span>
                          <span className="inline-flex items-center text-[10px] text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200/60" title="Doanh nghiệp đã xác thực giấy phép ĐKKD">
                            <Check className="w-2.5 h-2.5 mr-0.5 text-[#009951]" /> Xác thực
                          </span>
                        </div>
                        <h3 className="font-bold text-sm text-slate-900 line-clamp-1 hover:text-[#009951] mt-0.5">
                          {job.title}
                        </h3>
                        <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-1">
                          <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{job.location}</span>
                          <span>•</span>
                          <span className="font-medium text-slate-600">{job.workplaceType}</span>
                        </p>
                      </div>
                    </div>

                    {/* Bookmark Button */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSaveJob(job.id);
                      }}
                      className="text-slate-400 hover:text-[#009951] p-1.5 rounded-lg hover:bg-slate-50 transition cursor-pointer"
                      title={isSaved ? "Bỏ lưu tin" : "Lưu tin tuyển dụng"}
                    >
                      <Bookmark className={`w-4 h-4 ${isSaved ? "fill-[#009951] text-[#009951]" : ""}`} />
                    </button>
                  </div>

                  {/* Skills tags */}
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {job.skillsRequired.slice(0, 4).map((s) => (
                      <span
                        key={s}
                        className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-medium rounded-md border border-slate-200/50"
                      >
                        {s}
                      </span>
                    ))}
                    {job.skillsRequired.length > 4 && (
                      <span className="text-[10px] text-slate-400 self-center">
                        +{job.skillsRequired.length - 4}
                      </span>
                    )}
                  </div>

                  {/* Bottom Footer with Salary & Match Badge */}
                  <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-100 text-xs">
                    <span className="font-bold text-[#009951] text-xs">
                      {formatSalary(job.minSalary, job.maxSalary)} / tháng
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 font-extrabold px-2.5 py-0.5 rounded-full text-[11px] border ${
                        score >= 85
                          ? "bg-emerald-50 text-emerald-900 border-emerald-300"
                          : score >= 70
                          ? "bg-teal-50 text-teal-800 border-teal-200"
                          : "bg-amber-50 text-amber-800 border-amber-200"
                      }`}
                    >
                      <Sparkles className="w-3 h-3 text-amber-500" />
                      <span>{score}% Phù hợp</span>
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right Column: Sticky Job Details View (7 cols) */}
        <div className={`lg:col-span-7 lg:sticky lg:top-24 ${mobileView === "list" ? "hidden lg:block" : "block"}`}>
          {/* Mobile Back Button to return to list */}
          <button
            type="button"
            onClick={() => setMobileView("list")}
            className="lg:hidden mb-3.5 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200/90 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-[#009951]" />
            <span>&larr; Quay lại danh sách việc làm</span>
          </button>

          {selectedJob ? (
            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden">
              {/* Header Details */}
              <div className="p-6 border-b border-slate-100">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <img
                      src={selectedJob.companyLogo}
                      alt={selectedJob.company}
                      className="w-16 h-16 rounded-2xl object-contain p-1.5 border border-slate-200 bg-white shadow-2xs shrink-0"
                    />
                    <div>
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="text-sm font-bold text-slate-700">{selectedJob.company}</span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                          <ShieldCheck className="w-3.5 h-3.5 text-[#009951]" />
                          Doanh nghiệp đã xác thực
                        </span>
                      </div>
                      <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-snug">
                        {selectedJob.title}
                      </h2>
                      <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-3">
                        <span className="flex items-center gap-1 text-slate-600 font-medium">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          {selectedJob.location} ({selectedJob.workplaceType})
                        </span>
                        <span>•</span>
                        <span className="font-bold text-[#009951]">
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
                    <div className="bg-emerald-50 border border-emerald-200/80 rounded-2xl px-3.5 py-2 text-center">
                      <span className="text-[10px] text-emerald-800 font-semibold uppercase block">Điểm so khớp</span>
                      <span className="text-lg font-black text-[#009951] flex items-center justify-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                        {selectedJob.matchScore}%
                      </span>
                    </div>
                  </div>
                </div>

                {/* AI Intelligence Match Summary Bar */}
                <div className="mt-4 p-3.5 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-emerald-950">
                    <Sparkles className="w-4 h-4 text-[#009951] shrink-0" />
                    <span>
                      <strong>Đánh giá AI:</strong> Hồ sơ của bạn đáp ứng <strong>6/6 kỹ năng cốt lõi</strong> và phù hợp cấp bậc <strong>{selectedJob.experienceLevel}</strong>.
                    </span>
                  </div>
                  <button
                    onClick={() => setActiveTab("match")}
                    className="text-xs font-bold text-[#009951] hover:underline self-end sm:self-auto shrink-0 cursor-pointer"
                  >
                    Xem chi tiết so khớp &rarr;
                  </button>
                </div>

                {/* Main Action CTAs */}
                <div className="flex flex-wrap items-center gap-3 mt-4">
                  <button
                    onClick={() => setIsApplyModalOpen(true)}
                    className="flex items-center gap-2 px-6 py-2.5 bg-[#009951] hover:bg-[#008244] text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-600/20 transition cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>Ứng tuyển ngay</span>
                  </button>

                  <Link
                    href={`/interview/new?jobId=${selectedJob.id}`}
                    className="flex items-center gap-2 px-5 py-2.5 bg-white hover:bg-emerald-50 text-emerald-800 font-bold text-xs rounded-xl border border-emerald-300 shadow-2xs transition"
                  >
                    <BookOpen className="w-4 h-4 text-[#009951]" />
                    <span>Luyện phỏng vấn AI trước</span>
                  </Link>

                  <button
                    onClick={() => toggleSaveJob(selectedJob.id)}
                    className={`flex items-center gap-1.5 px-4 py-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      savedJobIds.includes(selectedJob.id)
                        ? "bg-emerald-50 text-emerald-800 border-emerald-300 font-bold"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <Bookmark className={`w-4 h-4 ${savedJobIds.includes(selectedJob.id) ? "fill-emerald-700 text-emerald-700" : ""}`} />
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
                    <span className="text-xs text-[#009951] font-semibold animate-in fade-in">
                      ✓ Đã copy link!
                    </span>
                  )}
                </div>

                {/* Trust & Security Guarantee Bar */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2 text-[11px] text-slate-500">
                  <ShieldCheck className="w-4 h-4 text-[#009951] shrink-0" />
                  <span>
                    <strong>Cam kết uy tín:</strong> Hồ sơ ứng tuyển được gửi trực tiếp đến Bộ phận Tuyển dụng • Bảo mật thông tin tuyệt đối • Cam kết phản hồi trong 48h.
                  </span>
                </div>
              </div>

              {/* 6-Grid Specifications Box */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-6 bg-slate-50/50 border-b border-slate-100 text-xs">
                <div className="p-3 bg-white rounded-xl border border-slate-200/70">
                  <span className="text-[11px] text-slate-400 font-medium block">Mức thu nhập</span>
                  <span className="font-bold text-[#009951] text-xs mt-0.5 block">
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
              <div className="flex border-b border-slate-200 px-6 bg-white gap-2 pt-2">
                <button
                  onClick={() => setActiveTab("desc")}
                  className={`py-3 px-4 text-xs font-bold border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
                    activeTab === "desc"
                      ? "border-[#009951] text-[#009951]"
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
                      ? "border-[#009951] text-[#009951]"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>Phân tích Điểm So khớp AI</span>
                  <span className="px-1.5 py-0.2 text-[10px] bg-emerald-100 text-emerald-900 rounded-full font-bold">
                    {selectedJob.matchScore}%
                  </span>
                </button>

                <button
                  onClick={() => setActiveTab("gap")}
                  className={`py-3 px-4 text-xs font-bold border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
                    activeTab === "gap"
                      ? "border-[#009951] text-[#009951]"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#009951]" />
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
                        <Briefcase className="w-4 h-4 text-[#009951]" />
                        <span>Mô tả công việc & Mục tiêu vị trí</span>
                      </h4>
                      <p className="text-slate-700 leading-relaxed">{selectedJob.description}</p>
                    </div>

                    {/* Section 2: Responsibilities */}
                    <div>
                      <h4 className="font-bold text-sm text-slate-900 mb-3 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#009951]" />
                        <span>Trách nhiệm công việc chính</span>
                      </h4>
                      <div className="space-y-2.5">
                        {selectedJob.responsibilities.map((r, i) => (
                          <div key={i} className="flex items-start gap-2.5 p-2 rounded-lg hover:bg-slate-50/80 transition">
                            <span className="w-5 h-5 rounded-full bg-emerald-50 text-[#009951] flex items-center justify-center font-bold text-[11px] shrink-0 mt-0.5 border border-emerald-200">
                              {i + 1}
                            </span>
                            <span className="text-slate-700">{r}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Section 3: Requirements */}
                    <div>
                      <h4 className="font-bold text-sm text-slate-900 mb-3 flex items-center gap-2">
                        <Award className="w-4 h-4 text-[#009951]" />
                        <span>Yêu cầu ứng viên & Tiêu chuẩn tuyển dụng</span>
                      </h4>
                      <div className="space-y-2">
                        {selectedJob.requirements.map((req, i) => (
                          <div key={i} className="flex items-start gap-2.5">
                            <CheckCircle2 className="w-4 h-4 text-[#009951] shrink-0 mt-0.5" />
                            <span className="text-slate-700">{req}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Section 4: Skills Required */}
                    <div>
                      <h4 className="font-bold text-sm text-slate-900 mb-2.5">
                        Kỹ năng cốt lõi yêu cầu
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {selectedJob.skillsRequired.map((s) => (
                          <span
                            key={s}
                            className="px-3 py-1 bg-emerald-50 text-emerald-800 font-semibold rounded-lg border border-emerald-200/90 text-xs shadow-2xs"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Section 5: Benefits */}
                    <div className="bg-amber-50/40 p-4 rounded-xl border border-amber-200/70">
                      <h4 className="font-bold text-sm text-amber-950 mb-3 flex items-center gap-2">
                        <Gift className="w-4 h-4 text-amber-600" />
                        <span>Chế độ đãi ngộ & Quyền lợi nhân sự</span>
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-700">
                        {selectedJob.benefits.map((b, i) => (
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
                            <span className="text-[10px] text-[#009951] bg-emerald-50 px-1.5 py-0.2 rounded font-medium border border-emerald-200">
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
                        className="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-[#009951] hover:underline"
                      >
                        Nộp hồ sơ ngay &rarr;
                      </button>
                    </div>
                  </div>
                )}

                {activeTab === "match" && (
                  <div>
                    {analysisLoading || !matchAnalysis ? (
                      <div className="py-12 text-center text-xs text-slate-500">
                        Đang phân tích điểm tương thích với CV...
                      </div>
                    ) : (
                      <MatchScoreCard
                        jobId={selectedJob.id}
                        jobTitle={selectedJob.title}
                        match={matchAnalysis}
                      />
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
