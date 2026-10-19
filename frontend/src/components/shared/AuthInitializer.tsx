"use client";

import { useEffect } from "react";
import { useAppStore } from "@/store/useAppStore";

/**
 * Initializes authentication session on application load.
 * Restores JWT tokens and syncs candidate/recruiter profile with Spring Boot backend.
 */
export function AuthInitializer() {
  const initAuth = useAppStore((state) => state.initAuth);

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  return null;
}
