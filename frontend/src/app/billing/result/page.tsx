"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAppStore } from "@/store/useAppStore";
import { getOrderStatusApi, OrderStatusResponse } from "@/lib/api/billing";
import {
  CheckCircle2,
  Clock,
  Loader2,
  XCircle,
  ArrowRight,
  RefreshCw,
} from "lucide-react";

function BillingResultContent() {
  const searchParams = useSearchParams();
  const orderCode = searchParams.get("orderCode");
  const cancelParam = searchParams.get("cancel");
  const statusParam = searchParams.get("status");

  const { language, currentRole, isAuthenticated, syncSubscription } = useAppStore();
  const isVi = language === "vi";

  const [order, setOrder] = useState<OrderStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pollCount, setPollCount] = useState(0);

  useEffect(() => {
    if (!orderCode) {
      setLoading(false);
      setErrorMsg(isVi ? "Không tìm thấy mã đơn hàng (orderCode)." : "Missing orderCode in URL.");
      return;
    }

    if (!isAuthenticated) {
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const poll = async (attempt: number) => {
      try {
        const res = await getOrderStatusApi(orderCode);
        if (cancelled) return;
        setOrder(res);
        setLoading(false);

        if (res.status === "PAID") {
          await syncSubscription();
          return;
        }

        if (res.status === "PENDING" && attempt < 12) {
          timer = setTimeout(() => {
            setPollCount((c) => c + 1);
            poll(attempt + 1);
          }, 2500);
        }
      } catch (err: unknown) {
        if (cancelled) return;
        setLoading(false);
        setErrorMsg(
          err instanceof Error
            ? err.message
            : isVi
            ? "Không thể kiểm tra trạng thái đơn hàng."
            : "Failed to check order status."
        );
      }
    };

    poll(0);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [orderCode, isAuthenticated, syncSubscription, isVi]);

  const effectiveStatus =
    order?.status ||
    (cancelParam === "true" || statusParam === "CANCELLED" ? "CANCELLED" : "PENDING");

  const isPaid = effectiveStatus === "PAID";
  const isFailed = effectiveStatus === "CANCELLED" || effectiveStatus === "EXPIRED";

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-lg rounded-3xl border border-zinc-200 bg-white p-7 sm:p-9 shadow-xl text-center space-y-6">
        {loading ? (
          <div className="py-6 space-y-3">
            <Loader2 className="h-12 w-12 animate-spin text-emerald-600 mx-auto" />
            <h1 className="text-xl font-extrabold text-zinc-950">
              {isVi ? "Đang xác nhận thanh toán..." : "Confirming payment..."}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500">
              {isVi
                ? "Hệ thống đang đối soát giao dịch với cổng PayOS."
                : "Reconciling transaction with PayOS gateway."}
            </p>
          </div>
        ) : errorMsg ? (
          <div className="py-4 space-y-3">
            <XCircle className="h-12 w-12 text-rose-500 mx-auto" />
            <h1 className="text-xl font-extrabold text-zinc-950">
              {isVi ? "Không thể xác minh đơn hàng" : "Verification Error"}
            </h1>
            <p className="text-xs sm:text-sm text-rose-600">{errorMsg}</p>
          </div>
        ) : isPaid ? (
          <div className="space-y-3">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h1 className="text-2xl font-extrabold text-zinc-950">
              {isVi ? "Thanh toán thành công!" : "Payment Successful!"}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-600">
              {isVi
                ? "Gói dịch vụ và hạn mức sử dụng của bạn đã được kích hoạt."
                : "Your subscription and quota balances are now active."}
            </p>
          </div>
        ) : isFailed ? (
          <div className="space-y-3">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-rose-100 text-rose-600">
              <XCircle className="h-9 w-9" />
            </div>
            <h1 className="text-2xl font-extrabold text-zinc-950">
              {isVi ? "Giao dịch đã hủy hoặc hết hạn" : "Payment Cancelled or Expired"}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-600">
              {isVi
                ? "Chưa có khoản thanh toán nào được ghi nhận cho đơn hàng này."
                : "No charge was recorded for this order."}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 text-amber-600">
              <Clock className="h-9 w-9 animate-pulse" />
            </div>
            <h1 className="text-2xl font-extrabold text-zinc-950">
              {isVi ? "Đang chờ xác nhận từ PayOS" : "Waiting for PayOS Confirmation"}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-600">
              {isVi
                ? `Đơn hàng #${orderCode} vẫn đang ở trạng thái PENDING. Nếu bạn vừa chuyển khoản, hệ thống sẽ tự cập nhật sau ít giây.`
                : `Order #${orderCode} is still PENDING. If you just paid, please refresh in a few seconds.`}
            </p>
            <p className="text-[11px] text-zinc-400">
              {isVi ? `Đã kiểm tra ${pollCount + 1} lần` : `Checked ${pollCount + 1} times`}
            </p>
          </div>
        )}

        {order && (
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4 text-left text-xs space-y-2">
            <div className="flex justify-between">
              <span className="text-zinc-500">{isVi ? "Mã đơn hàng" : "Order Code"}</span>
              <span className="font-mono font-bold text-zinc-950">#{order.orderCode}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">{isVi ? "Mã gói" : "Plan"}</span>
              <span className="font-semibold text-zinc-950">{order.planId}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">{isVi ? "Số tiền" : "Amount"}</span>
              <span className="font-bold text-emerald-700">
                {new Intl.NumberFormat("vi-VN").format(order.amountVnd)}đ
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">{isVi ? "Trạng thái" : "Status"}</span>
              <span className="font-bold text-zinc-950">{order.status}</span>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {!isPaid && orderCode && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-4 py-2.5 text-xs font-bold text-zinc-800 hover:bg-zinc-50 transition cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{isVi ? "Kiểm tra lại" : "Refresh status"}</span>
            </button>
          )}
          <Link
            href={isPaid ? (currentRole === "recruiter" ? "/recruiter/dashboard" : "/interview/new") : "/pricing"}
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-950 px-5 py-2.5 text-xs font-bold text-white hover:bg-zinc-800 transition"
          >
            <span>
              {isPaid
                ? currentRole === "recruiter"
                  ? isVi ? "Về trang Tuyển dụng" : "Go to Dashboard"
                  : isVi ? "Bắt đầu Phỏng vấn AI" : "Start AI Interview"
                : isVi ? "Quay lại Bảng giá" : "Back to Pricing"}
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function BillingResultPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
        </div>
      }
    >
      <BillingResultContent />
    </Suspense>
  );
}
