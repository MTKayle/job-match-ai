"use client";

import { useEffect, useRef } from "react";
import { useAppStore } from "@/store/useAppStore";

/**
 * Initializes authentication session on mount using the authoritative /api/v1/auth/me endpoint.
 * Role is strictly derived from the authenticated backend user (never spoofed by URL path).
 */
export function AuthInitializer() {
  const initAuth = useAppStore((state) => state.initAuth);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!initializedRef.current) {
      initializedRef.current = true;
      initAuth();
    }
  }, [initAuth]);

  return null;
}
