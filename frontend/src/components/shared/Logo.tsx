"use client";

import React from "react";

interface LogoProps {
  size?: "sm" | "md" | "lg";
  className?: string;
  variant?: "emerald" | "blue";
}

export function JobMatchLogo({ size = "md", className = "", variant = "emerald" }: LogoProps) {
  const dimensions = {
    sm: { height: 30, text: "text-xl", iconW: 42, iconH: 30 },
    md: { height: 38, text: "text-2xl sm:text-3xl", iconW: 52, iconH: 36 },
    lg: { height: 48, text: "text-3xl sm:text-4xl", iconW: 64, iconH: 44 },
  }[size];

  const isEmerald = variant === "emerald";

  return (
    <div className={`flex items-center gap-3 select-none ${className}`}>
      {/* Speech Bubble with Large Prominent Necktie */}
      <svg
        width={dimensions.iconW}
        height={dimensions.iconH}
        viewBox="0 0 54 38"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 drop-shadow-xs overflow-visible"
      >
        {/* Main Speech Bubble */}
        <path
          d="M2 11C2 6.58172 5.58172 3 10 3H44C48.4183 3 52 6.58172 52 11V23C52 27.4183 48.4183 31 44 31H34L26 38L24 31H10C5.58172 31 2 27.4183 2 23V11Z"
          fill={isEmerald ? "#009951" : "#0084FF"}
        />

        {/* Large Prominent Necktie (Spans from top to bottom) */}
        {/* Knot - Left Half */}
        <path
          d="M19.5 3H26V10H21.5L19.5 3Z"
          fill={isEmerald ? "#007A40" : "#0066CC"}
        />

        {/* Knot - Right Half */}
        <path
          d="M26 3H32.5L30.5 10H26V3Z"
          fill={isEmerald ? "#34D399" : "#38BDF8"}
        />

        {/* Knot Top Collar Shadow */}
        <path
          d="M19.5 3L26 5L32.5 3L26 2L19.5 3Z"
          fill={isEmerald ? "#059669" : "#0284C7"}
          opacity="0.6"
        />

        {/* Tie Main Body - Left Half */}
        <path
          d="M26 10H21.5L16.5 29L26 38V10Z"
          fill={isEmerald ? "#008244" : "#0270D8"}
        />

        {/* Tie Main Body - Right Half */}
        <path
          d="M26 10H30.5L35.5 29L26 38V10Z"
          fill={isEmerald ? "#34D399" : "#38BDF8"}
        />

        {/* Center Crease Highlight */}
        <path
          d="M26 10V38"
          stroke={isEmerald ? "#A7F3D0" : "#BAE6FD"}
          strokeWidth="0.8"
          opacity="0.8"
        />
      </svg>

      {/* Wordmark: "JobMatch" (No AI badge) */}
      <div className="flex items-center tracking-tight">
        <span
          className={`font-black ${dimensions.text} ${isEmerald ? "text-[#009951]" : "text-[#0084FF]"} leading-none tracking-tight`}
          style={{ fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" }}
        >
          JobMatch
        </span>
      </div>
    </div>
  );
}
