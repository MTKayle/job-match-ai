"use client";

import React from "react";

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
  const isEmerald = variant === "emerald";
  const isBlue = variant === "blue";
  const brandColor = variant === "monochrome" ? "#09090b" : isEmerald ? "#00b14f" : "#0084ff";

  const dimensions = {
    sm: {
      text: "text-2xl",
      tieW: 13,
      tieH: 30,
      dotR: 2.8,
      dotY: 4,
      knotY: 10,
      tagline: "text-[9.5px]",
      regTop: "-top-1",
    },
    md: {
      text: "text-[28px]",
      tieW: 15,
      tieH: 36,
      dotR: 3.2,
      dotY: 4.5,
      knotY: 12,
      tagline: "text-[11px]",
      regTop: "-top-1.5",
    },
    lg: {
      text: "text-4xl",
      tieW: 19,
      tieH: 46,
      dotR: 4,
      dotY: 6,
      knotY: 15,
      tagline: "text-xs",
      regTop: "-top-2",
    },
  }[size];

  return (
    <div className={`flex flex-col select-none group cursor-pointer ${className}`}>
      {/* Brand Name with Tie integrated into 'j' */}
      <div className="flex items-center tracking-tight leading-none">
        {/* Letter 'j' with Tie Body */}
        <div className="relative shrink-0 flex items-center justify-center -mr-0.5">
          <svg
            width={dimensions.tieW}
            height={dimensions.tieH}
            viewBox="0 0 15 36"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="shrink-0 overflow-visible"
          >
            {/* Dot of letter 'j' */}
            <circle cx="7.5" cy={dimensions.dotY} r={dimensions.dotR} fill="#1e293b" />

            {/* Tie Knot */}
            <path
              d="M3 11H12L10.8 15.5H4.2L3 11Z"
              fill="#1e293b"
            />
            {/* Knot Highlight */}
            <path
              d="M3 11L7.5 12.2L12 11L7.5 10.2L3 11Z"
              fill="#334155"
              opacity="0.8"
            />

            {/* Tie Body - Left Facet */}
            <path
              d="M4.2 15.5H7.5V35L2.2 28.5L4.2 15.5Z"
              fill="#1e293b"
            />

            {/* Tie Body - Right Facet (Lighter for 3D depth) */}
            <path
              d="M7.5 15.5H10.8L12.8 28.5L7.5 35V15.5Z"
              fill="#334155"
            />

            {/* Center Fold / Crease Highlight */}
            <path
              d="M7.5 15.5V35"
              stroke="#64748b"
              strokeWidth="0.6"
              strokeOpacity="0.8"
            />
          </svg>
        </div>

        {/* 'ob' in deep slate navy */}
        <span
          className={`font-black ${dimensions.text} text-[#1e293b] tracking-tight leading-none`}
          style={{ fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" }}
        >
          ob
        </span>

        {/* 'match' in monochrome brand color */}
        <span
          className={`font-black ${dimensions.text} tracking-tight leading-none ml-0.5`}
          style={{
            color: brandColor,
            fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
          }}
        >
          match
        </span>

        {/* Registered symbol ® */}
        <span
          className={`relative ${dimensions.regTop} ml-0.5 text-[9px] font-bold text-slate-400 select-none`}
        >
          ®
        </span>
      </div>

      {/* Slogan / Tagline matching TopCV style */}
      {showTagline && (
        <span
          className={`font-semibold text-slate-600 tracking-tight leading-none mt-1.5 whitespace-nowrap ${dimensions.tagline}`}
          style={{ fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" }}
        >
          Tiếp lợi thế, nối thành công
        </span>
      )}
    </div>
  );
}
