"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useAppStore } from "@/store/useAppStore";
import {
  BillingPlanResponse,
  checkoutPlanApi,
  getBillingPlansApi,
} from "@/lib/api/billing";
import {
  Crown,
  Sparkles,
  X,
  ArrowRight,
  Zap,
  CheckCircle2,
  Loader2,
  ShieldCheck,
} from "lucide-react";

const FEATURE_META_VI: Record<string, { title: string; desc: string }> = {
  INTERVIEW_S2S: {
    title: "Đã hết lượt Phỏng vấn AI trong chu kỳ",
    desc: "Nâng cấp lên Pro (15 buổi/tháng) hoặc mua thêm Gói lẻ 5 buổi phỏng vấn để tiếp tục luyện tập ngay.",
  },
  DEEP_MATCH: {
    title: "Đã hết lượt Deep Match Coaching",
    desc: "Gói Miễn phí giới hạn lượt phân tích chuyên sâu mỗi ngày. Nâng cấp lên Pro để mở rộng hạn mức hàng tháng.",
  },
  ACTIVE_JOBS: {
    title: "Đã đạt giới hạn tin tuyển dụng đang hiển thị",
    desc: "Nâng cấp lên Business Pro để đăng tin tuyển dụng không giới hạn và mở khóa toàn bộ công cụ AI tuyển dụng.",
  },
  AI_RANKING: {
    title: "Tính năng AI Ranking dành cho gói Business Pro",
    desc: "Mở khóa xếp hạng ứng viên tự động theo độ phù hợp JD và CV chỉ trong vài giây.",
  },
  AI_SCREENING: {
    title: "Tính năng AI Screening dành cho gói Business Pro",
    desc: "Phân tích rủi ro hồ sơ, điểm mạnh và bộ câu hỏi phỏng vấn gợi ý dành riêng cho nhà tuyển dụng.",
  },
};

const FEATURE_META_EN: Record<string, { title: string; desc: string }> = {
  INTERVIEW_S2S: {
    title: "AI Interview quota exhausted",
    desc: "Upgrade to Pro or grab a 5-session Add-on Pack to continue practicing right away.",
  },
  DEEP_MATCH: {
    title: "Deep Match Coaching limit reached",
    desc: "Upgrade to Pro for higher monthly Deep Match & career coaching capacity.",
  },
  ACTIVE_JOBS: {
    title: "Active job posting limit reached",
    desc: "Upgrade to Business Pro for unlimited active job postings and AI recruitment tools.",
  },
  AI_RANKING: {
    title: "AI Candidate Ranking requires Business Pro",
    desc: "Unlock automated candidate ranking across all applicants with Business Pro.",
  },
  AI_SCREENING: {
    title: "AI Candidate Screening requires Business Pro",
    desc: "Unlock deep risk analysis and tailored interview questions with Business Pro.",
  },
};

function formatVnd(amount: number): string {
  return new Intl.NumberFormat("vi-VN").format(amount) + "đ";
}

