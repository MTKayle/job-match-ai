import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatSalary(min?: number, max?: number, currency = "VND") {
  if (!min && !max) return "Thoả thuận";
  if (min && !max) return `Từ ${(min / 1000000).toFixed(0)} triệu ${currency}`;
  if (!min && max) return `Đến ${(max / 1000000).toFixed(0)} triệu ${currency}`;
  return `${(min! / 1000000).toFixed(0)} - ${(max! / 1000000).toFixed(0)} triệu ${currency}`;
}

export function formatDate(dateString: string) {
  const date = new Date(dateString);
  return date.toLocaleDateString("vi-VN", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function isUuid(id?: string | null): boolean {
  if (!id) return false;
  return /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(id);
}
