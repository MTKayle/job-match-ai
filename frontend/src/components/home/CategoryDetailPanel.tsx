"use client";

import React from "react";
import Link from "next/link";
import { Flame, ChevronsDown } from "lucide-react";
import { CATEGORY_DETAILS } from "@/mock/categoryDetails";

interface CategoryDetailPanelProps {
  categoryKey: string;
  categoryName: string;
  isVi: boolean;
  onSelectKeyword?: (keyword: string) => void;
}

export default function CategoryDetailPanel({
  categoryKey,
  categoryName,
  isVi,
  onSelectKeyword,
}: CategoryDetailPanelProps) {
  const data = CATEGORY_DETAILS[categoryKey];

  if (!data) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-slate-400">
        <p className="text-sm font-medium">
          {isVi
            ? `Xem việc làm ngành "${categoryName}"`
            : `Explore jobs in "${categoryName}"`}
        </p>
        <Link
          href={`/jobs?query=${encodeURIComponent(categoryKey)}`}
          className="mt-3 px-4 py-2 bg-[#00b14f] text-white text-xs font-bold rounded-full hover:bg-[#009643] transition"
        >
          {isVi ? "Xem tất cả việc làm" : "View all jobs"}
        </Link>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-white rounded-2xl flex flex-col overflow-hidden animate-in fade-in duration-150">
      {/* Scrollable Container with TopCV styling */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 pr-3 space-y-3.5 scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent hover:scrollbar-thumb-slate-300">
        {/* Hot Tags Section: "Được tìm kiếm nhiều" */}
        {data.hotTags && data.hotTags.length > 0 && (
          <div className="flex items-start gap-4 pb-2">
            <div className="w-32 sm:w-40 shrink-0 font-bold text-slate-800 text-xs sm:text-[13px] pt-1">
              {isVi ? "Được tìm kiếm nhiều" : "Popular Searches"}
            </div>
            <div className="flex-1 flex flex-wrap gap-2">
              {data.hotTags.map((tag, idx) => (
                <Link
                  key={idx}
                  href={`/jobs?query=${encodeURIComponent(tag)}`}
                  onClick={(e) => {
                    if (onSelectKeyword) {
                      e.preventDefault();
                      onSelectKeyword(tag);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border border-red-200/90 bg-[#fff5f5] text-[#d93838] hover:bg-red-100/70 hover:border-red-300 transition-colors shadow-xs group"
                >
                  <Flame className="w-3.5 h-3.5 text-red-500 fill-red-500/80 group-hover:scale-110 transition-transform shrink-0" />
                  <span>{tag}</span>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Grouped Subcategories */}
        {data.groups &&
          data.groups.map((group, gIdx) => (
            <div
              key={gIdx}
              className="flex items-start gap-4 pt-3 pb-1 border-t border-slate-100"
            >
              <div className="w-32 sm:w-40 shrink-0 font-bold text-slate-800 text-xs sm:text-[13px] pt-1 leading-snug">
                {group.title}
              </div>
              <div className="flex-1 flex flex-wrap gap-2">
                {group.items.map((item, iIdx) => (
                  <Link
                    key={iIdx}
                    href={`/jobs?query=${encodeURIComponent(item)}`}
                    onClick={(e) => {
                      if (onSelectKeyword) {
                        e.preventDefault();
                        onSelectKeyword(item);
                      }
                    }}
                    className="inline-block px-3 py-1 rounded-full text-xs font-medium bg-slate-100/90 text-slate-700 hover:bg-emerald-50 hover:text-[#00b14f] hover:border-emerald-200 border border-transparent transition-colors"
                  >
                    {item}
                  </Link>
                ))}
              </div>
            </div>
          ))}
      </div>

      {/* Floating Bottom Right Badge: "Cuộn để xem" */}
      <div className="absolute bottom-2.5 right-4 pointer-events-none select-none z-10">
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#eafaf1] text-[#00b14f] text-[11px] font-semibold border border-[#c1f0d5] shadow-xs">
          <ChevronsDown className="w-3 h-3 text-[#00b14f]" />
          <span>{isVi ? "Cuộn để xem" : "Scroll to see more"}</span>
        </span>
      </div>
    </div>
  );
}
