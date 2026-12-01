import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatSalary(min?: number, max?: number, currency = "VND", locale: "vi" | "en" = "vi") {
  const isEn = locale === "en";
  if (!min && !max) return isEn ? "Negotiable" : "Thoả thuận";
  if (min && !max) return isEn ? `From ${(min / 1000000).toFixed(0)}M ${currency}` : `Từ ${(min / 1000000).toFixed(0)} triệu ${currency}`;
  if (!min && max) return isEn ? `Up to ${(max / 1000000).toFixed(0)}M ${currency}` : `Đến ${(max / 1000000).toFixed(0)} triệu ${currency}`;
  return isEn
    ? `${(min! / 1000000).toFixed(0)} - ${(max! / 1000000).toFixed(0)}M ${currency}`
    : `${(min! / 1000000).toFixed(0)} - ${(max! / 1000000).toFixed(0)} triệu ${currency}`;
}

export function formatDate(
  dateString?: string | null,
  locale: string = "vi-VN",
  fallback: string = "Đang mở tuyển"
) {
  if (!dateString || !dateString.trim()) return fallback;
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleDateString(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function isUuid(id?: string | null): boolean {
  if (!id) return false;
  return /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(id);
}
