"use client";

import { useEffect, useRef } from "react";
import { LOCALE_STORAGE_KEY, useAppStore } from "@/store/useAppStore";

/**
 * Initializes authentication session and persisted UI locale on mount.
 * Locale starts deterministically at "vi" during SSR and syncs from localStorage
 * post-hydration to prevent React hydration mismatch errors.
 */
export function AuthInitializer() {
  const initAuth = useAppStore((state) => state.initAuth);
  const setLanguage = useAppStore((state) => state.setLanguage);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!initializedRef.current) {
      initializedRef.current = true;
      try {
        const storedLang = localStorage.getItem(LOCALE_STORAGE_KEY);
        if (storedLang === "en" || storedLang === "vi") {
          setLanguage(storedLang);
        }
      } catch {}
      initAuth();
    }
  }, [initAuth, setLanguage]);

  return null;
}
