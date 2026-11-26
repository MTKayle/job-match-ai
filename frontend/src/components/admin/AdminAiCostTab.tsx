"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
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
} from "lucide-react";
import {
  AdminAiCostAnalyticsResponse,
  DailyAiCostPoint,
  ModelPricingItem,
  getAdminAiCostsApi,
  updateAdminModelPricingApi,
} from "@/lib/api/adminBilling";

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

const toUsdPer1M = (micro: number) => `$${(micro / 1_000_000).toFixed(2)}`;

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
  AI_ASSISTANT: "Trợ lý Chat AI",
  AI_JD_GEN: "Tạo Mô tả công việc (JD)",
  AI_CV_OPT: "Tối ưu tóm tắt CV",
};

export default function AdminAiCostTab({ isVi, onNotify }: AdminAiCostTabProps) {
  const [days, setDays] = useState<number>(30);
  const [metric, setMetric] = useState<"cost" | "tokens" | "calls">("cost");
  const [data, setData] = useState<AdminAiCostAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const pricingDialogRef = useRef<HTMLDialogElement | null>(null);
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

  const loadData = useCallback(
    async (range: number) => {
      setLoading(true);
      try {
        const res = await getAdminAiCostsApi(range);
        setData(res);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Failed to load AI cost analytics";
        onNotify?.({ type: "error", text: message });
      } finally {
        setLoading(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    loadData(days);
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
  const getMetricValue = (pt: DailyAiCostPoint) => {
    if (metric === "tokens") return pt.inputTokens + pt.outputTokens + pt.thoughtsTokens;
    if (metric === "calls") return pt.calls;
    return pt.costVnd;
  };
  const maxVal = Math.max(1, ...trend.map(getMetricValue));
  const chartHeight = 210;
  const chartWidth = Math.max(640, trend.length * 26);
  const hovered = hoveredIdx !== null && trend[hoveredIdx] ? trend[hoveredIdx] : null;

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
            In: <strong className="text-zinc-800">{(data?.totalInputTokens ?? 0).toLocaleString("vi-VN")}</strong> • Out:{" "}
            <strong className="text-zinc-800">{(data?.totalOutputTokens ?? 0).toLocaleString("vi-VN")}</strong> • Think:{" "}
            <strong className="text-indigo-700">{(data?.totalThoughtsTokens ?? 0).toLocaleString("vi-VN")}</strong>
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
            <span>{isVi ? "LƯỢT GỌI & CẢNH BÁO BIÊN" : "CALLS & MARGIN ALERTS"}</span>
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
            <span className="text-xs font-semibold text-zinc-500">logs</span>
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

      {/* Daily Trend Interactive SVG */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-zinc-200/90 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-extrabold text-zinc-900">
              {isVi ? "Xu hướng tiêu thụ Gemini AI theo ngày" : "Daily AI Consumption Trend"}
            </h3>
            <p className="text-xs text-zinc-500">
              {hovered
                ? `${hovered.date} • ${hovered.calls} logs • ${(hovered.inputTokens + hovered.outputTokens + hovered.thoughtsTokens).toLocaleString("vi-VN")} tokens • $${hovered.costUsd.toFixed(4)} (${formatVnd(hovered.costVnd)})`
                : isVi
                ? "Chuyển đổi chế độ xem giữa Chi phí VNĐ, Tổng Tokens và Số lượt gọi"
                : "Toggle between Cost VND, Token volume, and Request count"}
            </p>
          </div>
          <div className="inline-flex rounded-xl bg-zinc-100 p-1">
            {[
              { id: "cost" as const, label: isVi ? "Chi phí (₫)" : "Cost (₫)" },
              { id: "tokens" as const, label: "Tokens" },
              { id: "calls" as const, label: isVi ? "Lượt gọi" : "Calls" },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMetric(m.id)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                  metric === m.id ? "bg-white text-zinc-900 shadow-2xs" : "text-zinc-500"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto pb-2">
          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight + 34}`}
            className="w-full min-w-[600px] h-60 select-none"
            role="img"
            aria-label={isVi ? "Biểu đồ chi phí và token AI theo ngày" : "Daily AI usage chart"}
          >
            {[0, 0.5, 1].map((ratio) => {
              const y = chartHeight - ratio * (chartHeight - 20);
              return (
                <line key={ratio} x1={0} y1={y} x2={chartWidth} y2={y} stroke="#f4f4f5" strokeWidth="1" />
              );
            })}
            {trend.map((pt, idx) => {
              const slotW = chartWidth / Math.max(1, trend.length);
              const barW = Math.max(6, Math.min(20, slotW * 0.55));
              const cx = idx * slotW + slotW / 2;
              const val = getMetricValue(pt);
              const h = val > 0 ? Math.max(4, (val / maxVal) * (chartHeight - 24)) : 0;
              const color = metric === "cost" ? "#f59e0b" : metric === "tokens" ? "#4f46e5" : "#059669";
              const showLabel =
                trend.length <= 12 || idx === 0 || idx === trend.length - 1 || idx % Math.ceil(trend.length / 8) === 0;
              return (
                <g
                  key={pt.date}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="cursor-pointer"
                >
                  <rect
                    x={idx * slotW}
                    y={0}
                    width={slotW}
                    height={chartHeight + 24}
                    fill={hoveredIdx === idx ? "rgba(244,244,245,0.75)" : "transparent"}
                  />
                  <rect
                    x={cx - barW / 2}
                    y={chartHeight - h}
                    width={barW}
                    height={h}
                    rx={4}
                    fill={color}
                  />
                  {showLabel && (
                    <text x={cx} y={chartHeight + 18} textAnchor="middle" fontSize="10" fill="#71717a">
                      {pt.date.slice(5)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Feature Breakdown + Model Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-zinc-200/90 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-extrabold text-zinc-900">
                {isVi ? "Phân bổ chi phí theo Tính năng (kể cả Upload CV, JD & Embedding)" : "Cost Breakdown by Feature"}
              </h3>
              <p className="text-xs text-zinc-500">
                {isVi ? "Tính năng nào tiêu thụ nhiều token & tiền nhất" : "Token & cost distribution across features"}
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
              {(data?.featureBreakdown ?? []).map((f) => (
                <div key={f.featureKey} className="p-3.5 rounded-2xl bg-zinc-50/70 border border-zinc-100">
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
                      className="h-full rounded-full bg-amber-500"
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
                </div>
              ))}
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
                {isVi ? "Bao gồm Flash-Lite, Live 3.8, Transcribe 3.5 & Embedding-001" : "Breakdown per active Gemini model"}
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
              {(data?.modelBreakdown ?? []).map((m) => (
                <div key={m.modelId} className="p-3.5 rounded-2xl bg-zinc-50/70 border border-zinc-100">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-mono font-bold text-zinc-900">{m.modelId}</span>
                    <span className="font-black text-indigo-700">
                      {formatVnd(m.costVnd)} (${m.costUsd.toFixed(4)})
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-zinc-200/70 overflow-hidden mb-2">
                    <div
                      className="h-full rounded-full bg-indigo-600"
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
                </div>
              ))}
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
            <thead className="bg-zinc-50 text-[11px] font-bold uppercase tracking-wider text-zinc-500 border-b border-zinc-200">
              <tr>
                <th className="px-4 py-3">Model ID</th>
                <th className="px-4 py-3">Modality</th>
                <th className="px-4 py-3 text-right">Text In / 1M</th>
                <th className="px-4 py-3 text-right">Text Out / 1M</th>
                <th className="px-4 py-3 text-right">Audio In / 1M</th>
                <th className="px-4 py-3 text-right">Audio Out / 1M</th>
                <th className="px-4 py-3 text-right">Cache Read / 1M</th>
                <th className="px-4 py-3 text-right">{isVi ? "Thao tác" : "Edit"}</th>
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
              <thead className="bg-zinc-50 text-[11px] font-bold uppercase tracking-wider text-zinc-500 border-b border-zinc-200">
                <tr>
                  <th className="px-4 py-3">{isVi ? "Người dùng" : "User"}</th>
                  <th className="px-4 py-3">{isVi ? "Gói" : "Plan"}</th>
                  <th className="px-4 py-3 text-right">Calls</th>
                  <th className="px-4 py-3 text-right">Tokens</th>
                  <th className="px-4 py-3 text-right">Audio</th>
                  <th className="px-4 py-3 text-right">{isVi ? "Chi phí AI" : "AI Burn"}</th>
                  <th className="px-4 py-3 text-right">{isVi ? "Đã thu" : "Paid"}</th>
                  <th className="px-4 py-3 text-right">{isVi ? "Biên ròng" : "Net Margin"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {(data?.topConsumers ?? []).map((c) => (
                  <tr key={c.userId} className={c.negativeMargin ? "bg-rose-50/35" : "hover:bg-zinc-50/70"}>
                    <th scope="row" className="px-4 py-3 font-semibold text-zinc-900">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate max-w-[180px]">{c.fullName}</span>
                        {c.negativeMargin && (
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-rose-100 text-rose-700">
                            {isVi ? "LỖ BIÊN" : "LOSS"}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-normal text-zinc-500 truncate max-w-[210px]">
                        {c.email}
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
              <thead className="bg-zinc-50 text-[11px] font-bold uppercase tracking-wider text-zinc-500 border-b border-zinc-200">
                <tr>
                  <th className="px-4 py-3">{isVi ? "Thời gian" : "Time"}</th>
                  <th className="px-4 py-3">{isVi ? "Người dùng" : "User"}</th>
                  <th className="px-4 py-3">{isVi ? "Tính năng" : "Feature"}</th>
                  <th className="px-4 py-3">Model / Nguồn</th>
                  <th className="px-4 py-3 text-right">In / Out / Think</th>
                  <th className="px-4 py-3 text-right">Audio Tok</th>
                  <th className="px-4 py-3 text-right">{isVi ? "Chi phí" : "Cost"}</th>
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
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700">
                        {l.featureKey}
                      </span>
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
                      {l.inputTokens.toLocaleString("vi-VN")} / {l.outputTokens.toLocaleString("vi-VN")}
                      {l.thoughtsTokens > 0 ? ` / ${l.thoughtsTokens.toLocaleString("vi-VN")}` : ""}
                    </td>
                    <td data-label="Audio Tok" className="px-4 py-3 text-right font-mono text-[11px]">
                      {l.audioInputTokens + l.audioOutputTokens > 0
                        ? `${l.audioInputTokens} / ${l.audioOutputTokens}`
                        : l.durationSecs > 0
                        ? formatDuration(l.durationSecs)
                        : "—"}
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
        closedby="any"
        onClose={() => setEditingPricing(null)}
        className="m-auto w-[min(94vw,520px)] rounded-3xl border border-zinc-200 bg-white p-0 shadow-2xl"
      >
        <form onSubmit={handleSavePricing} className="p-6 space-y-4 text-xs">
          <div className="flex items-center justify-between pb-3 border-b border-zinc-100">
            <div>
              <h3 className="text-base font-black text-zinc-900">
                {isVi ? "Cập nhật đơn giá Model AI" : "Update AI Model Pricing"}
              </h3>
              <p className="font-mono text-zinc-500">{editingPricing?.modelId}</p>
            </div>
            <button
              type="button"
              onClick={() => pricingDialogRef.current?.close()}
              aria-label={isVi ? "Đóng" : "Close"}
              className="p-2 rounded-xl hover:bg-zinc-100 text-zinc-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="font-bold text-zinc-700">Text Input ($ / 1M tok)</span>
              <input
                type="number"
                step="0.001"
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
                step="0.001"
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
                step="0.001"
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
                step="0.001"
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
                step="0.001"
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
