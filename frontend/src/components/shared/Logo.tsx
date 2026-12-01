"use client";

import React from "react";
import { useAppStore } from "@/store/useAppStore";

interface LogoProps {
  size?: "sm" | "md" | "lg";
  className?: string;
  variant?: "emerald" | "blue" | "monochrome";
  showTagline?: boolean;
}

export function JobMatchLogo({
  size = "md",
  className = "",
  variant = "monochrome",
  showTagline = true,
}: LogoProps) {
  const language = useAppStore((s) => s.language);
  const isVi = language === "vi";
  const isEmerald = variant === "emerald";
  const brandColor = variant === "monochrome" ? "#09090b" : isEmerald ? "#00b14f" : "#0084ff";

  const dimensions = {
    sm: {
      text: "text-2xl",
      tieW: 13,
      tieH: 30,
      dotR: 2.8,
      dotY: 4,
      tagline: "text-[9.5px]",
      regTop: "-top-1",
    },
    md: {
      text: "text-[28px]",
      tieW: 15,
      tieH: 36,
      dotR: 3.2,
      dotY: 4.5,
      tagline: "text-[11px]",
      regTop: "-top-1.5",
    },
    lg: {
      text: "text-4xl",
      tieW: 19,
      tieH: 46,
      dotR: 4,
      dotY: 6,
      tagline: "text-xs",
      regTop: "-top-2",
    },
  }[size];

  return (
    <div
      className={`flex flex-col select-none group cursor-pointer ${className}`}
      aria-label="JobMatch AI"
    >
      <span className="sr-only">JobMatch AI</span>

      {/* Brand Name with Tie integrated into 'j' */}
      <div className="flex items-center tracking-tight leading-none" aria-hidden="true">
        <div className="relative shrink-0 flex items-center justify-center -mr-0.5">
          <svg
            width={dimensions.tieW}
            height={dimensions.tieH}
            viewBox="0 0 15 36"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="shrink-0 overflow-visible"
          >
            <circle cx="7.5" cy={dimensions.dotY} r={dimensions.dotR} fill={isEmerald ? "#00b14f" : "#1e293b"} />
            <path d="M3 11H12L10.8 15.5H4.2L3 11Z" fill={isEmerald ? "#009951" : "#1e293b"} />
            <path d="M3 11L7.5 12.2L12 11L7.5 10.2L3 11Z" fill={isEmerald ? "#059669" : "#334155"} opacity="0.85" />
            <path d="M4.2 15.5H7.5V35L2.2 28.5L4.2 15.5Z" fill="#1e293b" />
            <path d="M7.5 15.5H10.8L12.8 28.5L7.5 35V15.5Z" fill={isEmerald ? "#00b14f" : "#334155"} />
            <path d="M7.5 15.5V35" stroke={isEmerald ? "#34d399" : "#64748b"} strokeWidth="0.6" strokeOpacity="0.8" />
          </svg>
        </div>

        <span
          className={`font-black ${dimensions.text} text-[#1e293b] tracking-tight leading-none`}
          style={{ fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" }}
        >
          ob
        </span>

        <span
          className={`font-black ${dimensions.text} tracking-tight leading-none ml-0.5`}
          style={{
            color: brandColor,
            fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          }}
        >
          match
        </span>

        <span className={`relative ${dimensions.regTop} ml-0.5 text-[9px] font-bold text-slate-400 select-none`}>
          ®
        </span>
      </div>

      {showTagline && (
        <span
          className={`font-semibold text-slate-600 tracking-tight leading-none mt-1.5 whitespace-nowrap ${dimensions.tagline}`}
          style={{ fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" }}
        >
          {isVi ? "Tiếp lợi thế, nối thành công" : "Smart AI Career Matching"}
        </span>
      )}
    </div>
  );
}
