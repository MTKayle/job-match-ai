"use client";

import React, { useEffect, useState, useCallback, useRef, useId } from "react";
import {
  Cpu,
  Coins,
  Clock,
  Zap,
  RefreshCw,
  AlertTriangle,
  BarChart3,
  Layers,
  Edit3,
  X,
  Info,
} from "lucide-react";
import {
  AdminAiCostAnalyticsResponse,
  DailyAiCostPoint,
  ModelPricingItem,
  getAdminAiCostsApi,
  updateAdminModelPricingApi,
} from "@/lib/api/adminBilling";
import { useDialogLightDismiss } from "@/lib/hooks/useDialogLightDismiss";
import AdminInteractiveChart from "./AdminInteractiveChart";
import { AdminUserAvatar } from "./AdminAvatar";

interface AdminAiCostTabProps {
  isVi: boolean;
  onNotify?: (msg: { type: "success" | "error"; text: string }) => void;
}

const formatVnd = (val: number) => `${Math.round(val).toLocaleString("vi-VN")} ₫`;

const formatDuration = (secs: number) => {
  if (secs <= 0) return "0s";
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
};

const toUsdPer1M = (micro: number) => {
  const val = micro / 1_000_000;
  const fixed4 = val.toFixed(4).replace(/0+$/, "");
  const [whole, frac = ""] = fixed4.split(".");
  return `$${whole}.${frac.padEnd(2, "0")}`;
};

const FEATURE_LABELS: Record<string, string> = {
  CV_EXTRACTION: "Trích xuất CV (PDF -> JSON)",
  CV_EMBEDDING: "Vector Embedding CV",
  PROFILE_EMBEDDING: "Vector Embedding Hồ sơ",
  JD_EXTRACTION: "Trích xuất Mô tả Việc làm",
  JD_EMBEDDING: "Vector Embedding Job",
  DEEP_MATCH: "Deep Match Coaching",
  AI_SCREENING: "AI Sàng lọc Ứng viên",
  INTERVIEW_S2S: "Phỏng vấn Voice S2S (Live)",
  INTERVIEW_STT: "Nhận diện giọng nói Realtime (STT)",
  INTERVIEW_CASCADED_LLM: "Phỏng vấn Cascaded LLM",
  INTERVIEW_EVALUATION: "Chấm điểm & Báo cáo Phỏng vấn",
  INTERVIEW_LLM: "Phỏng vấn AI (Tổng quát)",
  AI_ASSISTANT: "Trợ lý Chat AI",
  AI_JD_GEN: "Tạo Mô tả công việc (JD)",
  AI_CV_OPT: "Tối ưu tóm tắt CV",
  AI_BACKGROUND: "Tác vụ nền AI",
};

