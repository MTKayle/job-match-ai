"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Search, X, Briefcase, Sparkles, Building2, MapPin, ArrowRight, Tag, TrendingUp } from "lucide-react";
import { MOCK_JOBS } from "@/mock/data";
import { useAppStore } from "@/store/useAppStore";
import { formatSalary } from "@/lib/utils";

interface RealtimeSearchProps {
  className?: string;
  isMobile?: boolean;
  onSelect?: () => void;
}

export function RealtimeSearch({ className = "", isMobile = false, onSelect }: RealtimeSearchProps) {
  const router = useRouter();
  const { language, currentRole } = useAppStore();
  const isVi = language === "vi";

  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Popular / Trending search suggestions
  const popularKeywords = useMemo(
    () => [
      "React",
      "Next.js",
      "AI Engineer",
      "Frontend",
      "Node.js",
      "UI/UX",
      "FPT Software"
    ],
    []
  );

  // Filter jobs in realtime
  const filteredJobs = useMemo(() => {
    if (!query.trim()) return [];
    const q = query.toLowerCase().trim();
    return MOCK_JOBS.filter((job) => {
      const matchTitle = job.title.toLowerCase().includes(q);
      const matchCompany = job.company.toLowerCase().includes(q);
      const matchLocation = job.location.toLowerCase().includes(q);
      const matchSkills =
        job.skillsRequired?.some((s) => s.toLowerCase().includes(q)) ||
        job.skillsPreferred?.some((s) => s.toLowerCase().includes(q));
      return matchTitle || matchCompany || matchLocation || matchSkills;
    }).slice(0, 4);
  }, [query]);

  // Filter skills in realtime
  const matchingSkills = useMemo(() => {
    if (!query.trim()) return [];
    const q = query.toLowerCase().trim();
    const allSkills = Array.from(
      new Set(MOCK_JOBS.flatMap((j) => [...(j.skillsRequired || []), ...(j.skillsPreferred || [])]))
    );
    return allSkills.filter((s) => s.toLowerCase().includes(q)).slice(0, 4);
  }, [query]);

  const handleSearchSubmit = (keyword?: string) => {
    const term = (keyword !== undefined ? keyword : query).trim();
    setIsOpen(false);
    if (onSelect) onSelect();
    if (term) {
      router.push(`/jobs?query=${encodeURIComponent(term)}`);
    } else {
      router.push("/jobs");
    }
  };

  const handleSelectJob = (jobId: string, jobTitle: string) => {
    setIsOpen(false);
    if (onSelect) onSelect();
    router.push(`/jobs?query=${encodeURIComponent(jobTitle)}&jobId=${jobId}`);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Search Input Box */}
      <div className="relative w-full flex items-center">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleSearchSubmit();
            }
          }}
          placeholder={
            isVi
              ? currentRole === "candidate"
                ? "Tìm việc theo chức danh, kỹ năng..."
                : "Tìm ứng viên, kỹ năng cần tuyển..."
              : currentRole === "candidate"
              ? "Search jobs by title, skills..."
              : "Search candidates, skills..."
          }
          className={`w-full pl-9 pr-8 py-2 bg-white text-xs sm:text-sm text-slate-900 placeholder-slate-400 rounded-xl border transition-all duration-200 shadow-2xs ${
            isOpen
              ? "border-emerald-600 ring-2 ring-emerald-600/20 bg-white"
              : "border-slate-200 hover:border-slate-300"
          }`}
        />

        {/* Clear Button */}
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            className="absolute right-2.5 p-1 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition cursor-pointer"
            aria-label="Xóa"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Real-time Autocomplete Dropdown */}
      {isOpen && (
        <div
          className={`absolute left-0 top-full mt-2 bg-white rounded-2xl shadow-2xl border border-slate-200/90 py-2.5 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150 ${
            isMobile ? "w-full" : "w-80 sm:w-96 md:w-[420px] max-w-[calc(100vw-32px)]"
          }`}
        >
          {query.trim().length > 0 ? (
            /* Khi đã gõ từ khóa: Hiển thị kết quả Realtime */
            <div>
              {/* Header gợi ý */}
              <div className="px-3.5 py-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between border-b border-slate-100 pb-2">
                <span>{isVi ? "Gợi ý việc làm theo thời gian thực" : "Live Job Suggestions"}</span>
                <span className="text-emerald-700 font-semibold text-[10px]">
                  {filteredJobs.length} {isVi ? "kết quả" : "results"}
                </span>
              </div>

              {/* Danh sách công việc gợi ý */}
              {filteredJobs.length > 0 ? (
                <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                  {filteredJobs.map((job) => (
                    <div
                      key={job.id}
                      onClick={() => handleSelectJob(job.id, job.title)}
                      className="p-3 hover:bg-emerald-50/50 transition cursor-pointer flex items-start gap-2.5 group"
                    >
                      {/* Logo công ty */}
                      <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center p-1 mt-0.5 group-hover:border-emerald-500/40 transition">
                        <img src={job.companyLogo} alt={job.company} className="w-full h-full object-contain" />
                      </div>

                      {/* Thông tin việc làm */}
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-slate-900 group-hover:text-emerald-700 transition line-clamp-1">
                          {job.title}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500 truncate">
                          <span className="font-medium text-slate-700">{job.company}</span>
                          <span>•</span>
                          <span className="flex items-center gap-0.5 text-slate-400">
                            <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                            {job.location}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                          <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-md text-[10px] font-bold">
                            {formatSalary(job.minSalary, job.maxSalary, job.currency)}
                          </span>
                          <span className="px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px] font-medium">
                            {job.workplaceType}
                          </span>
                        </div>
                      </div>

                      <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-emerald-700 group-hover:translate-x-0.5 transition shrink-0 mt-1" />
                    </div>
                  ))}
                </div>
              ) : (
                /* Không tìm thấy công việc nào */
                <div className="p-4 text-center">
                  <p className="text-xs font-semibold text-slate-700">
                    {isVi ? "Chưa tìm thấy việc làm trực tiếp" : "No direct jobs found"}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {isVi
                      ? `Thử tìm kiếm với từ khóa "${query}" trên toàn hệ thống`
                      : `Try searching for "${query}" across all listings`}
                  </p>
                </div>
              )}

              {/* Kỹ năng liên quan */}
              {matchingSkills.length > 0 && (
                <div className="p-3 bg-slate-50/70 border-t border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1">
                    <Tag className="w-3 h-3 text-emerald-600" />
                    <span>{isVi ? "Kỹ năng & Chức danh liên quan:" : "Matching Skills:"}</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {matchingSkills.map((skill, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSearchSubmit(skill)}
                        className="px-2.5 py-1 bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 hover:border-emerald-200 rounded-lg text-xs font-medium transition cursor-pointer shadow-2xs"
                      >
                        #{skill}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Nút Xem tất cả kết quả */}
              <div className="p-2 border-t border-slate-100 bg-white">
                <button
                  type="button"
                  onClick={() => handleSearchSubmit(query)}
                  className="w-full py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                >
                  <span>
                    {isVi ? `Xem tất cả việc làm cho "${query}"` : `View all results for "${query}"`}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            /* Khi chưa gõ: Hiển thị từ khóa thịnh hành & việc làm nổi bật */
            <div>
              <div className="px-3.5 py-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-2">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                <span>{isVi ? "Từ khóa tìm kiếm phổ biến" : "Popular Searches"}</span>
              </div>

              {/* Danh sách từ khóa thịnh hành */}
              <div className="p-3 flex flex-wrap gap-1.5">
                {popularKeywords.map((kw, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setQuery(kw);
                      handleSearchSubmit(kw);
                    }}
                    className="px-2.5 py-1 bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200/80 hover:border-emerald-300 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1"
                  >
                    <Search className="w-3 h-3 text-slate-400" />
                    <span>{kw}</span>
                  </button>
                ))}
              </div>

              {/* Top việc làm nổi bật */}
              <div className="border-t border-slate-100 p-2.5 bg-slate-50/50">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1 px-1">
                  <Sparkles className="w-3 h-3 text-amber-500" />
                  <span>{isVi ? "Việc làm nổi bật hôm nay" : "Featured Today"}</span>
                </div>
                <div className="space-y-1">
                  {MOCK_JOBS.slice(0, 2).map((j) => (
                    <div
                      key={j.id}
                      onClick={() => handleSelectJob(j.id, j.title)}
                      className="p-2 bg-white rounded-xl border border-slate-200/60 hover:border-emerald-300 hover:bg-emerald-50/40 transition cursor-pointer flex items-center justify-between"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="text-xs font-bold text-slate-800 truncate">{j.title}</p>
                        <p className="text-[10px] text-slate-500 mt-0.5">{j.company}</p>
                      </div>
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded shrink-0">
                        {formatSalary(j.minSalary, j.maxSalary, j.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
