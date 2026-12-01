"use client";

import React from "react";
import Link from "next/link";
import { Flame, ChevronsDown } from "lucide-react";
import { CATEGORY_DETAILS } from "@/lib/constants/categoryDetails";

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
      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-zinc-400">
        <p className="text-sm font-medium">
          {isVi
            ? `Xem việc làm ngành "${categoryName}"`
            : `Explore jobs in "${categoryName}"`}
        </p>
        <Link
          href={`/jobs?query=${encodeURIComponent(categoryKey)}`}
          className="mt-3 px-4 py-2 bg-[#009951] text-white text-xs font-medium rounded-full hover:bg-[#008043] transition"
        >
          {isVi ? "Xem tất cả việc làm" : "View all jobs"}
        </Link>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-white rounded-xl flex flex-col overflow-hidden animate-in fade-in duration-150">
      {/* Scrollable Container with Minimal styling */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 pr-3 space-y-3.5 scrollbar-thin scrollbar-thumb-zinc-200 scrollbar-track-transparent hover:scrollbar-thumb-zinc-300">
        {/* Hot Tags Section: "Được tìm kiếm nhiều" */}
        {data.hotTags && data.hotTags.length > 0 && (
          <div className="flex items-start gap-4 pb-2">
            <div className="w-32 sm:w-40 shrink-0 font-bold text-zinc-900 text-xs sm:text-[13px] pt-1">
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
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border border-rose-200/80 bg-rose-50 text-rose-700 hover:bg-rose-100/80 transition-all shadow-2xs group active:scale-95"
                >
                  <Flame className="w-3.5 h-3.5 text-rose-600 fill-rose-500 group-hover:scale-110 transition-transform shrink-0" />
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
              className="flex items-start gap-4 pt-3 pb-1 border-t border-zinc-100"
            >
              <div className="w-32 sm:w-40 shrink-0 font-bold text-zinc-900 text-xs sm:text-[13px] pt-1 leading-snug">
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
                    className="inline-block px-3 py-1 rounded-full text-xs font-medium bg-white hover:bg-zinc-100 text-zinc-700 hover:text-zinc-950 border border-zinc-200 hover:border-zinc-400 transition-all shadow-2xs active:scale-95"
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
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-zinc-100 text-zinc-700 text-[11px] font-medium border border-zinc-200 shadow-xs">
          <ChevronsDown className="w-3 h-3 text-zinc-500" />
          <span>{isVi ? "Cuộn để xem" : "Scroll to see more"}</span>
        </span>
      </div>
    </div>
  );
}