export function UpgradeModal() {
  const {
    language,
    currentRole,
    isAuthenticated,
    candidate,
    recruiter,
    upgradeModal,
    openUpgradeModal,
    closeUpgradeModal,
    openAuthModal,
  } = useAppStore();

  const isVi = language === "vi";
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const headingId = useId();
  const [plans, setPlans] = useState<BillingPlanResponse[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(false);
  const [checkingOutPlanId, setCheckingOutPlanId] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Listen to global HTTP 402 events dispatched by apiClient
  useEffect(() => {
    const handler = (e: Event) => {
      const custom = e as CustomEvent<{ featureKey?: string | null; message?: string | null }>;
      openUpgradeModal(custom.detail?.featureKey ?? null, custom.detail?.message ?? null);
    };
    window.addEventListener("jobmatch:quota-exceeded", handler);
    return () => window.removeEventListener("jobmatch:quota-exceeded", handler);
  }, [openUpgradeModal]);

  // Open/close native <dialog> via showModal() / close()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (upgradeModal.isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
      setCheckoutError(null);
      const roleParam = currentRole === "recruiter" ? "RECRUITER" : "CANDIDATE";
      setLoadingPlans(true);
      getBillingPlansApi(roleParam)
        .then((res) => setPlans(res.filter((p) => p.priceVnd > 0)))
        .catch(() => setPlans([]))
        .finally(() => setLoadingPlans(false));
    } else if (dialog.open) {
      dialog.close();
    }
  }, [upgradeModal.isOpen, currentRole]);

  // Progressive enhancement fallback for browsers without <dialog closedby="any"> (e.g. Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
    };

    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  const handleQuickCheckout = async (planId: string) => {
    if (!isAuthenticated) {
      closeUpgradeModal();
      openAuthModal("login");
      return;
    }

    setCheckingOutPlanId(planId);
    setCheckoutError(null);
    try {
      const buyerName = currentRole === "recruiter" ? recruiter.name : candidate.name;
      const buyerEmail = currentRole === "recruiter" ? recruiter.email : candidate.email;
      const res = await checkoutPlanApi({
        planId,
        idempotencyKey: crypto.randomUUID(),
        buyerName: buyerName || undefined,
        buyerEmail: buyerEmail || undefined,
      });
      if (res.checkoutUrl) {
        window.location.href = res.checkoutUrl;
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Không thể tạo link thanh toán PayOS.";
      setCheckoutError(msg);
      setCheckingOutPlanId(null);
    }
  };

  const featureKey = upgradeModal.featureKey || "";
  const dict = isVi ? FEATURE_META_VI : FEATURE_META_EN;
  const copy = dict[featureKey] || {
    title: isVi ? "Nâng cấp gói để tiếp tục sử dụng" : "Upgrade your plan to continue",
    desc:
      upgradeModal.message ||
      (isVi
        ? "Bạn đã sử dụng hết hạn mức hiện tại. Hãy nâng cấp gói hoặc mua thêm lượt để tiếp tục trải nghiệm không giới hạn."
        : "You have reached your current plan quota. Upgrade or add more credits to continue."),
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={headingId}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = "";
        if (upgradeModal.isOpen) closeUpgradeModal();
      }}
      className="m-auto w-[min(94vw,640px)] rounded-3xl border border-zinc-200 bg-white p-0 text-slate-900 shadow-2xl"
    >
      {upgradeModal.isOpen && (
      <div className="relative overflow-hidden">
        {/* Top Accent Banner */}
        <div className="bg-gradient-to-r from-zinc-950 via-emerald-950 to-zinc-900 px-6 py-5 text-white">
          <button
            type="button"
            onClick={closeUpgradeModal}
            aria-label={isVi ? "Đóng cửa sổ nâng cấp" : "Close upgrade dialog"}
            className="absolute top-4 right-4 rounded-xl p-2 text-zinc-400 transition hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/15 px-3 py-1 text-[11px] font-bold text-amber-300 mb-3">
            <Crown className="h-3.5 w-3.5" />
            <span>{isVi ? "Hạn mức gói dịch vụ" : "Plan Quota"}</span>
          </div>

          <h2 id={headingId} className="text-lg sm:text-xl font-extrabold tracking-tight pr-8">
            {copy.title}
          </h2>
          <p className="mt-1.5 text-xs sm:text-sm text-zinc-300 leading-relaxed">{copy.desc}</p>
        </div>

        {/* Plans List */}
        <div className="p-6 space-y-4">
          {checkoutError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {checkoutError}
            </div>
          )}

          {loadingPlans ? (
            <div className="flex items-center justify-center py-8 text-xs text-zinc-500 gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
              <span>{isVi ? "Đang tải gói nâng cấp..." : "Loading upgrade plans..."}</span>
            </div>
          ) : plans.length === 0 ? (
            <p className="text-center text-xs text-zinc-500 py-4">
              {isVi ? "Không tìm thấy gói khả dụng." : "No upgrade plans available."}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {plans.map((plan) => {
                const isPro = plan.planTier === "PRO";
                const isLoading = checkingOutPlanId === plan.id;
                return (
                  <div
                    key={plan.id}
                    className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                      isPro
                        ? "border-emerald-500 bg-emerald-50/40 ring-1 ring-emerald-500/20"
                        : "border-zinc-200 bg-zinc-50/50"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-zinc-950">{plan.name}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            isPro
                              ? "bg-emerald-600 text-white"
                              : "bg-zinc-200 text-zinc-800"
                          }`}
                        >
                          {plan.planTier}
                        </span>
                      </div>
                      <div className="mt-2 flex items-baseline gap-1">
                        <span className="text-xl font-extrabold text-zinc-950">
                          {formatVnd(plan.priceVnd)}
                        </span>
                        <span className="text-[11px] text-zinc-500">
                          /{plan.billingCycle === "MONTHLY" ? (isVi ? "tháng" : "month") : (isVi ? "lần" : "one-time")}
                        </span>
                      </div>
                      {plan.description && (
                        <p className="mt-1.5 text-[11px] text-zinc-600 leading-relaxed">
                          {plan.description}
                        </p>
                      )}
                      <ul className="mt-3 space-y-1 text-[11px] text-zinc-700">
                        {Object.entries(plan.quotas || {})
                          .filter(([, v]) => v !== 0)
                          .map(([key, limit]) => (
                            <li key={key} className="flex items-center gap-1.5">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                              <span>
                                {key === "INTERVIEW_S2S"
                                  ? isVi
                                    ? `${limit === -1 ? "Không giới hạn" : limit} buổi phỏng vấn AI`
                                    : `${limit === -1 ? "Unlimited" : limit} AI interviews`
                                  : key === "DEEP_MATCH"
                                  ? isVi
                                    ? `${limit === -1 ? "Không giới hạn" : limit} lượt Deep Match`
                                    : `${limit === -1 ? "Unlimited" : limit} Deep Matches`
                                  : key === "ACTIVE_JOBS"
                                  ? isVi
                                    ? `${limit === -1 ? "Không giới hạn" : limit} tin tuyển dụng`
                                    : `${limit === -1 ? "Unlimited" : limit} active jobs`
                                  : `${key}: ${limit === -1 ? "Unlimited" : limit}`}
                              </span>
                            </li>
                          ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      disabled={checkingOutPlanId !== null}
                      onClick={() => handleQuickCheckout(plan.id)}
                      className={`mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-bold transition cursor-pointer disabled:opacity-60 ${
                        isPro
                          ? "bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm"
                          : "bg-zinc-950 text-white hover:bg-zinc-800"
                      }`}
                    >
                      {isLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Zap className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isLoading
                          ? isVi
                            ? "Đang chuyển PayOS..."
                            : "Redirecting..."
                          : isVi
                          ? "Thanh toán qua PayOS"
                          : "Pay with PayOS"}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-3 text-xs">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>
                {isVi
                  ? "Thanh toán VietQR an toàn qua cổng PayOS"
                  : "Secure VietQR payment powered by PayOS"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={closeUpgradeModal}
                className="rounded-xl px-3.5 py-2 font-semibold text-zinc-600 hover:bg-zinc-100 transition cursor-pointer"
              >
                {isVi ? "Để sau" : "Later"}
              </button>
              <Link
                href="/pricing"
                onClick={closeUpgradeModal}
                className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 px-3.5 py-2 font-semibold text-zinc-900 hover:bg-zinc-50 transition"
              >
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                <span>{isVi ? "Xem tất cả gói" : "View all plans"}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>
      )}
    </dialog>
  );
}
