package com.jobmatch.core.util;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;

class LocaleResolverTest {

    @Test
    @DisplayName("Returns 'vi' when both param and header are null")
    void resolveLocale_bothNull_returnsVi() {
        assertThat(LocaleResolver.resolveLocale(null, null)).isEqualTo("vi");
    }

    @Test
    @DisplayName("Returns 'vi' when both param and header are empty or blank")
    void resolveLocale_bothBlank_returnsVi() {
        assertThat(LocaleResolver.resolveLocale("   ", "")).isEqualTo("vi");
    }

    @ParameterizedTest
    @ValueSource(strings = {"en", "EN", "en-US", "en_GB", " en "})
    @DisplayName("Explicit english param returns 'en' regardless of header")
    void resolveLocale_explicitEnglishParam_returnsEn(String param) {
        assertThat(LocaleResolver.resolveLocale(param, "vi-VN,vi;q=0.9")).isEqualTo("en");
    }

    @ParameterizedTest
    @ValueSource(strings = {"vi", "VI", "vi-VN", "vi_VN", " vi "})
    @DisplayName("Explicit vietnamese param returns 'vi' regardless of header")
    void resolveLocale_explicitVietnameseParam_returnsVi(String param) {
        assertThat(LocaleResolver.resolveLocale(param, "en-US,en;q=0.9")).isEqualTo("vi");
    }

    @ParameterizedTest
    @CsvSource({
            "'en-US,en;q=0.9', en",
            "'vi-VN,vi;q=0.9,en;q=0.8', vi",
            "'en-GB,en;q=0.8,vi;q=0.7', en",
            "'fr-FR,fr;q=0.9,en;q=0.8,vi;q=0.7', en",
            "'fr-FR,fr;q=0.9,vi;q=0.8,en;q=0.7', vi"
    })
    @DisplayName("Resolves based on Accept-Language priority when param is null")
    void resolveLocale_acceptLanguagePriority(String header, String expected) {
        assertThat(LocaleResolver.resolveLocale(null, header)).isEqualTo(expected);
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "'; DROP TABLE users; --",
            "../../../etc/passwd",
            "<script>alert(1)</script>",
            "unsupported-language-xyz",
            "fr-FR",
            "enterprise",
            "entry",
            "enable",
            "vintage",
            "video",
            "virus",
            "viet"
    })
    @DisplayName("Malformed, attack, non-locale words, or unsupported param falls back safely to header or default 'vi'")
    void resolveLocale_malformedOrAttack_fallsBackSafely(String attackParam) {
        // Without header -> default "vi"
        assertThat(LocaleResolver.resolveLocale(attackParam, null)).isEqualTo("vi");

        // With valid English header -> resolves to "en"
        assertThat(LocaleResolver.resolveLocale(attackParam, "en-US,en;q=0.9")).isEqualTo("en");
    }

    @ParameterizedTest
    @CsvSource({
            "'fr-FR,fr;q=0.9,enterprise;q=0.8', vi",
            "'fr-FR,fr;q=0.9,vintage;q=0.8', vi",
            "'enterprise,en;q=0.5', en",
            "'vintage,vi;q=0.5', vi"
    })
    @DisplayName("Non-locale word tokens in header do not falsely trigger locale matching")
    void resolveLocale_headerTokenBoundary_matchesCorrectly(String header, String expected) {
        assertThat(LocaleResolver.resolveLocale(null, header)).isEqualTo(expected);
    }
}
