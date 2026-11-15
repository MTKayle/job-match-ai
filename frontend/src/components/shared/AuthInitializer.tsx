"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { getStoredAccessToken } from "@/lib/api-client";
import { UserRole } from "@/types";

/**
 * Initializes authentication session and synchronizes active role with URL route & localStorage.
 * Ensures that upon page reload (F5), the active user role and current page are 100% preserved.
 */
export function AuthInitializer() {
  const pathname = usePathname();
  const initAuth = useAppStore((state) => state.initAuth);
  const currentRole = useAppStore((state) => state.currentRole);
  const setRole = useAppStore((state) => state.setRole);
  const initializedRef = useRef(false);

  // 1. Initial auth check
  useEffect(() => {
    if (!initializedRef.current) {
      initializedRef.current = true;
      initAuth();
    }
  }, [initAuth]);

  // 2. Synchronize Role based on current URL and localStorage on mount and route changes
  useEffect(() => {
    if (typeof window === "undefined") return;

    try {
      const token = getStoredAccessToken();
      if (!token) return;

      const savedRole = localStorage.getItem("jobmatch_user_role") as UserRole | null;

      // Priority 0: If current page is admin route
      if (pathname.startsWith("/admin")) {
        if (currentRole !== "admin") {
          setRole("admin");
        }
        localStorage.setItem("jobmatch_user_role", "admin");
        return;
      }

      // Priority 1: If current page is strictly a recruiter route
      if (pathname.startsWith("/recruiter")) {
        if (currentRole !== "recruiter") {
          setRole("recruiter");
        }
        localStorage.setItem("jobmatch_user_role", "recruiter");
        return;
      }

      // Priority 2: If user is saved/authenticated as recruiter, preserve recruiter role
      if (savedRole === "recruiter") {
        if (currentRole !== "recruiter") {
          setRole("recruiter");
        }
        return;
      }

      // Priority 3: If current page is candidate route (jobs, CV, interview, applications)
      if (
        pathname.startsWith("/jobs") ||
        pathname.startsWith("/cv") ||
        pathname.startsWith("/interview") ||
        pathname.startsWith("/applications")
      ) {
        if (currentRole !== "candidate") {
          setRole("candidate");
        }
        localStorage.setItem("jobmatch_user_role", "candidate");
        return;
      }

      // Priority 3: Shared routes (e.g., '/', '/profile') -> Restore saved role from localStorage
      if (savedRole === "candidate") {
        if (currentRole !== savedRole) {
          setRole(savedRole);
        }
      }
    } catch (e) {
      // Ignore localStorage errors
    }
  }, [pathname, currentRole, setRole]);

  return null;
}
