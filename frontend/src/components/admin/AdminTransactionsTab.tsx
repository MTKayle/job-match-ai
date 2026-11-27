"use client";

import React, { useEffect, useState, useCallback, useRef, useId } from "react";
import {
  Search,
  RefreshCw,
  Eye,
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  Webhook,
  Receipt,
  X,
  RotateCw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  AdminTransactionDetailResponse,
  AdminTransactionPageResponse,
  AdminWebhookLogItem,
  AdminWebhookLogPageResponse,
  getAdminTransactionDetailApi,
  getAdminTransactionsApi,
  getAdminWebhookLogsApi,
  reconcileAdminTransactionApi,
} from "@/lib/api/adminBilling";
import { BillingPlanResponse, getBillingPlansApi } from "@/lib/api/billing";
import { useDialogLightDismiss } from "@/lib/hooks/useDialogLightDismiss";

interface AdminTransactionsTabProps {
  isVi: boolean;
  onNotify?: (msg: { type: "success" | "error"; text: string }) => void;
}

const formatVnd = (val: number) => `${Math.round(val).toLocaleString("vi-VN")} ₫`;

const STATUS_BADGES: Record<string, string> = {
  PAID: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  CANCELLED: "bg-zinc-100 text-zinc-600 border-zinc-200",
  EXPIRED: "bg-rose-50 text-rose-700 border-rose-200",
  FAILED: "bg-rose-50 text-rose-700 border-rose-200",
};

