"use client";

import React, { useState } from "react";
import { BRAND_LOGOS } from "@/components/shared/RealtimeSearch";
import { UserRole } from "@/types";

interface AdminUserAvatarProps {
  src?: string | null;
  name?: string | null;
  role?: UserRole | string;
  isActive?: boolean;
  showStatusDot?: boolean;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}

const USER_SIZE_CLASSES: Record<NonNullable<AdminUserAvatarProps["size"]>, string> = {
  xs: "w-7 h-7 text-[10px] rounded-lg",
  sm: "w-8 h-8 text-xs rounded-xl",
  md: "w-9 h-9 text-xs rounded-xl",
  lg: "w-11 h-11 text-sm rounded-2xl",
};

const ROLE_GRADIENTS: Record<string, string> = {
  admin: "from-emerald-600 to-teal-700 text-white",
  recruiter: "from-sky-600 to-indigo-700 text-white",
  candidate: "from-emerald-500 to-emerald-700 text-white",
};

function getInitials(name?: string | null): string {
  const cleaned = (name || "").trim();
  if (!cleaned) return "U";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

export function AdminUserAvatar({
  src,
  name,
  role = "candidate",
  isActive,
  showStatusDot = false,
  size = "md",
  className = "",
}: AdminUserAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const normalizedSrc = src?.trim() || "";
  const canShowImage = Boolean(normalizedSrc && normalizedSrc !== failedSrc);
  const roleKey = String(role || "candidate").toLowerCase();
  const gradient = ROLE_GRADIENTS[roleKey] || ROLE_GRADIENTS.candidate;
  const sizeClass = USER_SIZE_CLASSES[size];

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {canShowImage ? (
        <img
          src={normalizedSrc}
          alt={name || "User avatar"}
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(normalizedSrc)}
          className={`${sizeClass} object-cover ring-1 ring-slate-200/90 bg-slate-100`}
        />
      ) : (
        <div
          className={`${sizeClass} bg-gradient-to-br ${gradient} font-bold flex items-center justify-center shadow-2xs ring-1 ring-black/5 select-none`}
          aria-hidden="true"
        >
          {getInitials(name)}
        </div>
      )}

      {showStatusDot && isActive !== undefined && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${
            isActive ? "bg-emerald-500" : "bg-rose-500"
          }`}
        />
      )}
    </div>
  );
}

interface AdminCompanyLogoProps {
  name?: string | null;
  logoUrl?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const COMPANY_SIZE_CLASSES: Record<NonNullable<AdminCompanyLogoProps["size"]>, string> = {
  sm: "w-8 h-8 rounded-lg p-1 text-[10px]",
  md: "w-10 h-10 rounded-xl p-1.5 text-xs",
  lg: "w-12 h-12 rounded-2xl p-2 text-sm",
};

const COMPANY_PALETTES = [
  "from-emerald-600 to-teal-700",
  "from-slate-700 to-slate-900",
  "from-sky-600 to-blue-700",
  "from-indigo-600 to-violet-700",
  "from-teal-600 to-cyan-700",
];

function matchBrandLogo(companyName: string, customLogo?: string | null): string | null {
  if (customLogo && (customLogo.startsWith("data:image") || customLogo.startsWith("http") || customLogo.startsWith("/"))) {
    return customLogo;
  }
  const lower = companyName.toLowerCase();
  for (const [key, logoPath] of Object.entries(BRAND_LOGOS)) {
    if (lower.includes(key)) {
      return logoPath;
    }
  }
  return null;
}

function getCompanyPalette(companyName: string): string {
  let hash = 0;
  for (let i = 0; i < companyName.length; i++) {
    hash = (hash * 31 + companyName.charCodeAt(i)) >>> 0;
  }
  return COMPANY_PALETTES[hash % COMPANY_PALETTES.length];
}

export function AdminCompanyLogo({
  name,
  logoUrl,
  size = "md",
  className = "",
}: AdminCompanyLogoProps) {
  const companyName = (name || "Company").trim();
  const matchedSrc = matchBrandLogo(companyName, logoUrl);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const canShowImage = Boolean(matchedSrc && matchedSrc !== failedSrc);
  const sizeClass = COMPANY_SIZE_CLASSES[size];

  if (canShowImage && matchedSrc) {
    return (
      <div
        className={`${sizeClass} shrink-0 bg-white border border-slate-200/90 shadow-2xs flex items-center justify-center overflow-hidden ${className}`}
      >
        <img
          src={matchedSrc}
          alt={companyName}
          onError={() => setFailedSrc(matchedSrc)}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} shrink-0 bg-gradient-to-br ${getCompanyPalette(companyName)} text-white font-black flex items-center justify-center shadow-2xs ring-1 ring-black/5 select-none ${className}`}
      aria-hidden="true"
    >
      {getInitials(companyName)}
    </div>
  );
}
