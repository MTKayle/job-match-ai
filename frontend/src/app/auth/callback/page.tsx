"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, Loader2 } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { JobMatchLogo } from "@/components/shared/Logo";

type OAuthCompletionResult = {
  success: boolean;
  role?: "candidate" | "recruiter" | "admin";
  isNewUser?: boolean;
  error?: string;
};

const inflightExchanges = new Map<string, Promise<OAuthCompletionResult>>();

function formatOAuthError(errorCode: string, isVi: boolean): string {
  switch (errorCode) {
    case "access_denied":
      return isVi
        ? "Bạn đã hủy quá trình cấp quyền đăng nhập."
        : "You cancelled the authorization request.";
    case "oauth_not_configured":
      return isVi
        ? "Nhà cung cấp OAuth chưa được cấu hình Client ID / Secret trên máy chủ."
        : "OAuth provider credentials are not configured on the server.";
    case "invalid_state":
      return isVi
        ? "Phiên xác thực OAuth đã hết hạn hoặc không hợp lệ. Vui lòng thử lại."
        : "Your OAuth session expired or had an invalid signature. Please try again.";
    case "missing_email":
      return isVi
        ? "Tài khoản mạng xã hội không chia sẻ địa chỉ email công khai hoặc đã xác minh."
        : "Your social account did not provide a verified email address.";
    case "account_disabled":
      return isVi
        ? "Tài khoản này đang bị vô hiệu hóa."
        : "This account has been disabled.";
    default:
      return isVi
        ? `Đăng nhập thất bại (${errorCode}). Vui lòng thử lại.`
        : `Sign-in failed (${errorCode}). Please try again.`;
  }
}

function OAuthCallbackContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const completeOAuthLogin = useAppStore((s) => s.completeOAuthLogin);
  const openAuthModal = useAppStore((s) => s.openAuthModal);
  const language = useAppStore((s) => s.language);
  const isVi = language === "vi";

  const code = searchParams.get("code");
  const errorParam = searchParams.get("error");
  const provider = searchParams.get("provider");

  const [exchangeError, setExchangeError] = useState<string | null>(null);

  const paramError = errorParam
    ? formatOAuthError(errorParam, isVi)
    : !code
    ? isVi
      ? "Thiếu mã xác thực từ máy chủ OAuth."
      : "Missing OAuth authorization code."
    : null;

  const displayError = exchangeError || paramError;

  useEffect(() => {
    if (errorParam || !code) return;

    let active = true;
    let promise = inflightExchanges.get(code);
    if (!promise) {
      promise = completeOAuthLogin(code);
      inflightExchanges.set(code, promise);
    }

    promise
      .then((res) => {
        if (!active) return;
        if (res.success && res.role) {
          if (res.role === "admin") {
            router.replace("/admin");
          } else if (res.role === "recruiter") {
            router.replace("/recruiter/dashboard");
          } else if (res.isNewUser) {
            router.replace("/profile?onboarding=true");
          } else {
            router.replace("/jobs");
          }
        } else {
          setExchangeError(
            res.error ||
              (isVi ? "Không thể hoàn tất đăng nhập OAuth." : "Failed to complete OAuth sign-in.")
          );
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setExchangeError(
          err instanceof Error
            ? err.message
            : isVi
            ? "Không thể hoàn tất đăng nhập OAuth."
            : "Failed to complete OAuth sign-in."
        );
      });

    return () => {
      active = false;
    };
  }, [code, errorParam, completeOAuthLogin, router, isVi]);

  const providerLabel =
    provider === "google" ? "Google" : provider === "github" ? "GitHub" : "OAuth";

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-lg p-7 text-center">
        <div className="flex justify-center mb-5">
          <JobMatchLogo size="md" showTagline={false} />
        </div>

        {displayError ? (
          <div className="space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-bold text-slate-900">
              {isVi ? `Đăng nhập ${providerLabel} chưa thành công` : `${providerLabel} Sign-In Failed`}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">{displayError}</p>
            <div className="pt-2 flex flex-col sm:flex-row gap-2.5 justify-center">
              <Link
                href="/jobs"
                onClick={() => openAuthModal("login")}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#009951] hover:bg-[#008043] text-white text-xs font-semibold transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{isVi ? "Quay lại đăng nhập" : "Back to Sign In"}</span>
              </Link>
              <Link
                href="/"
                className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
              >
                {isVi ? "Về trang chủ" : "Go Home"}
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-3 py-4">
            <Loader2 className="w-9 h-9 text-[#009951] animate-spin mx-auto" />
            <h1 className="text-base font-bold text-slate-900">
              {isVi ? `Đang hoàn tất đăng nhập ${providerLabel}...` : `Completing ${providerLabel} sign-in...`}
            </h1>
            <p className="text-xs text-slate-500">
              {isVi
                ? "Đang đồng bộ hồ sơ và phiên làm việc của bạn. Vui lòng chờ trong giây lát."
                : "Syncing your account and workspace session. Please wait a moment."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function OAuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center">
          <Loader2 className="w-8 h-8 text-[#009951] animate-spin" />
        </div>
      }
    >
      <OAuthCallbackContent />
    </Suspense>
  );
}
