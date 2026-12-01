"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { cancelOrderApi } from "@/lib/api/billing";
import { XCircle, ArrowLeft, Sparkles, Loader2 } from "lucide-react";

function BillingCancelContent() {
  const searchParams = useSearchParams();
  const orderCode = searchParams.get("orderCode");
  const { language, isAuthenticated, syncSubscription } = useAppStore();
  const isVi = language === "vi";
  const [syncing, setSyncing] = useState(false);
  const [finalStatus, setFinalStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!orderCode || !isAuthenticated) return;
    let cancelled = false;
    setSyncing(true);
    cancelOrderApi(orderCode)
      .then((res) => {
        if (cancelled) return;
        setFinalStatus(res.status);
        if (res.status === "PAID") {
          syncSubscription().catch(() => {});
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setSyncing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [orderCode, isAuthenticated, syncSubscription]);

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-7 sm:p-9 shadow-xl text-center space-y-5">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-rose-100 text-rose-600">
          {syncing ? <Loader2 className="h-8 w-8 animate-spin" /> : <XCircle className="h-9 w-9" />}
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold text-zinc-950">
            {isVi ? "Bạn đã hủy thanh toán" : "Payment Cancelled"}
          </h1>
          <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">
            {orderCode
              ? isVi
                ? `Đơn hàng #${orderCode} đã được ghi nhận hủy${finalStatus ? ` (${finalStatus})` : ""}. Bạn có thể chọn lại gói phù hợp bất cứ lúc nào.`
                : `Order #${orderCode} has been marked cancelled${finalStatus ? ` (${finalStatus})` : ""}. You can choose a plan anytime.`
              : isVi
              ? "Giao dịch đã được hủy bỏ. Tài khoản của bạn chưa bị trừ tiền."
              : "Transaction cancelled. Your account was not charged."}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-4 py-2.5 text-xs font-bold text-zinc-700 hover:bg-zinc-50 transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{isVi ? "Trang chủ" : "Home"}</span>
          </Link>
          <Link
            href="/pricing"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 transition"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{isVi ? "Xem lại Bảng giá" : "View Pricing"}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function BillingCancelPage() {
  return (
    <Suspense fallback={null}>
      <BillingCancelContent />
    </Suspense>
  );
}
