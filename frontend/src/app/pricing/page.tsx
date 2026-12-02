"use client";

import React, { useEffect, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import {
  BillingPlanResponse,
  checkoutPlanApi,
  getBillingPlansApi,
} from "@/lib/api/billing";
import {
  CheckCircle2,
  Crown,
  Loader2,
  ShieldCheck,
  Sparkles,
  Zap,
  Briefcase,
  UserCheck,
  Clock,
  Layers,
} from "lucide-react";

function formatVnd(amount: number): string {
  if (amount <= 0) return "0đ";
  return new Intl.NumberFormat("vi-VN").format(amount) + "đ";
}

function getQuotaLabel(key: string, val: number, period: string | undefined, isVi: boolean): string {
  const periodLabel =
    period === "DAILY" ? (isVi ? "/ngày" : "/day") : isVi ? "/tháng" : "/month";

  if (key === "INTERVIEW_S2S") {
    if (val === -1) return isVi ? "Phỏng vấn AI Gemini Live không giới hạn" : "Unlimited AI Live Interviews";
    return isVi
      ? `${val} buổi phỏng vấn AI Gemini Live${period ? ` (${periodLabel.replace("/", "mỗi ")})` : ""}`
      : `${val} AI Gemini Live interviews`;
  }
  if (key === "DEEP_MATCH") {
    if (val === -1) return isVi ? "Deep Match Coaching không giới hạn" : "Unlimited Deep Match Coaching";
    return isVi
      ? `${val} lượt AI Deep Match & Coaching ${periodLabel}`
      : `${val} AI Deep Match & Coaching ${periodLabel}`;
  }
  if (key === "ACTIVE_JOBS") {
    if (val === -1) return isVi ? "Không giới hạn tin tuyển dụng đang hiển thị" : "Unlimited active job postings";
    return isVi ? `Đăng tối đa ${val} tin tuyển dụng active` : `Up to ${val} active job postings`;
  }
  if (key === "AI_RANKING") {
    return val === 0
      ? isVi ? "Chưa bật AI Ranking ứng viên" : "AI Ranking disabled"
      : isVi ? "AI Ranking hàng loạt ứng viên (không giới hạn)" : "Unlimited AI Candidate Ranking";
  }
  if (key === "AI_SCREENING") {
    return val === 0
      ? isVi ? "Chưa bật AI Screening chuyên sâu" : "AI Screening disabled"
      : isVi ? "AI Screening & phân tích rủi ro hồ sơ (không giới hạn)" : "Unlimited AI Screening & Risk Analysis";
  }
  return `${key}: ${val === -1 ? "Unlimited" : val}`;
}

export default function PricingPage() {
  const {
    language,
    currentRole,
    isAuthenticated,
    candidate,
    recruiter,
    subscription,
    syncSubscription,
    openAuthModal,
  } = useAppStore();

  const isVi = language === "vi";
  const isRoleLocked =
    isAuthenticated && (currentRole === "candidate" || currentRole === "recruiter");
  const [selectedRole, setSelectedRole] = useState<"CANDIDATE" | "RECRUITER">(
    currentRole === "recruiter" ? "RECRUITER" : "CANDIDATE"
  );
  const effectiveRole: "CANDIDATE" | "RECRUITER" =
    currentRole === "recruiter"
      ? "RECRUITER"
      : currentRole === "candidate"
      ? "CANDIDATE"
      : selectedRole;

  const [plans, setPlans] = useState<BillingPlanResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [buyingPlanId, setBuyingPlanId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (currentRole === "recruiter") setSelectedRole("RECRUITER");
    else if (currentRole === "candidate") setSelectedRole("CANDIDATE");
  }, [currentRole]);

  useEffect(() => {
    setLoading(true);
    setErrorMsg(null);
    getBillingPlansApi(isRoleLocked ? effectiveRole : undefined)
      .then((res) => setPlans(res))
      .catch((err) => {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : isVi
            ? "Không thể tải danh sách gói dịch vụ."
            : "Failed to load billing plans."
        );
      })
      .finally(() => setLoading(false));
  }, [isVi, isRoleLocked, effectiveRole]);

  useEffect(() => {
    if (isAuthenticated) {
      syncSubscription();
    }
  }, [isAuthenticated, syncSubscription]);

  const filteredPlans = plans.filter((p) => p.targetRole === effectiveRole);

  const handleBuyPlan = async (plan: BillingPlanResponse) => {
    if (!isAuthenticated) {
      openAuthModal("login");
      return;
    }

    if (
      (effectiveRole === "CANDIDATE" && currentRole === "recruiter") ||
      (effectiveRole === "RECRUITER" && currentRole === "candidate")
    ) {
      setErrorMsg(
        isVi
          ? `Bạn đang đăng nhập với vai trò ${currentRole === "recruiter" ? "Nhà tuyển dụng" : "Ứng viên"}. Vui lòng chọn đúng nhóm gói của tài khoản hiện tại.`
          : "Selected plan does not match your current account role."
      );
      return;
    }

    setBuyingPlanId(plan.id);
    setErrorMsg(null);
    try {
      const buyerName = currentRole === "recruiter" ? recruiter.name : candidate.name;
      const buyerEmail = currentRole === "recruiter" ? recruiter.email : candidate.email;
      const res = await checkoutPlanApi({
        planId: plan.id,
        idempotencyKey: crypto.randomUUID(),
        buyerName: buyerName || undefined,
        buyerEmail: buyerEmail || undefined,
      });

      if (res.checkoutUrl) {
        window.location.href = res.checkoutUrl;
      } else {
        throw new Error(isVi ? "PayOS không trả về đường dẫn thanh toán." : "Missing PayOS checkout URL.");
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isVi
          ? "Lỗi khởi tạo thanh toán PayOS."
          : "Failed to initiate PayOS checkout."
      );
      setBuyingPlanId(null);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-gradient-to-b from-slate-50 via-white to-emerald-50/30 py-10 sm:py-14">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1 text-xs font-bold text-emerald-700">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{isVi ? "Bảng giá thử nghiệm Dev Sandbox (PayOS)" : "Dev Sandbox Pricing (PayOS)"}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-zinc-950">
            {effectiveRole === "RECRUITER"
              ? isVi
                ? "Giải pháp tuyển dụng & sàng lọc AI thông minh"
                : "Smart AI Hiring & Screening Plans"
              : isVi
              ? "Đầu tư cho sự nghiệp & phỏng vấn AI thông minh"
              : "Smart Career & AI Interview Plans"}
          </h1>
          <p className="text-sm sm:text-base text-zinc-600 leading-relaxed">
            {effectiveRole === "RECRUITER"
              ? isVi
                ? "Đăng tin tuyển dụng thông minh, mở khóa Sàng lọc AI Bar-Raiser 5 trục, Xếp hạng ứng viên và Trợ lý Tuyển dụng AI qua PayOS."
                : "Post smart jobs and unlock 5-axis Bar-Raiser AI Screening, Candidate Ranking, and AI Recruiting Assistant via PayOS."
              : isVi
              ? "Bắt đầu miễn phí với 5 buổi phỏng vấn AI/tháng và xem đầy đủ báo cáo đánh giá. Nâng cấp linh hoạt qua VietQR PayOS bất cứ lúc nào."
              : "Start free with 5 AI interviews/month and full interview reports. Upgrade flexibly via PayOS VietQR anytime."}
          </p>

          {/* Role Toggle (only for Guest and Admin; Candidate & Recruiter see only their own plans) */}
          {!isRoleLocked && (
            <div className="pt-3 inline-flex rounded-2xl border border-zinc-200 bg-zinc-100/80 p-1">
              <button
                type="button"
                onClick={() => setSelectedRole("CANDIDATE")}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
                  effectiveRole === "CANDIDATE"
                    ? "bg-white text-zinc-950 shadow-xs"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                <UserCheck className="h-4 w-4 text-emerald-600" />
                <span>{isVi ? "Ứng viên (B2C)" : "Candidates (B2C)"}</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedRole("RECRUITER")}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
                  effectiveRole === "RECRUITER"
                    ? "bg-white text-zinc-950 shadow-xs"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                <Briefcase className="h-4 w-4 text-blue-600" />
                <span>{isVi ? "Nhà tuyển dụng (B2B)" : "Recruiters (B2B)"}</span>
              </button>
            </div>
          )}
        </div>

        {/* Active Subscription & Quota Banner */}
        {isAuthenticated && subscription && (
          <div className="rounded-3xl border border-emerald-200 bg-white p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  {isVi ? "Gói hiện tại của bạn" : "Your Current Plan"}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    subscription.planTier === "PRO"
                      ? "bg-amber-100 text-amber-800 border border-amber-200"
                      : "bg-emerald-100 text-emerald-800 border border-emerald-200"
                  }`}
                >
                  {subscription.planName} ({subscription.planTier})
                </span>
              </div>
              {subscription.expiresAt && (
                <p className="text-xs text-zinc-500 flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  <span>
                    {isVi ? "Hết hạn:" : "Expires:"}{" "}
                    {new Date(subscription.expiresAt).toLocaleDateString("vi-VN")}
                  </span>
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2.5">
              {(subscription.quotas || []).map((q) => (
                <div
                  key={q.featureKey}
                  className="rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs"
                >
                  <div className="font-semibold text-zinc-500 text-[10px] uppercase tracking-wider">
                    {q.featureKey === "INTERVIEW_S2S"
                      ? isVi ? "Phỏng vấn AI" : "AI Interviews"
                      : q.featureKey === "DEEP_MATCH"
                      ? isVi ? "Deep Match" : "Deep Match"
                      : q.featureKey === "ACTIVE_JOBS"
                      ? isVi ? "Tin tuyển dụng Active" : "Active Jobs"
                      : q.featureKey === "AI_RANKING"
                      ? isVi ? "AI Xếp hạng ứng viên" : "AI Candidate Ranking"
                      : q.featureKey === "AI_SCREENING"
                      ? isVi ? "AI Sàng lọc hồ sơ" : "AI CV Screening"
                      : q.featureKey}
                  </div>
                  <div className="mt-0.5 font-extrabold text-zinc-950 flex items-center gap-1.5">
                    <span>
                      {q.periodRemaining === -1
                        ? isVi ? "Không giới hạn" : "Unlimited"
                        : `${q.periodRemaining}`}
                    </span>
                    {q.addonRemaining > 0 && (
                      <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                        +{q.addonRemaining} {isVi ? "lẻ" : "addon"}
                      </span>
                    )}
                    <span className="text-[10px] font-medium text-zinc-400">
                      ({q.periodType === "DAILY" ? (isVi ? "ngày" : "day") : isVi ? "tháng" : "mo"})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Error Alert */}
        {errorMsg && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm font-medium text-rose-700 flex items-center justify-between">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="ml-4 text-rose-500 hover:text-rose-800 font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Plans Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-20 gap-2 text-sm text-zinc-500">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
            <span>{isVi ? "Đang tải bảng giá từ hệ thống..." : "Loading pricing plans..."}</span>
          </div>
        ) : (
          <div
            className={`grid gap-6 ${
              filteredPlans.length >= 3
                ? "grid-cols-1 md:grid-cols-3"
                : "grid-cols-1 md:grid-cols-2 max-w-4xl mx-auto"
            }`}
          >
            {filteredPlans.map((plan) => {
              const isPro = plan.planTier === "PRO";
              const isFree = plan.priceVnd === 0;
              const isAddon = plan.planTier === "ADDON";
              const isCurrentPlan = subscription?.planId === plan.id;
              const isLoading = buyingPlanId === plan.id;

              return (
                <div
                  key={plan.id}
                  className={`relative flex flex-col justify-between rounded-3xl border p-6 sm:p-7 transition ${
                    isPro
                      ? "border-emerald-500 bg-white shadow-xl shadow-emerald-500/10 ring-2 ring-emerald-500/20"
                      : "border-zinc-200 bg-white shadow-xs hover:border-zinc-300"
                  }`}
                >
                  {isPro && (
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3.5 py-1 text-[11px] font-bold text-white shadow-sm">
                      <Crown className="h-3.5 w-3.5" />
                      <span>{isVi ? "Khuyên dùng" : "Most Popular"}</span>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-lg font-extrabold text-zinc-950">{plan.name}</h2>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          isPro
                            ? "bg-emerald-100 text-emerald-800"
                            : isAddon
                            ? "bg-amber-100 text-amber-800"
                            : "bg-zinc-100 text-zinc-700"
                        }`}
                      >
                        {plan.planTier}
                      </span>
                    </div>

                    <div className="mt-4 flex items-baseline gap-1.5">
                      <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-zinc-950">
                        {isFree ? (isVi ? "Miễn phí" : "Free") : formatVnd(plan.priceVnd)}
                      </span>
                      {!isFree && (
                        <span className="text-xs font-medium text-zinc-500">
                          /{plan.billingCycle === "MONTHLY" ? (isVi ? "tháng" : "month") : (isVi ? "lượt mua" : "pack")}
                        </span>
                      )}
                    </div>

                    {plan.description && (
                      <p className="mt-2.5 text-xs sm:text-sm text-zinc-600 leading-relaxed">
                        {plan.description}
                      </p>
                    )}

                    <div className="my-5 border-t border-zinc-100" />

                    <ul className="space-y-2.5 text-xs sm:text-sm text-zinc-700">
                      {Object.entries(plan.quotas || {}).map(([key, val]) => (
                        <li key={key} className="flex items-start gap-2">
                          <CheckCircle2
                            className={`h-4 w-4 shrink-0 mt-0.5 ${
                              val === 0 ? "text-zinc-300" : "text-emerald-600"
                            }`}
                          />
                          <span className={val === 0 ? "text-zinc-400 line-through" : ""}>
                            {getQuotaLabel(key, val, plan.quotaPeriods?.[key], isVi)}
                          </span>
                        </li>
                      ))}

                      {plan.targetRole === "CANDIDATE" && (
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                          <span>
                            {isVi
                              ? "Xem đầy đủ báo cáo đánh giá & lịch sử phỏng vấn"
                              : "Full interview evaluation reports & history"}
                          </span>
                        </li>
                      )}
                    </ul>
                  </div>

                  <div className="mt-7">
                    {isFree ? (
                      <button
                        type="button"
                        disabled
                        className="w-full rounded-2xl border border-zinc-200 bg-zinc-100 px-4 py-3 text-xs sm:text-sm font-bold text-zinc-600"
                      >
                        {isCurrentPlan
                          ? isVi
                            ? "Đang sử dụng gói này"
                            : "Current Plan"
                          : isVi
                          ? "Mặc định khi đăng ký"
                          : "Included Free"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={buyingPlanId !== null || (isCurrentPlan && !isAddon)}
                        onClick={() => handleBuyPlan(plan)}
                        className={`inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-xs sm:text-sm font-bold transition cursor-pointer disabled:opacity-60 ${
                          isCurrentPlan && !isAddon
                            ? "border border-emerald-200 bg-emerald-50 text-emerald-700 cursor-default"
                            : isPro
                            ? "bg-[#009951] text-white hover:bg-[#008043] shadow-md shadow-emerald-600/20"
                            : "bg-slate-800 text-white hover:bg-[#009951]"
                        }`}
                      >
                        {isLoading ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : isAddon ? (
                          <Layers className="h-4 w-4" />
                        ) : (
                          <Zap className="h-4 w-4" />
                        )}
                        <span>
                          {isLoading
                            ? isVi
                              ? "Đang tạo link PayOS..."
                              : "Creating PayOS link..."
                            : isCurrentPlan && !isAddon
                            ? isVi
                              ? "Đang hoạt động"
                              : "Active"
                            : isAddon
                            ? isVi
                              ? "Mua thêm lượt ngay"
                              : "Buy Add-on Pack"
                            : isVi
                            ? "Nâng cấp qua PayOS"
                            : "Upgrade via PayOS"}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Security Note */}
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-zinc-500 pt-2">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          <span>
            {isVi
              ? "Thanh toán tức thì bằng VietQR qua cổng PayOS • Kích hoạt gói tự động ngay sau khi chuyển khoản"
              : "Instant VietQR payment via PayOS • Automatic plan activation upon confirmation"}
          </span>
        </div>
      </div>
    </div>
  );
}
