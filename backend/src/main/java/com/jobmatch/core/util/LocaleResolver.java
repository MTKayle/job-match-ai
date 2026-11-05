package com.jobmatch.core.util;

import java.util.List;
import java.util.Locale;

/**
 * Utility for resolving and normalizing user locale preference.
 * Prioritizes explicit query parameter, then Accept-Language header,
 * with safe fallback to "vi".
 */
public final class LocaleResolver {

    public static final String DEFAULT_LOCALE = "vi";
    public static final String LOCALE_VI = "vi";
    public static final String LOCALE_EN = "en";

    private LocaleResolver() {}

    /**
     * Resolves effective locale prioritizing explicit query param, then Accept-Language header,
     * defaulting safely to "vi".
     *
     * @param localeParam         Explicit locale parameter (e.g. "en", "vi", "en-US")
     * @param acceptLanguageHeader Standard HTTP Accept-Language header
     * @return Normalized locale string: "vi" or "en"
     */
    public static String resolveLocale(String localeParam, String acceptLanguageHeader) {
        if (localeParam != null && !localeParam.isBlank()) {
            String norm = localeParam.trim().toLowerCase(Locale.ROOT);
            if (isEnglish(norm)) {
                return LOCALE_EN;
            }
            if (isVietnamese(norm)) {
                return LOCALE_VI;
            }
            // If unknown or unsupported locale param is given (e.g. "fr", "ja", malformed),
            // do not fail; check accept-language next or fall back.
        }

        if (acceptLanguageHeader != null && !acceptLanguageHeader.isBlank()) {
            try {
                List<Locale.LanguageRange> ranges = Locale.LanguageRange.parse(acceptLanguageHeader);
                for (Locale.LanguageRange range : ranges) {
                    String r = range.getRange().toLowerCase(Locale.ROOT);
                    if (isEnglish(r)) {
                        return LOCALE_EN;
                    }
                    if (isVietnamese(r)) {
                        return LOCALE_VI;
                    }
                }
            } catch (IllegalArgumentException ignored) {
                // Fallback basic parse if header format is slightly non-standard
                String lower = acceptLanguageHeader.toLowerCase(Locale.ROOT);
                String[] tokens = lower.split("[,;\\s]+");
                for (String token : tokens) {
                    if (isEnglish(token)) {
                        return LOCALE_EN;
                    }
                    if (isVietnamese(token)) {
                        return LOCALE_VI;
                    }
                }
            }
        }

        return DEFAULT_LOCALE;
    }

    private static boolean isEnglish(String val) {
        return val != null && (val.equals(LOCALE_EN) || val.startsWith("en-") || val.startsWith("en_"));
    }

    private static boolean isVietnamese(String val) {
        return val != null && (val.equals(LOCALE_VI) || val.startsWith("vi-") || val.startsWith("vi_"));
    }
}