export default function AdminAiCostTab({ isVi, onNotify }: AdminAiCostTabProps) {
  const [days, setDays] = useState<number>(30);
  const [metric, setMetric] = useState<"cost" | "tokens" | "calls">("cost");
  const [data, setData] = useState<AdminAiCostAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [hoveredFeature, setHoveredFeature] = useState<string | null>(null);
  const [hoveredModel, setHoveredModel] = useState<string | null>(null);

  const pricingDialogRef = useRef<HTMLDialogElement | null>(null);
  const pricingTitleId = useId();
  const onNotifyRef = useRef(onNotify);
  useEffect(() => {
    onNotifyRef.current = onNotify;
  }, [onNotify]);

  const [editingPricing, setEditingPricing] = useState<ModelPricingItem | null>(null);
  const [savingPricing, setSavingPricing] = useState<boolean>(false);
  const [priceForm, setPriceForm] = useState({
    inputUsd: "0",
    outputUsd: "0",
    audioInUsd: "0",
    audioOutUsd: "0",
    cachedUsd: "0",
    notes: "",
  });

  const clearEditingPricing = useCallback(() => setEditingPricing(null), []);
  useDialogLightDismiss(pricingDialogRef, clearEditingPricing);

  const loadData = useCallback(async (range: number) => {
    setLoading(true);
    try {
      const res = await getAdminAiCostsApi(range);
      setData(res);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load AI cost analytics";
      onNotifyRef.current?.({ type: "error", text: message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) {
        return loadData(days);
      }
      return undefined;
    });
    return () => {
      active = false;
    };
  }, [days, loadData]);

  const openEditPricing = (item: ModelPricingItem) => {
    setEditingPricing(item);
    setPriceForm({
      inputUsd: (item.inputMicroPer1m / 1_000_000).toString(),
      outputUsd: (item.outputMicroPer1m / 1_000_000).toString(),
      audioInUsd: (item.audioInputMicroPer1m / 1_000_000).toString(),
      audioOutUsd: (item.audioOutputMicroPer1m / 1_000_000).toString(),
      cachedUsd: (item.cachedInputMicroPer1m / 1_000_000).toString(),
      notes: item.notes || "",
    });
    pricingDialogRef.current?.showModal();
  };

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPricing) return;
    setSavingPricing(true);
    try {
      const toMicro = (v: string) => Math.max(0, Math.round(Number(v || 0) * 1_000_000));
      await updateAdminModelPricingApi(editingPricing.modelId, {
        inputMicroPer1m: toMicro(priceForm.inputUsd),
        outputMicroPer1m: toMicro(priceForm.outputUsd),
        audioInputMicroPer1m: toMicro(priceForm.audioInUsd),
        audioOutputMicroPer1m: toMicro(priceForm.audioOutUsd),
        cachedInputMicroPer1m: toMicro(priceForm.cachedUsd),
        notes: priceForm.notes,
      });
      pricingDialogRef.current?.close();
      setEditingPricing(null);
      onNotify?.({
        type: "success",
        text: isVi
          ? `Đã cập nhật bảng giá cho ${editingPricing.modelId}.`
          : `Updated pricing schedule for ${editingPricing.modelId}.`,
      });
      await loadData(days);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to update pricing";
      onNotify?.({ type: "error", text: message });
    } finally {
      setSavingPricing(false);
    }
  };

  const trend: DailyAiCostPoint[] = data?.dailyTrend ?? [];
  const activeSeries =
    metric === "cost"
      ? [
          {
            key: "cost",
            label: isVi ? "Chi phí AI (₫)" : "Cost (₫)",
            color: "#f59e0b",
            gradientTo: "#d97706",
            getValue: (pt: DailyAiCostPoint) => pt.costVnd,
            formatValue: (val: number) => formatVnd(val),
            getSubtext: (pt: DailyAiCostPoint) => `$${pt.costUsd.toFixed(4)} • ${pt.calls} logs`,
          },
        ]
      : metric === "tokens"
      ? [
          {
            key: "tokens",
            label: isVi ? "Tổng Tokens" : "Total Tokens",
            color: "#4f46e5",
            gradientTo: "#4338ca",
            getValue: (pt: DailyAiCostPoint) => pt.inputTokens + pt.outputTokens + pt.thoughtsTokens,
            formatValue: (val: number) => `${val.toLocaleString("vi-VN")} tok`,
            getSubtext: (pt: DailyAiCostPoint) =>
              `In ${pt.inputTokens.toLocaleString("vi-VN")} / Out ${pt.outputTokens.toLocaleString("vi-VN")}`,
          },
        ]
      : [
          {
            key: "calls",
            label: isVi ? "Lượt gọi AI" : "AI Requests",
            color: "#059669",
            gradientTo: "#047857",
            getValue: (pt: DailyAiCostPoint) => pt.calls,
            formatValue: (val: number) => `${val.toLocaleString("vi-VN")} logs`,
            getSubtext: (pt: DailyAiCostPoint) => formatVnd(pt.costVnd),
          },
        ];

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-zinc-200/90 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-zinc-900">
            {isVi ? "Quản lý Chi phí AI & Token Gemini" : "AI Cost & Token Analytics"}
          </h2>
          <p className="text-xs text-zinc-500">
            {isVi
              ? "Đọc chính xác usage_metadata theo từng lượt (Text, Audio Input/Output, Thinking, Cached, Embedding)"
              : "Exact usage_metadata attribution across text, audio input/output, thinking, cached, and embeddings"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-zinc-100 p-1">
            {[
              { label: isVi ? "7 ngày" : "7d", value: 7 },
              { label: isVi ? "30 ngày" : "30d", value: 30 },
              { label: isVi ? "90 ngày" : "90d", value: 90 },
              { label: isVi ? "Tất cả" : "All", value: 0 },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDays(opt.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  days === opt.value
                    ? "bg-white text-zinc-900 shadow-2xs"
                    : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => loadData(days)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 bg-white text-xs font-bold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>{isVi ? "Làm mới" : "Refresh"}</span>
          </button>
        </div>
      </div>

      {/* Reconciliation Note with Google AI Studio */}
      <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/60 px-4 py-3 text-xs text-indigo-950 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          {isVi ? (
            <>
              <span className="font-bold">Lưu ý đối chiếu Google AI Studio:</span>{" "}
              (1) Cột <code className="px-1 py-0.5 rounded bg-white/80 font-mono text-[11px]">Total output tokens</code> trên AI Studio ={" "}
              <strong>Text Out + Thinking</strong>;{" "}
              (2) Tác vụ Embedding gộp nhiều section vào 1 bản ghi DB (xem nhãn{" "}
              <code className="px-1 py-0.5 rounded bg-white/80 font-mono text-[11px]">gộp X calls</code> ở bảng nhật ký);{" "}
              (3) AI Studio đếm cả lượt lỗi/retry, còn hệ thống chỉ tính chi phí lượt thành công.
            </>
          ) : (
            <>
              <span className="font-bold">Google AI Studio comparison note:</span>{" "}
              AI Studio sums Output + Thinking tokens together, includes failed/retried requests, while JobMatch merges section embeddings per job/CV into 1 DB row (<code className="px-1 py-0.5 rounded bg-white/80 font-mono text-[11px]">merged X calls</code>).
            </>
          )}
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-3xl p-5 border border-zinc-200/90 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500">
            <span>{isVi ? "TỔNG CHI PHÍ GEMINI AI" : "TOTAL AI BURN"}</span>
            <span className="p-2 rounded-xl bg-amber-50 text-amber-700">
              <Coins className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-black text-zinc-900">
            {formatVnd(data?.totalCostVnd ?? 0)}
          </div>
          <div className="mt-1.5 text-xs text-zinc-500">
            <strong className="text-amber-700">${(data?.totalCostUsd ?? 0).toFixed(4)} USD</strong> •{" "}
            {(data?.totalCostUsdMicro ?? 0).toLocaleString("vi-VN")} µ$
          </div>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-zinc-200/90 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500">
            <span>{isVi ? "TỔNG TOKEN & MODALITY" : "TOTAL TOKENS & THOUGHTS"}</span>
            <span className="p-2 rounded-xl bg-indigo-50 text-indigo-700">
              <Cpu className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-black text-zinc-900">
            {(data?.totalTokens ?? 0).toLocaleString("vi-VN")}
          </div>
          <div className="mt-1.5 text-[11px] text-zinc-500">
            In: <strong className="text-zinc-800">{(data?.totalInputTokens ?? 0).toLocaleString("vi-VN")}</strong> •{" "}
            Out+Think:{" "}
            <strong className="text-indigo-700">
              {((data?.totalOutputTokens ?? 0) + (data?.totalThoughtsTokens ?? 0)).toLocaleString("vi-VN")}
            </strong>
            {(data?.totalThoughtsTokens ?? 0) > 0 && (
              <span className="text-zinc-400">
                {" "}
                ({(data?.totalOutputTokens ?? 0).toLocaleString("vi-VN")} +{" "}
                {(data?.totalThoughtsTokens ?? 0).toLocaleString("vi-VN")})
              </span>
            )}
          </div>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-zinc-200/90 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500">
            <span>{isVi ? "AUDIO S2S / STT TOKENS" : "VOICE S2S & STT AUDIO"}</span>
            <span className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-black text-zinc-900">
            {formatDuration(data?.totalDurationSecs ?? 0)}
          </div>
          <div className="mt-1.5 text-[11px] text-zinc-500">
            Audio In: <strong>{(data?.totalAudioInputTokens ?? 0).toLocaleString("vi-VN")}</strong> • Out:{" "}
            <strong>{(data?.totalAudioOutputTokens ?? 0).toLocaleString("vi-VN")}</strong>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-zinc-200/90 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500">
            <span>{isVi ? "BẢN GHI & CẢNH BÁO BIÊN" : "LOGS & MARGIN ALERTS"}</span>
            <span
              className={`p-2 rounded-xl ${
                (data?.negativeMarginUsersCount ?? 0) > 0
                  ? "bg-rose-50 text-rose-700"
                  : "bg-blue-50 text-blue-700"
              }`}
            >
              <Zap className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-black text-zinc-900">
            {(data?.totalRequests ?? 0).toLocaleString("vi-VN")}{" "}
            <span className="text-xs font-semibold text-zinc-500">{isVi ? "bản ghi" : "logs"}</span>
          </div>
          <div className="mt-1.5 text-xs text-zinc-500 flex items-center justify-between">
            <span>TB: {formatVnd(data?.avgCostVndPerCall ?? 0)}/log</span>
            {(data?.negativeMarginUsersCount ?? 0) > 0 && (
              <span className="text-rose-600 font-bold flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                {data?.negativeMarginUsersCount} {isVi ? "user lỗ" : "loss"}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Daily Trend Interactive Chart (Bar / Line Switchable) */}
      <AdminInteractiveChart<DailyAiCostPoint>
        title={isVi ? "Xu hướng tiêu thụ Gemini AI theo ngày" : "Daily AI Consumption Trend"}
        subtitle={
          isVi
            ? "Chuyển đổi biểu đồ Đường / Cột & chỉ số Chi phí, Tokens, Lượt gọi • Di chuột để xem chi tiết"
            : "Switch Line / Bar view and metric mode • Hover points to inspect detailed usage"
        }
        emptyText={isVi ? "Chưa có dữ liệu tiêu thụ AI trong khoảng thời gian này" : "No AI usage trend data"}
        data={trend}
        getDateLabel={(pt) => pt.date}
        defaultMode="line"
        isVi={isVi}
        ariaLabel={isVi ? "Biểu đồ chi phí và token AI theo ngày" : "Daily AI usage chart"}
        series={activeSeries}
        formatYAxis={(val) => {
          if (metric === "calls") return String(Math.round(val));
          if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
          if (val >= 1000) return `${Math.round(val / 1000)}k`;
          return metric === "cost" ? `${Math.round(val)}₫` : String(Math.round(val));
        }}
        getTooltipFooter={(pt) =>
          `In: ${pt.inputTokens.toLocaleString("vi-VN")} • Out: ${pt.outputTokens.toLocaleString("vi-VN")}${
            pt.thoughtsTokens > 0
              ? ` (+${pt.thoughtsTokens.toLocaleString("vi-VN")} Think = ${(pt.outputTokens + pt.thoughtsTokens).toLocaleString("vi-VN")})`
              : ""
          }${pt.audioTokens > 0 ? ` • Audio: ${pt.audioTokens.toLocaleString("vi-VN")}` : ""}`
        }
        rightSlot={
          <div className="inline-flex rounded-xl bg-zinc-100 p-1 border border-zinc-200/70">
            {[
              { id: "cost" as const, label: isVi ? "Chi phí (₫)" : "Cost (₫)" },
              { id: "tokens" as const, label: "Tokens" },
              { id: "calls" as const, label: isVi ? "Lượt gọi" : "Calls" },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMetric(m.id)}
                aria-pressed={metric === m.id}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all duration-150 cursor-pointer active:scale-95 ${
                  metric === m.id ? "bg-white text-zinc-900 shadow-2xs" : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        }
      />

      {/* Feature Breakdown + Model Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-zinc-200/90 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-extrabold text-zinc-900">
                {isVi ? "Phân bổ chi phí theo Tính năng (kể cả Upload CV, JD & Embedding)" : "Cost Breakdown by Feature"}
              </h3>
              <p className="text-xs text-zinc-500">
                {isVi ? "Di chuột vào từng tính năng để xem chi tiết token & thời lượng" : "Hover a feature to inspect tokens & duration"}
              </p>
            </div>
            <Layers className="w-4 h-4 text-zinc-400" />
          </div>

          {(data?.featureBreakdown ?? []).length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-400">
              {isVi ? "Chưa có log sử dụng AI trong kỳ này" : "No AI usage recorded yet"}
            </div>
          ) : (
            <div className="space-y-3">
              {(data?.featureBreakdown ?? []).map((f) => {
                const isActive = hoveredFeature === f.featureKey;
                return (
                  <div
                    key={f.featureKey}
                    onMouseEnter={() => setHoveredFeature(f.featureKey)}
                    onMouseLeave={() => setHoveredFeature(null)}
                    className={`p-3.5 rounded-2xl border transition-all duration-150 cursor-pointer ${
                      isActive
                        ? "bg-amber-50/60 border-amber-300 shadow-xs scale-[1.01]"
                        : "bg-zinc-50/70 border-zinc-100 hover:bg-zinc-100/60"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-bold text-zinc-900">
                        {FEATURE_LABELS[f.featureKey] || f.featureKey}
                        <span className="ml-2 text-[10px] font-mono text-zinc-400">{f.featureKey}</span>
                      </span>
                      <span className="font-black text-amber-700">
                        {formatVnd(f.costVnd)} (${f.costUsd.toFixed(4)})
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-zinc-200/70 overflow-hidden mb-2">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-400 to-amber-600 transition-all duration-300 ease-out"
                        style={{ width: `${Math.max(3, f.sharePct)}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between text-[11px] text-zinc-500">
                      <span>
                        {f.calls} logs • {(f.inputTokens + f.outputTokens + f.thoughtsTokens).toLocaleString("vi-VN")} tok
                        {f.audioTokens > 0 ? ` (Audio: ${f.audioTokens.toLocaleString("vi-VN")})` : ""}
                        {f.durationSecs > 0 ? ` • ${formatDuration(f.durationSecs)}` : ""}
                      </span>
                      <span className="font-bold text-zinc-700">{f.sharePct}%</span>
                    </div>
                    {isActive && (
                      <div className="mt-2 pt-2 border-t border-amber-200/70 text-[11px] font-mono text-amber-950 flex flex-wrap gap-x-3 gap-y-1">
                        <span>In: {f.inputTokens.toLocaleString("vi-VN")}</span>
                        <span>Out: {f.outputTokens.toLocaleString("vi-VN")}</span>
                        {f.thoughtsTokens > 0 && (
                          <span>
                            Think: {f.thoughtsTokens.toLocaleString("vi-VN")} (Out+Think:{" "}
                            {(f.outputTokens + f.thoughtsTokens).toLocaleString("vi-VN")})
                          </span>
                        )}
                        {f.audioTokens > 0 && <span>Audio: {f.audioTokens.toLocaleString("vi-VN")}</span>}
                        {f.durationSecs > 0 && <span>Voice: {formatDuration(f.durationSecs)}</span>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-zinc-200/90 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-extrabold text-zinc-900">
                {isVi ? "Phân bổ theo Model Gemini" : "Cost Breakdown by Model"}
              </h3>
              <p className="text-xs text-zinc-500">
                {isVi ? "Di chuột vào từng model để xem chi tiết cached & reasoning tokens" : "Hover a model for cached & thinking detail"}
              </p>
            </div>
            <BarChart3 className="w-4 h-4 text-zinc-400" />
          </div>

          {(data?.modelBreakdown ?? []).length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-400">
              {isVi ? "Chưa có dữ liệu model" : "No model usage data"}
            </div>
          ) : (
            <div className="space-y-3">
              {(data?.modelBreakdown ?? []).map((m) => {
                const isActive = hoveredModel === m.modelId;
                return (
                  <div
                    key={m.modelId}
                    onMouseEnter={() => setHoveredModel(m.modelId)}
                    onMouseLeave={() => setHoveredModel(null)}
                    className={`p-3.5 rounded-2xl border transition-all duration-150 cursor-pointer ${
                      isActive
                        ? "bg-indigo-50/60 border-indigo-300 shadow-xs scale-[1.01]"
                        : "bg-zinc-50/70 border-zinc-100 hover:bg-zinc-100/60"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-mono font-bold text-zinc-900">{m.modelId}</span>
                      <span className="font-black text-indigo-700">
                        {formatVnd(m.costVnd)} (${m.costUsd.toFixed(4)})
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-zinc-200/70 overflow-hidden mb-2">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-indigo-700 transition-all duration-300 ease-out"
                        style={{ width: `${Math.max(3, m.sharePct)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-500">
                      <span>
                        {m.calls} logs • {m.totalTokens.toLocaleString("vi-VN")} tok
                        {m.thoughtsTokens > 0 ? ` • Think: ${m.thoughtsTokens.toLocaleString("vi-VN")}` : ""}
                        {m.durationSecs > 0 ? ` • ${formatDuration(m.durationSecs)}` : ""}
                      </span>
                      <span className="font-bold text-zinc-700">{m.sharePct}%</span>
                    </div>
                    {isActive && (
                      <div className="mt-2 pt-2 border-t border-indigo-200/70 text-[11px] font-mono text-indigo-950 flex flex-wrap gap-x-3 gap-y-1">
                        <span>Total: {m.totalTokens.toLocaleString("vi-VN")}</span>
                        <span>Cached: {m.cachedTokens.toLocaleString("vi-VN")}</span>
                        {m.audioTokens > 0 && <span>Audio: {m.audioTokens.toLocaleString("vi-VN")}</span>}
                        {m.durationSecs > 0 && <span>Voice: {formatDuration(m.durationSecs)}</span>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Editable DB Pricing Catalog (ai_model_pricing) */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-zinc-200/90 shadow-2xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 id="model-pricing-caption" className="text-sm font-extrabold text-zinc-900">
              {isVi ? "Bảng Đơn giá Cấu hình theo Model (USD / 1 triệu Tokens)" : "Configurable Model Pricing Catalog"}
            </h3>
            <p className="text-xs text-zinc-500">
              {isVi
                ? "Lưu trong bảng ai_model_pricing — Admin cập nhật trực tiếp theo bảng giá Google AI Studio mà không cần sửa code"
                : "Stored in PostgreSQL ai_model_pricing for live SKU rate management"}
            </p>
          </div>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby="model-pricing-caption"
          className="admin-table-wrapper rounded-2xl border border-zinc-200"
        >
          <table className="admin-responsive-table text-left text-xs">
            <caption className="sr-only">
              {isVi ? "Bảng Đơn giá Cấu hình theo Model" : "Configurable Model Pricing Catalog"}
            </caption>
            <thead className="bg-zinc-50 text-[11px] font-bold uppercase tracking-wider text-zinc-500 border-b border-zinc-200">
              <tr>
                <th scope="col" className="px-4 py-3">Model ID</th>
                <th scope="col" className="px-4 py-3">Modality</th>
                <th scope="col" className="px-4 py-3 text-right">Text In / 1M</th>
                <th scope="col" className="px-4 py-3 text-right">Text Out / 1M</th>
                <th scope="col" className="px-4 py-3 text-right">Audio In / 1M</th>
                <th scope="col" className="px-4 py-3 text-right">Audio Out / 1M</th>
                <th scope="col" className="px-4 py-3 text-right">Cache Read / 1M</th>
                <th scope="col" className="px-4 py-3 text-right">{isVi ? "Thao tác" : "Edit"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {(data?.pricingCatalog ?? []).map((p) => (
                <tr key={p.modelId} className="hover:bg-zinc-50/70">
                  <th scope="row" className="px-4 py-3 font-mono font-bold text-zinc-900">
                    <div>{p.modelId}</div>
                    <div className="font-sans text-[11px] font-normal text-zinc-500">{p.displayName}</div>
                  </th>
                  <td data-label="Modality" className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-100 text-zinc-700">
                      {p.modalityType}
                    </span>
                  </td>
                  <td data-label="Text In" className="px-4 py-3 text-right font-mono">
                    {toUsdPer1M(p.inputMicroPer1m)}
                  </td>
                  <td data-label="Text Out" className="px-4 py-3 text-right font-mono">
                    {toUsdPer1M(p.outputMicroPer1m)}
                  </td>
                  <td data-label="Audio In" className="px-4 py-3 text-right font-mono text-amber-700">
                    {toUsdPer1M(p.audioInputMicroPer1m)}
                  </td>
                  <td data-label="Audio Out" className="px-4 py-3 text-right font-mono text-amber-700">
                    {toUsdPer1M(p.audioOutputMicroPer1m)}
                  </td>
                  <td data-label="Cache Read" className="px-4 py-3 text-right font-mono text-emerald-700">
                    {toUsdPer1M(p.cachedInputMicroPer1m)}
                  </td>
                  <td data-label="Edit" className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEditPricing(p)}
                      aria-label={isVi ? `Chỉnh giá ${p.modelId}` : `Edit ${p.modelId}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-[11px] font-bold transition"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{isVi ? "Chỉnh giá" : "Edit"}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Top AI Consumers + Unit Economics Margin Alert */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-zinc-200/90 shadow-2xs">
        <div className="mb-4">
          <h3 id="top-ai-consumers-caption" className="text-sm font-extrabold text-zinc-900">
            {isVi
              ? "Top Người dùng tiêu thụ AI & Cảnh báo Lỗ biên (Paid - AI Cost)"
              : "Top AI Consumers & Unit Economics Margin Alert"}
          </h3>
          <p className="text-xs text-zinc-500">
            {isVi
              ? "Phát hiện tài khoản Free hoặc Pro dùng vượt ngưỡng gây âm biên lợi nhuận"
              : "Detects accounts where AI burn exceeds subscription revenue"}
          </p>
        </div>

        {(data?.topConsumers ?? []).length === 0 ? (
          <div className="py-8 text-center text-xs text-zinc-400">
            {isVi ? "Chưa có user phát sinh chi phí AI" : "No consumer AI logs yet"}
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="top-ai-consumers-caption"
            className="admin-table-wrapper rounded-2xl border border-zinc-200"
          >
            <table className="admin-responsive-table text-left text-xs">
              <caption className="sr-only">
                {isVi ? "Top Người dùng tiêu thụ AI và Cảnh báo Lỗ biên" : "Top AI Consumers"}
              </caption>
              <thead className="bg-zinc-50 text-[11px] font-bold uppercase tracking-wider text-zinc-500 border-b border-zinc-200">
                <tr>
                  <th scope="col" className="px-4 py-3">{isVi ? "Người dùng" : "User"}</th>
                  <th scope="col" className="px-4 py-3">{isVi ? "Gói" : "Plan"}</th>
                  <th scope="col" className="px-4 py-3 text-right">Calls</th>
                  <th scope="col" className="px-4 py-3 text-right">Tokens</th>
                  <th scope="col" className="px-4 py-3 text-right">Audio</th>
                  <th scope="col" className="px-4 py-3 text-right">{isVi ? "Chi phí AI" : "AI Burn"}</th>
                  <th scope="col" className="px-4 py-3 text-right">{isVi ? "Đã thu" : "Paid"}</th>
                  <th scope="col" className="px-4 py-3 text-right">{isVi ? "Biên ròng" : "Net Margin"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {(data?.topConsumers ?? []).map((c) => (
                  <tr key={c.userId} className={c.negativeMargin ? "bg-rose-50/35" : "hover:bg-slate-50/70"}>
                    <th scope="row" className="px-4 py-3 font-semibold text-slate-900">
                      <div className="flex items-center gap-2.5">
                        <AdminUserAvatar src={c.avatarUrl} name={c.fullName} role={c.role} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate max-w-[155px]">{c.fullName}</span>
                            {c.negativeMargin && (
                              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-rose-100 text-rose-700 shrink-0">
                                {isVi ? "LỖ BIÊN" : "LOSS"}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-normal text-slate-500 truncate max-w-[185px]">
                            {c.email}
                          </div>
                        </div>
                      </div>
                    </th>
                    <td data-label={isVi ? "Gói" : "Plan"} className="px-4 py-3 font-mono text-[11px]">
                      {c.currentPlanId || "FREE"}
                    </td>
                    <td data-label="Calls" className="px-4 py-3 text-right font-semibold">
                      {c.calls}
                    </td>
                    <td data-label="Tokens" className="px-4 py-3 text-right">
                      {c.totalTokens.toLocaleString("vi-VN")}
                    </td>
                    <td data-label="Audio" className="px-4 py-3 text-right">
                      {formatDuration(c.durationSecs)}
                    </td>
                    <td data-label={isVi ? "Chi phí AI" : "AI Burn"} className="px-4 py-3 text-right font-bold text-amber-700">
                      {formatVnd(c.aiCostVnd)}
                    </td>
                    <td data-label={isVi ? "Đã thu" : "Paid"} className="px-4 py-3 text-right text-emerald-700 font-semibold">
                      {formatVnd(c.paidVnd)}
                    </td>
                    <td
                      data-label={isVi ? "Biên ròng" : "Net Margin"}
                      className={`px-4 py-3 text-right font-black ${
                        c.negativeMargin ? "text-rose-600" : "text-emerald-700"
                      }`}
                    >
                      {formatVnd(c.netMarginVnd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent AI Usage Logs */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-zinc-200/90 shadow-2xs">
        <div className="mb-4">
          <h3 id="recent-ai-logs-caption" className="text-sm font-extrabold text-zinc-900">
            {isVi ? "Nhật ký gọi Gemini AI gần nhất (30 bản ghi)" : "Recent AI Invocations Log"}
          </h3>
        </div>

        {(data?.recentLogs ?? []).length === 0 ? (
          <div className="py-8 text-center text-xs text-zinc-400">
            {isVi ? "Chưa có log chi tiết trong bảng ai_usage_logs" : "No ai_usage_logs entries"}
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="recent-ai-logs-caption"
            className="admin-table-wrapper rounded-2xl border border-zinc-200"
          >
            <table className="admin-responsive-table text-left text-xs">
              <caption className="sr-only">
                {isVi ? "Nhật ký gọi Gemini AI gần nhất" : "Recent AI Invocations Log"}
              </caption>
              <thead className="bg-zinc-50 text-[11px] font-bold uppercase tracking-wider text-zinc-500 border-b border-zinc-200">
                <tr>
                  <th scope="col" className="px-4 py-3">{isVi ? "Thời gian" : "Time"}</th>
                  <th scope="col" className="px-4 py-3">{isVi ? "Người dùng" : "User"}</th>
                  <th scope="col" className="px-4 py-3">{isVi ? "Tính năng" : "Feature"}</th>
                  <th scope="col" className="px-4 py-3">Model / Nguồn</th>
                  <th scope="col" className="px-4 py-3 text-right">Input / Output (+Think)</th>
                  <th scope="col" className="px-4 py-3 text-right">Audio Tok / Dur</th>
                  <th scope="col" className="px-4 py-3 text-right">{isVi ? "Chi phí" : "Cost"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {(data?.recentLogs ?? []).map((l) => (
                  <tr key={l.id} className="hover:bg-zinc-50/70">
                    <th scope="row" className="px-4 py-3 font-mono text-[11px] text-zinc-600 whitespace-nowrap">
                      {new Date(l.createdAt).toLocaleString("vi-VN")}
                    </th>
                    <td data-label={isVi ? "Người dùng" : "User"} className="px-4 py-3">
                      <div className="font-semibold text-zinc-900 truncate max-w-[160px]">
                        {l.userFullName || (l.userId ? l.userId : isVi ? "Khách / Hệ thống" : "Guest / System")}
                      </div>
                      <div className="text-[11px] text-zinc-500 truncate max-w-[160px]">{l.userEmail || l.sessionRef || "—"}</div>
                    </td>
                    <td data-label={isVi ? "Tính năng" : "Feature"} className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700">
                          {l.featureKey}
                        </span>
                        {(l.callCount ?? 1) > 1 && (
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-zinc-100 text-zinc-600">
                            {isVi ? `gộp ${l.callCount} calls` : `${l.callCount} calls`}
                          </span>
                        )}
                      </div>
                    </td>
                    <td data-label="Model / Source" className="px-4 py-3 font-mono text-[11px] text-zinc-600">
                      <div>{l.modelId}</div>
                      <span
                        className={`inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9px] font-black ${
                          l.tokenSource === "EXACT"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {l.tokenSource}
                      </span>
                    </td>
                    <td data-label="Tokens" className="px-4 py-3 text-right font-mono text-[11px]">
                      <div>
                        <span className="font-semibold text-zinc-900">
                          {l.inputTokens.toLocaleString("vi-VN")}
                        </span>{" "}
                        / {l.outputTokens.toLocaleString("vi-VN")}
                        {l.thoughtsTokens > 0 ? ` (+${l.thoughtsTokens.toLocaleString("vi-VN")})` : ""}
                      </div>
                      {l.thoughtsTokens > 0 && (
                        <div className="text-[10px] text-indigo-600">
                          AI Studio Out: {(l.outputTokens + l.thoughtsTokens).toLocaleString("vi-VN")}
                        </div>
                      )}
                    </td>
                    <td data-label="Audio Tok" className="px-4 py-3 text-right font-mono text-[11px]">
                      {l.audioInputTokens + l.audioOutputTokens > 0 ? (
                        <div>
                          <div>{`${l.audioInputTokens.toLocaleString("vi-VN")} / ${l.audioOutputTokens.toLocaleString("vi-VN")}`}</div>
                          {l.durationSecs > 0 && (
                            <div className="text-[10px] text-zinc-400">{formatDuration(l.durationSecs)}</div>
                          )}
                        </div>
                      ) : l.durationSecs > 0 ? (
                        formatDuration(l.durationSecs)
                      ) : (
                        "—"
                      )}
                    </td>
                    <td data-label={isVi ? "Chi phí" : "Cost"} className="px-4 py-3 text-right font-bold text-amber-700">
                      {formatVnd(l.costVnd)}
                      <div className="text-[10px] font-normal text-zinc-400">${l.costUsd.toFixed(5)}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Native <dialog> for Model Pricing Update */}
      <dialog
        ref={pricingDialogRef}
        aria-labelledby={pricingTitleId}
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={() => setEditingPricing(null)}
        className="m-auto w-[min(94vw,520px)] rounded-3xl border border-zinc-200 bg-white p-0 shadow-2xl"
      >
        <form onSubmit={handleSavePricing} className="p-6 space-y-4 text-xs">
          <div className="flex items-center justify-between pb-3 border-b border-zinc-100">
            <div>
              <h1 id={pricingTitleId} className="text-base font-black text-zinc-900">
                {isVi ? "Cập nhật đơn giá Model AI" : "Update AI Model Pricing"}
              </h1>
              <p className="font-mono text-zinc-500">{editingPricing?.modelId}</p>
            </div>
            <button
              type="button"
              onClick={() => pricingDialogRef.current?.close()}
              aria-label={isVi ? "Đóng hộp thoại giá AI" : "Close pricing dialog"}
              className="p-2 rounded-xl hover:bg-zinc-100 text-zinc-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="font-bold text-zinc-700">Text Input ($ / 1M tok)</span>
              <input
                autoFocus
                type="number"
                step="0.0001"
                min="0"
                required
                value={priceForm.inputUsd}
                onChange={(e) => setPriceForm((s) => ({ ...s, inputUsd: e.target.value }))}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-zinc-200 font-mono"
              />
            </label>
            <label className="block">
              <span className="font-bold text-zinc-700">Text Output ($ / 1M tok)</span>
              <input
                type="number"
                step="0.0001"
                min="0"
                required
                value={priceForm.outputUsd}
                onChange={(e) => setPriceForm((s) => ({ ...s, outputUsd: e.target.value }))}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-zinc-200 font-mono"
              />
            </label>
            <label className="block">
              <span className="font-bold text-zinc-700">Audio Input ($ / 1M tok)</span>
              <input
                type="number"
                step="0.0001"
                min="0"
                required
                value={priceForm.audioInUsd}
                onChange={(e) => setPriceForm((s) => ({ ...s, audioInUsd: e.target.value }))}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-zinc-200 font-mono"
              />
            </label>
            <label className="block">
              <span className="font-bold text-zinc-700">Audio Output ($ / 1M tok)</span>
              <input
                type="number"
                step="0.0001"
                min="0"
                required
                value={priceForm.audioOutUsd}
                onChange={(e) => setPriceForm((s) => ({ ...s, audioOutUsd: e.target.value }))}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-zinc-200 font-mono"
              />
            </label>
            <label className="block col-span-2">
              <span className="font-bold text-zinc-700">Cache Read Input ($ / 1M tok)</span>
              <input
                type="number"
                step="0.0001"
                min="0"
                required
                value={priceForm.cachedUsd}
                onChange={(e) => setPriceForm((s) => ({ ...s, cachedUsd: e.target.value }))}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-zinc-200 font-mono"
              />
            </label>
            <label className="block col-span-2">
              <span className="font-bold text-zinc-700">{isVi ? "Ghi chú" : "Notes"}</span>
              <input
                type="text"
                value={priceForm.notes}
                onChange={(e) => setPriceForm((s) => ({ ...s, notes: e.target.value }))}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-zinc-200"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => pricingDialogRef.current?.close()}
              className="px-4 py-2 rounded-xl text-zinc-600 font-bold hover:bg-zinc-100"
            >
              {isVi ? "Hủy" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={savingPricing}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black disabled:opacity-50"
            >
              {savingPricing ? (isVi ? "Đang lưu..." : "Saving...") : isVi ? "Lưu đơn giá" : "Save Rates"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