export default function AdminTransactionsTab({ isVi, onNotify }: AdminTransactionsTabProps) {
  const [subView, setSubView] = useState<"orders" | "webhooks">("orders");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [planFilter, setPlanFilter] = useState<string>("ALL");
  const [searchInput, setSearchInput] = useState<string>("");
  const [appliedSearch, setAppliedSearch] = useState<string>("");
  const [page, setPage] = useState<number>(0);

  const [plans, setPlans] = useState<BillingPlanResponse[]>([]);
  const [ordersData, setOrdersData] = useState<AdminTransactionPageResponse | null>(null);
  const [webhooksData, setWebhooksData] = useState<AdminWebhookLogPageResponse | null>(null);
  const [webhookPage, setWebhookPage] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [reconcilingCode, setReconcilingCode] = useState<number | null>(null);

  const onNotifyRef = useRef(onNotify);
  useEffect(() => {
    onNotifyRef.current = onNotify;
  }, [onNotify]);

  // Native <dialog> inspector for transaction details + raw webhook payload
  const detailDialogRef = useRef<HTMLDialogElement | null>(null);
  const detailTitleId = useId();
  const [detailData, setDetailData] = useState<AdminTransactionDetailResponse | null>(null);
  const [standaloneWebhook, setStandaloneWebhook] = useState<AdminWebhookLogItem | null>(null);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);

  const clearModalState = useCallback(() => {
    setDetailData(null);
    setStandaloneWebhook(null);
  }, []);

  useDialogLightDismiss(detailDialogRef, clearModalState);

  useEffect(() => {
    let cancelled = false;
    getBillingPlansApi()
      .then((list) => {
        if (!cancelled && Array.isArray(list)) {
          setPlans(list);
        }
      })
      .catch(() => {
        // Fallback giữ các mã gói thực trong DB nếu không tải được danh sách
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminTransactionsApi({
        status: statusFilter,
        planId: planFilter,
        search: appliedSearch,
        page,
        size: 15,
      });
      setOrdersData(res);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load transactions";
      onNotifyRef.current?.({ type: "error", text: msg });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, planFilter, appliedSearch, page]);

  const loadWebhooks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminWebhookLogsApi(webhookPage, 15);
      setWebhooksData(res);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load webhook logs";
      onNotifyRef.current?.({ type: "error", text: msg });
    } finally {
      setLoading(false);
    }
  }, [webhookPage]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return undefined;
      return subView === "orders" ? loadOrders() : loadWebhooks();
    });
    return () => {
      active = false;
    };
  }, [subView, loadOrders, loadWebhooks]);

  const openOrderDetail = async (orderCode: number) => {
    setStandaloneWebhook(null);
    setDetailData(null);
    setLoadingDetail(true);
    detailDialogRef.current?.showModal();
    try {
      const res = await getAdminTransactionDetailApi(orderCode);
      setDetailData(res);
    } catch (err: unknown) {
      detailDialogRef.current?.close();
      const msg = err instanceof Error ? err.message : "Cannot load order logs";
      onNotify?.({ type: "error", text: msg });
    } finally {
      setLoadingDetail(false);
    }
  };

  const openWebhookPayloadModal = (logItem: AdminWebhookLogItem) => {
    setDetailData(null);
    setStandaloneWebhook(logItem);
    detailDialogRef.current?.showModal();
  };

  const closeModal = () => {
    detailDialogRef.current?.close();
    setDetailData(null);
    setStandaloneWebhook(null);
  };

  const handleReconcile = async (orderCode: number) => {
    setReconcilingCode(orderCode);
    try {
      const res = await reconcileAdminTransactionApi(orderCode);
      onNotify?.({
        type: "success",
        text: isVi
          ? `Đối soát đơn #${orderCode} xong: trạng thái hiện tại là ${res.status}.`
          : `Reconciled order #${orderCode}: status is now ${res.status}.`,
      });
      await loadOrders();
      if (detailData?.order.orderCode === orderCode) {
        const refreshed = await getAdminTransactionDetailApi(orderCode);
        setDetailData(refreshed);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Reconcile failed";
      onNotify?.({ type: "error", text: msg });
    } finally {
      setReconcilingCode(null);
    }
  };

  const summary = ordersData?.summary;

  return (
    <div className="space-y-6">
      {/* Status Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-zinc-200/90 shadow-2xs">
          <div className="text-[11px] font-bold text-zinc-500 uppercase">{isVi ? "Tổng đơn" : "Total"}</div>
          <div className="mt-1 text-xl font-black text-zinc-900">{summary?.totalCount ?? 0}</div>
        </div>
        <div className="bg-emerald-50/60 rounded-2xl p-4 border border-emerald-200">
          <div className="text-[11px] font-bold text-emerald-700 uppercase">PAID</div>
          <div className="mt-1 text-xl font-black text-emerald-800">{summary?.paidCount ?? 0}</div>
          <div className="text-[11px] font-semibold text-emerald-700 mt-0.5">
            {formatVnd(summary?.totalPaidAmountVnd ?? 0)}
          </div>
        </div>
        <div className="bg-amber-50/60 rounded-2xl p-4 border border-amber-200">
          <div className="text-[11px] font-bold text-amber-700 uppercase">PENDING</div>
          <div className="mt-1 text-xl font-black text-amber-800">{summary?.pendingCount ?? 0}</div>
        </div>
        <div className="bg-zinc-100 rounded-2xl p-4 border border-zinc-200">
          <div className="text-[11px] font-bold text-zinc-600 uppercase">CANCELLED</div>
          <div className="mt-1 text-xl font-black text-zinc-800">{summary?.cancelledCount ?? 0}</div>
        </div>
        <div className="bg-rose-50/60 rounded-2xl p-4 border border-rose-200">
          <div className="text-[11px] font-bold text-rose-700 uppercase">EXPIRED</div>
          <div className="mt-1 text-xl font-black text-rose-800">{summary?.expiredCount ?? 0}</div>
        </div>
      </div>

      {/* Sub-view Switcher & Filters */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-zinc-200/90 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-zinc-100 p-1">
            <button
              type="button"
              onClick={() => setSubView("orders")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition ${
                subView === "orders" ? "bg-white text-zinc-900 shadow-2xs" : "text-zinc-500"
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>{isVi ? "Đơn hàng thanh toán" : "Payment Orders"}</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView("webhooks")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition ${
                subView === "webhooks" ? "bg-white text-zinc-900 shadow-2xs" : "text-zinc-500"
              }`}
            >
              <Webhook className="w-3.5 h-3.5" />
              <span>{isVi ? "Nhật ký Webhook PayOS" : "Webhook Audit Stream"}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => (subView === "orders" ? loadOrders() : loadWebhooks())}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 text-xs font-bold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>{isVi ? "Làm mới" : "Refresh"}</span>
          </button>
        </div>

        {subView === "orders" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(0);
              setAppliedSearch(searchInput);
            }}
            className="flex flex-wrap items-center gap-2.5"
          >
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={isVi ? "Tìm theo OrderCode (vd: 100007), email hoặc tên..." : "Search orderCode, email or name..."}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-zinc-200 text-xs text-zinc-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setPage(0);
                setStatusFilter(e.target.value);
              }}
              aria-label={isVi ? "Lọc trạng thái giao dịch" : "Filter status"}
              className="px-3 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 bg-white"
            >
              <option value="ALL">{isVi ? "Tất cả trạng thái" : "All Statuses"}</option>
              <option value="PAID">PAID</option>
              <option value="PENDING">PENDING</option>
              <option value="CANCELLED">CANCELLED</option>
              <option value="EXPIRED">EXPIRED</option>
            </select>

            <select
              value={planFilter}
              onChange={(e) => {
                setPage(0);
                setPlanFilter(e.target.value);
              }}
              aria-label={isVi ? "Lọc gói dịch vụ" : "Filter plan"}
              className="px-3 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 bg-white"
            >
              <option value="ALL">{isVi ? "Tất cả gói dịch vụ" : "All Plans"}</option>
              {(plans.length > 0
                ? plans.filter((p) => p.priceVnd > 0 || p.id.includes("FREE") || p.id.includes("STARTER"))
                : [
                    { id: "CANDIDATE_PRO", name: "Pro (Ứng viên)" },
                    { id: "CANDIDATE_INTERVIEW_PACK_5", name: "Gói lẻ 5 buổi phỏng vấn" },
                    { id: "RECRUITER_BUSINESS_PRO", name: "Business Pro (NTD)" },
                    { id: "CANDIDATE_FREE", name: "Miễn phí (Ứng viên)" },
                    { id: "RECRUITER_STARTER", name: "Starter (NTD)" },
                  ]
              ).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.id})
                </option>
              ))}
            </select>

            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-zinc-900 text-white text-xs font-bold hover:bg-zinc-800"
            >
              {isVi ? "Tìm kiếm" : "Search"}
            </button>
          </form>
        )}
      </div>

      {/* Table Area */}
      {subView === "orders" ? (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-zinc-200/90 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 id="admin-transactions-caption" className="text-sm font-extrabold text-zinc-900">
              {isVi
                ? `Lịch sử Giao dịch User (${ordersData?.totalElements ?? 0})`
                : `User Transactions (${ordersData?.totalElements ?? 0})`}
            </h3>
          </div>

          {(ordersData?.content ?? []).length === 0 ? (
            <div className="py-12 text-center text-xs text-zinc-400">
              {loading
                ? isVi
                  ? "Đang tải giao dịch..."
                  : "Loading transactions..."
                : isVi
                ? "Không tìm thấy giao dịch phù hợp bộ lọc."
                : "No transactions match filters."}
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="admin-transactions-caption"
              className="admin-table-wrapper rounded-2xl border border-zinc-200"
            >
              <table className="admin-responsive-table text-left text-xs">
                <caption className="sr-only">
                  {isVi ? "Danh sách đơn hàng thanh toán PayOS" : "PayOS Payment Orders"}
                </caption>
                <thead className="bg-zinc-50 text-[11px] font-bold uppercase tracking-wider text-zinc-500 border-b border-zinc-200">
                  <tr>
                    <th scope="col" className="px-4 py-3">OrderCode</th>
                    <th scope="col" className="px-4 py-3">{isVi ? "Người dùng" : "User"}</th>
                    <th scope="col" className="px-4 py-3">{isVi ? "Gói dịch vụ" : "Plan"}</th>
                    <th scope="col" className="px-4 py-3 text-right">{isVi ? "Số tiền" : "Amount"}</th>
                    <th scope="col" className="px-4 py-3">{isVi ? "Trạng thái" : "Status"}</th>
                    <th scope="col" className="px-4 py-3">Webhook Logs</th>
                    <th scope="col" className="px-4 py-3">{isVi ? "Thời gian" : "Created / Paid"}</th>
                    <th scope="col" className="px-4 py-3 text-right">{isVi ? "Thao tác" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {(ordersData?.content ?? []).map((tx) => (
                    <tr key={tx.orderCode} className="hover:bg-zinc-50/70">
                      <th scope="row" className="px-4 py-3 font-mono font-bold text-zinc-900 whitespace-nowrap">
                        #{tx.orderCode}
                        <div className="text-[10px] font-normal text-zinc-400">{tx.gateway}</div>
                      </th>
                      <td data-label={isVi ? "Người dùng" : "User"} className="px-4 py-3">
                        <div className="font-semibold text-zinc-900 truncate max-w-[180px]">
                          {tx.userFullName || "Unknown"}
                        </div>
                        <div className="text-[11px] text-zinc-500 truncate max-w-[180px]">
                          {tx.userEmail}
                        </div>
                      </td>
                      <td data-label={isVi ? "Gói dịch vụ" : "Plan"} className="px-4 py-3">
                        <div className="font-semibold text-zinc-800">{tx.planName || tx.planId}</div>
                        <div className="text-[10px] font-mono text-zinc-400">{tx.planId}</div>
                      </td>
                      <td data-label={isVi ? "Số tiền" : "Amount"} className="px-4 py-3 text-right font-bold text-zinc-900 whitespace-nowrap">
                        {formatVnd(tx.amountVnd)}
                      </td>
                      <td data-label={isVi ? "Trạng thái" : "Status"} className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black border ${
                            STATUS_BADGES[tx.status] || "bg-zinc-100 text-zinc-700 border-zinc-200"
                          }`}
                        >
                          {tx.status === "PAID" && <CheckCircle2 className="w-3 h-3" />}
                          {tx.status === "PENDING" && <Clock className="w-3 h-3" />}
                          {(tx.status === "CANCELLED" || tx.status === "EXPIRED") && (
                            <XCircle className="w-3 h-3" />
                          )}
                          {tx.status}
                        </span>
                      </td>
                      <td data-label="Webhook Logs" className="px-4 py-3">
                        <span className="font-semibold text-zinc-700">
                          {tx.webhookCount} {isVi ? "bản ghi" : "logs"}
                        </span>
                        {tx.lastWebhookError && (
                          <div className="text-[10px] text-rose-600 flex items-center gap-1 mt-0.5 truncate max-w-[160px]">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            {tx.lastWebhookError}
                          </div>
                        )}
                      </td>
                      <td data-label={isVi ? "Thời gian" : "Time"} className="px-4 py-3 text-[11px] text-zinc-600 whitespace-nowrap">
                        <div>{new Date(tx.createdAt).toLocaleString("vi-VN")}</div>
                        {tx.paidAt && (
                          <div className="text-emerald-700 font-semibold">
                            Paid: {new Date(tx.paidAt).toLocaleString("vi-VN")}
                          </div>
                        )}
                      </td>
                      <td data-label={isVi ? "Thao tác" : "Actions"} className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openOrderDetail(tx.orderCode)}
                            aria-label={isVi ? `Log #${tx.orderCode}` : `Inspect #${tx.orderCode}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-[11px] font-bold transition"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{isVi ? "Log" : "Inspect"}</span>
                          </button>

                          {tx.status === "PENDING" && (
                            <button
                              type="button"
                              disabled={reconcilingCode === tx.orderCode}
                              onClick={() => handleReconcile(tx.orderCode)}
                              aria-label={isVi ? `Đối soát #${tx.orderCode}` : `Reconcile #${tx.orderCode}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold transition disabled:opacity-50"
                            >
                              <RotateCw
                                className={`w-3.5 h-3.5 ${
                                  reconcilingCode === tx.orderCode ? "animate-spin" : ""
                                }`}
                              />
                              <span>{isVi ? "Đối soát" : "Reconcile"}</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {(ordersData?.totalPages ?? 0) > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-zinc-500">
              <span>
                {isVi ? "Trang" : "Page"} {page + 1} / {ordersData?.totalPages ?? 1}
              </span>
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="p-2 rounded-xl border border-zinc-200 disabled:opacity-40 hover:bg-zinc-50"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={page + 1 >= (ordersData?.totalPages ?? 1)}
                  onClick={() => setPage((p) => p + 1)}
                  className="p-2 rounded-xl border border-zinc-200 disabled:opacity-40 hover:bg-zinc-50"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Global Webhook Audit Stream */
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-zinc-200/90 shadow-2xs space-y-4">
          <h3 id="webhook-stream-caption" className="text-sm font-extrabold text-zinc-900">
            {isVi
              ? `Nhật ký Webhook từ PayOS (${webhooksData?.totalElements ?? 0})`
              : `PayOS Webhook Audit Logs (${webhooksData?.totalElements ?? 0})`}
          </h3>

          {(webhooksData?.content ?? []).length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-400">
              {isVi ? "Chưa ghi nhận webhook nào" : "No webhooks recorded"}
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="webhook-stream-caption"
              className="admin-table-wrapper rounded-2xl border border-zinc-200"
            >
              <table className="admin-responsive-table text-left text-xs">
                <caption className="sr-only">
                  {isVi ? "Nhật ký Webhook từ PayOS" : "PayOS Webhook Audit Stream"}
                </caption>
                <thead className="bg-zinc-50 text-[11px] font-bold uppercase tracking-wider text-zinc-500 border-b border-zinc-200">
                  <tr>
                    <th scope="col" className="px-4 py-3">ID</th>
                    <th scope="col" className="px-4 py-3">Transaction ID</th>
                    <th scope="col" className="px-4 py-3">OrderCode</th>
                    <th scope="col" className="px-4 py-3">{isVi ? "Trạng thái" : "Status"}</th>
                    <th scope="col" className="px-4 py-3">{isVi ? "Đã xử lý" : "Processed"}</th>
                    <th scope="col" className="px-4 py-3">{isVi ? "Lỗi" : "Error"}</th>
                    <th scope="col" className="px-4 py-3">{isVi ? "Nhận lúc" : "Received At"}</th>
                    <th scope="col" className="px-4 py-3 text-right">Payload</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {(webhooksData?.content ?? []).map((w) => (
                    <tr key={w.id} className="hover:bg-zinc-50/70">
                      <th scope="row" className="px-4 py-3 font-mono font-bold text-zinc-900">
                        #{w.id}
                      </th>
                      <td data-label="Transaction ID" className="px-4 py-3 font-mono text-[11px]">
                        {w.transactionId}
                      </td>
                      <td data-label="OrderCode" className="px-4 py-3 font-mono font-bold">
                        #{w.orderCode}
                      </td>
                      <td data-label="Status" className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            STATUS_BADGES[w.status] || "bg-zinc-100 text-zinc-700 border-zinc-200"
                          }`}
                        >
                          {w.status}
                        </span>
                      </td>
                      <td data-label="Processed" className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            w.processed
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {w.processed ? "TRUE" : "FALSE"}
                        </span>
                      </td>
                      <td data-label="Error" className="px-4 py-3 text-rose-600 text-[11px] max-w-[200px] truncate">
                        {w.errorMessage || "—"}
                      </td>
                      <td data-label="Received" className="px-4 py-3 text-[11px] text-zinc-600 whitespace-nowrap">
                        {new Date(w.receivedAt).toLocaleString("vi-VN")}
                      </td>
                      <td data-label="Payload" className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openWebhookPayloadModal(w)}
                          aria-label={`JSON Webhook #${w.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-zinc-900 text-white text-[11px] font-bold hover:bg-zinc-800"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>JSON</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {(webhooksData?.totalPages ?? 0) > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-zinc-500">
              <span>
                {isVi ? "Trang" : "Page"} {webhookPage + 1} / {webhooksData?.totalPages ?? 1}
              </span>
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={webhookPage <= 0}
                  onClick={() => setWebhookPage((p) => Math.max(0, p - 1))}
                  className="p-2 rounded-xl border border-zinc-200 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={webhookPage + 1 >= (webhooksData?.totalPages ?? 1)}
                  onClick={() => setWebhookPage((p) => p + 1)}
                  className="p-2 rounded-xl border border-zinc-200 disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Native top-layer <dialog> for Order Detail & Raw Webhook Log Inspector */}
      <dialog
        ref={detailDialogRef}
        aria-labelledby={detailTitleId}
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={clearModalState}
        className="m-auto w-[min(94vw,760px)] max-h-[86vh] rounded-3xl border border-zinc-200 bg-white p-0 shadow-2xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white border-b border-zinc-100 rounded-t-3xl">
          <div>
            <h1 id={detailTitleId} className="text-base font-black text-zinc-900">
              {standaloneWebhook
                ? `Webhook #${standaloneWebhook.id} (${standaloneWebhook.transactionId})`
                : detailData
                ? `${isVi ? "Chi tiết Giao dịch & Log" : "Transaction Inspector"} #${detailData.order.orderCode}`
                : isVi
                ? "Đang tải log giao dịch..."
                : "Loading transaction details..."}
            </h1>
            {detailData && (
              <p className="text-xs text-zinc-500">
                {detailData.order.userFullName} ({detailData.order.userEmail}) •{" "}
                {detailData.order.planId}
              </p>
            )}
          </div>
          <button
            type="button"
            autoFocus
            onClick={closeModal}
            aria-label={isVi ? "Đóng hộp thoại" : "Close modal"}
            className="p-2 rounded-xl hover:bg-zinc-100 text-zinc-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto text-xs text-zinc-700">
          {loadingDetail && (
            <div className="py-12 text-center text-zinc-500">
              {isVi ? "Đang truy xuất payment_orders & payment_webhook_logs..." : "Loading logs..."}
            </div>
          )}

          {standaloneWebhook && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-zinc-50 p-4 rounded-2xl border border-zinc-100">
                <div>
                  <div className="text-[10px] font-bold text-zinc-400">ORDER CODE</div>
                  <div className="font-mono font-bold text-zinc-900">#{standaloneWebhook.orderCode}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-zinc-400">STATUS</div>
                  <div className="font-bold text-zinc-900">{standaloneWebhook.status}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-zinc-400">PROCESSED</div>
                  <div className="font-bold text-zinc-900">{String(standaloneWebhook.processed)}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-zinc-400">RECEIVED AT</div>
                  <div className="font-mono text-[11px]">
                    {new Date(standaloneWebhook.receivedAt).toLocaleString("vi-VN")}
                  </div>
                </div>
              </div>
              {standaloneWebhook.errorMessage && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                  Error: {standaloneWebhook.errorMessage}
                </div>
              )}
              <div>
                <div className="font-bold text-zinc-900 mb-1.5">Raw Webhook Payload (JSONB)</div>
                <pre className="p-4 rounded-2xl bg-zinc-950 text-emerald-300 font-mono text-[11px] overflow-x-auto">
                  {JSON.stringify(standaloneWebhook.rawPayload, null, 2)}
                </pre>
              </div>
            </div>
          )}

          {detailData && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-zinc-50 p-4 rounded-2xl border border-zinc-100">
                <div>
                  <div className="text-[10px] font-bold text-zinc-400">AMOUNT</div>
                  <div className="font-black text-zinc-900 text-sm">
                    {formatVnd(detailData.order.amountVnd)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-zinc-400">STATUS</div>
                  <div className="font-black text-zinc-900">{detailData.order.status}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-zinc-400">GATEWAY</div>
                  <div className="font-bold text-zinc-900">{detailData.order.gateway}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-zinc-400">IDEMPOTENCY KEY</div>
                  <div className="font-mono text-[11px] truncate" title={detailData.idempotencyKey}>
                    {detailData.idempotencyKey}
                  </div>
                </div>
              </div>

              {detailData.order.status === "PENDING" && (
                <div className="flex items-center justify-between p-4 rounded-2xl bg-amber-50 border border-amber-200">
                  <div>
                    <div className="font-bold text-amber-900">
                      {isVi ? "Đơn hàng đang ở trạng thái PENDING" : "Order is still PENDING"}
                    </div>
                    <div className="text-[11px] text-amber-700">
                      {isVi
                        ? "Bấm Đối soát để hỏi trực tiếp PayOS API và cập nhật PAID/CANCELLED/EXPIRED ngay lập tức."
                        : "Query PayOS API directly to synchronize status."}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={reconcilingCode === detailData.order.orderCode}
                    onClick={() => handleReconcile(detailData.order.orderCode)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold"
                  >
                    <RotateCw
                      className={`w-3.5 h-3.5 ${
                        reconcilingCode === detailData.order.orderCode ? "animate-spin" : ""
                      }`}
                    />
                    <span>{isVi ? "Đối soát ngay" : "Reconcile Now"}</span>
                  </button>
                </div>
              )}

              <div>
                <h4 className="font-extrabold text-zinc-900 mb-2">
                  {isVi
                    ? `Lịch sử Webhook cho đơn #${detailData.order.orderCode} (${detailData.webhookLogs.length})`
                    : `Webhook Audit Logs (${detailData.webhookLogs.length})`}
                </h4>
                {detailData.webhookLogs.length === 0 ? (
                  <div className="p-4 rounded-2xl border border-dashed border-zinc-200 text-center text-zinc-400">
                    {isVi
                      ? "Đơn này chưa nhận webhook từ PayOS (hoặc được đối soát chủ động / user tự hủy)."
                      : "No webhook logs recorded for this order."}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {detailData.webhookLogs.map((w) => (
                      <div key={w.id} className="rounded-2xl border border-zinc-200 p-4 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-mono font-bold text-zinc-900">
                            Log #{w.id} • {w.transactionId}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-100 text-zinc-700">
                              {w.status}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                w.processed
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-rose-100 text-rose-800"
                              }`}
                            >
                              processed={String(w.processed)}
                            </span>
                          </div>
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          Received: {new Date(w.receivedAt).toLocaleString("vi-VN")}
                          {w.processedAt
                            ? ` • Processed: ${new Date(w.processedAt).toLocaleString("vi-VN")}`
                            : ""}
                        </div>
                        {w.errorMessage && (
                          <div className="text-rose-600 font-semibold">Error: {w.errorMessage}</div>
                        )}
                        <pre className="p-3 rounded-xl bg-zinc-950 text-emerald-300 font-mono text-[11px] overflow-x-auto">
                          {JSON.stringify(w.rawPayload, null, 2)}
                        </pre>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {detailData.gatewayResponse && (
                <div>
                  <h4 className="font-extrabold text-zinc-900 mb-1.5">Gateway Response Snapshot</h4>
                  <pre className="p-3 rounded-xl bg-zinc-900 text-zinc-200 font-mono text-[11px] overflow-x-auto">
                    {JSON.stringify(detailData.gatewayResponse, null, 2)}
                  </pre>
                </div>
              )}
            </>
          )}
        </div>
      </dialog>
    </div>
  );
}
