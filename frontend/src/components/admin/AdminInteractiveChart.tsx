"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { BarChart3, TrendingUp } from "lucide-react";

export type ChartMode = "bar" | "line";

export interface ChartSeriesConfig<T> {
  key: string;
  label: string;
  color: string;
  gradientTo?: string;
  getValue: (item: T) => number;
  formatValue: (value: number, item: T) => string;
  getSubtext?: (item: T) => string | null;
}

interface AdminInteractiveChartProps<T> {
  title: string;
  subtitle?: string;
  emptyText: string;
  data: T[];
  getDateLabel: (item: T) => string;
  series: ChartSeriesConfig<T>[];
  defaultMode?: ChartMode;
  formatYAxis?: (value: number) => string;
  formatTooltipTitle?: (item: T) => string;
  getTooltipFooter?: (item: T) => string | null;
  rightSlot?: React.ReactNode;
  ariaLabel: string;
  isVi: boolean;
  height?: number;
}

/** Smooth cubic Bezier path clamping control points so curves stay within [minY, maxY]. */
function buildSmoothPath(points: { x: number; y: number }[], minY: number, maxY: number): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  const clampY = (val: number) => Math.max(minY, Math.min(maxY, val));
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = clampY(p1.y + (p2.y - p0.y) / 6);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = clampY(p2.y - (p3.y - p1.y) / 6);

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

export default function AdminInteractiveChart<T>({
  title,
  subtitle,
  emptyText,
  data,
  getDateLabel,
  series,
  defaultMode = "bar",
  formatYAxis,
  formatTooltipTitle,
  getTooltipFooter,
  rightSlot,
  ariaLabel,
  isVi,
  height = 230,
}: AdminInteractiveChartProps<T>) {
  const [chartMode, setChartMode] = useState<ChartMode>(defaultMode);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [measuredWidth, setMeasuredWidth] = useState<number>(760);

  const scrollWrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const uid = useId().replace(/:/g, "");

  useEffect(() => {
    const el = scrollWrapperRef.current;
    if (!el) return;

    const updateWidth = () => {
      const next = Math.floor(el.clientWidth);
      if (next > 0) {
        setMeasuredWidth(next);
      }
    };

    updateWidth();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const animSeed = `${chartMode}-${series.map((s) => s.key).join("_")}-${data.length}`;

  const layout = useMemo(() => {
    const padLeft = 58;
    const padRight = 24;
    const padTop = 22;
    const padBottom = 34;
    const minChartWidth = Math.max(480, data.length * 18);
    const width = Math.max(minChartWidth, measuredWidth);
    const plotW = width - padLeft - padRight;
    const plotH = height;
    const baselineY = padTop + plotH;
    const totalH = baselineY + padBottom;

    let rawMax = 0;
    for (const item of data) {
      for (const s of series) {
        const v = s.getValue(item);
        if (v > rawMax) rawMax = v;
      }
    }
    const maxVal = rawMax > 0 ? rawMax * 1.15 : 10;

    const slotW = data.length > 0 ? plotW / data.length : plotW;
    const getCenterX = (idx: number) =>
      data.length === 1 ? padLeft + plotW / 2 : padLeft + idx * slotW + slotW / 2;

    const toY = (val: number) => {
      if (val <= 0) return baselineY;
      return padTop + plotH - (val / maxVal) * plotH;
    };

    return {
      padLeft,
      padRight,
      padTop,
      padBottom,
      width,
      plotW,
      plotH,
      baselineY,
      totalH,
      maxVal,
      slotW,
      getCenterX,
      toY,
    };
  }, [data, series, height, measuredWidth]);

  const seriesPaths = useMemo(() => {
    return series.map((s) => {
      const pts = data.map((item, idx) => {
        const val = Math.max(0, s.getValue(item));
        return {
          x: layout.getCenterX(idx),
          y: layout.toY(val),
          val,
        };
      });
      const linePath = buildSmoothPath(pts, layout.padTop, layout.baselineY);
      const areaPath =
        pts.length > 1
          ? `${linePath} L ${pts[pts.length - 1].x.toFixed(2)} ${layout.baselineY} L ${pts[0].x.toFixed(2)} ${layout.baselineY} Z`
          : "";
      return {
        config: s,
        points: pts,
        linePath,
        areaPath,
      };
    });
  }, [data, series, layout]);

  const activeItem = activeIdx !== null && data[activeIdx] ? data[activeIdx] : null;

  const updatePointerSlot = (clientX: number) => {
    const el = containerRef.current;
    if (!el || data.length === 0) return;
    const rect = el.getBoundingClientRect();
    const relX = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const svgX = (relX / Math.max(1, rect.width)) * layout.width;

    let nearest = 0;
    let bestDist = Infinity;
    for (let i = 0; i < data.length; i++) {
      const dist = Math.abs(svgX - layout.getCenterX(i));
      if (dist < bestDist) {
        bestDist = dist;
        nearest = i;
      }
    }
    setActiveIdx(nearest);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (data.length === 0) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setActiveIdx((prev) => (prev === null ? 0 : Math.min(data.length - 1, prev + 1)));
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setActiveIdx((prev) => (prev === null ? data.length - 1 : Math.max(0, prev - 1)));
    } else if (e.key === "Escape") {
      setActiveIdx(null);
    }
  };

  const defaultYAxisFormat = (v: number) => {
    if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
    if (v >= 1000) return `${Math.round(v / 1000)}k`;
    return String(Math.round(v));
  };

  const tooltipCoords = useMemo(() => {
    if (activeIdx === null || !data[activeIdx]) return null;
    const cx = layout.getCenterX(activeIdx);
    const pointYs = seriesPaths.map((s) => s.points[activeIdx]?.y ?? layout.baselineY);
    const anchorY = pointYs.length > 0 ? Math.min(...pointYs) : layout.baselineY;

    const tooltipW = 248;
    const hasFooter = Boolean(getTooltipFooter && getTooltipFooter(data[activeIdx]));
    const tooltipH = 74 + series.length * 36 + (hasFooter ? 34 : 0);
    const gap = 14;

    const placeLeft = cx + gap + tooltipW > layout.width - 8;
    const left = placeLeft
      ? Math.max(8, cx - tooltipW - gap)
      : Math.min(layout.width - tooltipW - 8, cx + gap);

    const idealTop = anchorY - tooltipH * 0.42;
    const top = Math.max(8, Math.min(layout.totalH - tooltipH - 8, idealTop));

    return { left, top, width: tooltipW };
  }, [activeIdx, data, layout, seriesPaths, series.length, getTooltipFooter]);

  return (
    <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {subtitle ||
              (isVi
                ? "Di chuột hoặc dùng phím mũi tên để xem chi tiết chỉ số từng ngày"
                : "Hover or use arrow keys to inspect daily metrics")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {rightSlot}

          {/* Bar / Line Switcher */}
          <div
            role="group"
            aria-label={isVi ? "Chọn kiểu biểu đồ" : "Select chart type"}
            className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200/70"
          >
            <button
              type="button"
              onClick={() => setChartMode("bar")}
              aria-pressed={chartMode === "bar"}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all duration-150 cursor-pointer whitespace-nowrap active:scale-95 ${
                chartMode === "bar"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{isVi ? "Cột" : "Bar"}</span>
            </button>
            <button
              type="button"
              onClick={() => setChartMode("line")}
              aria-pressed={chartMode === "line"}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all duration-150 cursor-pointer whitespace-nowrap active:scale-95 ${
                chartMode === "line"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>{isVi ? "Đường" : "Line"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Series Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 min-h-[24px]">
        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5 text-slate-700">
              <span
                className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
                style={{ backgroundColor: s.color }}
              />
              <span>{s.label}</span>
            </span>
          ))}
        </div>

        {activeItem && (
          <div className="text-[11px] font-mono tabular-nums text-slate-600 bg-slate-50 border border-slate-200/80 px-2.5 py-0.5 rounded-full">
            {getDateLabel(activeItem)}:{" "}
            {series
              .map((s) => `${s.label}: ${s.formatValue(s.getValue(activeItem), activeItem)}`)
              .join(" • ")}
          </div>
        )}
      </div>

      {data.length === 0 ? (
        <div className="h-56 flex items-center justify-center text-xs text-slate-400">
          {emptyText}
        </div>
      ) : (
        <div ref={scrollWrapperRef} className="overflow-x-auto pb-1">
          <div
            ref={containerRef}
            tabIndex={0}
            role="region"
            aria-label={ariaLabel}
            onKeyDown={handleKeyDown}
            onPointerMove={(e) => updatePointerSlot(e.clientX)}
            onPointerLeave={() => setActiveIdx(null)}
            onBlur={() => setActiveIdx(null)}
            style={{ width: `${layout.width}px`, height: `${layout.totalH}px` }}
            className="relative rounded-xl focus-visible:outline-2 focus-visible:outline-emerald-600 focus-visible:outline-offset-2 select-none"
          >
            <svg
              key={animSeed}
              width={layout.width}
              height={layout.totalH}
              viewBox={`0 0 ${layout.width} ${layout.totalH}`}
              className="block overflow-visible"
              role="img"
              aria-label={ariaLabel}
            >
              <defs>
                {series.map((s) => (
                  <React.Fragment key={s.key}>
                    <linearGradient id={`bar-grad-${uid}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={s.color} stopOpacity="1" />
                      <stop offset="100%" stopColor={s.gradientTo || s.color} stopOpacity="0.82" />
                    </linearGradient>
                    <linearGradient id={`area-grad-${uid}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={s.color} stopOpacity="0.22" />
                      <stop offset="100%" stopColor={s.color} stopOpacity="0.01" />
                    </linearGradient>
                  </React.Fragment>
                ))}
              </defs>

              {/* Horizontal Grid Lines & Y-Axis Labels */}
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = layout.padTop + layout.plotH * (1 - ratio);
                const labelVal = layout.maxVal * ratio;
                return (
                  <g key={ratio}>
                    <line
                      x1={layout.padLeft}
                      y1={y}
                      x2={layout.width - layout.padRight}
                      y2={y}
                      stroke={ratio === 0 ? "#cbd5e1" : "#f1f5f9"}
                      strokeDasharray={ratio === 0 ? undefined : "4 4"}
                      strokeWidth="1"
                    />
                    <text
                      x={layout.padLeft - 10}
                      y={y + 3.5}
                      textAnchor="end"
                      fontSize="11"
                      fill="#94a3b8"
                      fontWeight="600"
                    >
                      {(formatYAxis || defaultYAxisFormat)(labelVal)}
                    </text>
                  </g>
                );
              })}

              {/* Hover Column Highlight & Vertical Crosshair */}
              {activeIdx !== null && data[activeIdx] && (
                <g pointerEvents="none">
                  <rect
                    x={layout.getCenterX(activeIdx) - layout.slotW / 2}
                    y={layout.padTop}
                    width={layout.slotW}
                    height={layout.plotH}
                    rx={6}
                    fill="rgba(241, 245, 249, 0.85)"
                  />
                  <line
                    x1={layout.getCenterX(activeIdx)}
                    y1={layout.padTop}
                    x2={layout.getCenterX(activeIdx)}
                    y2={layout.baselineY}
                    stroke="#64748b"
                    strokeWidth="1.25"
                    strokeDasharray="4 4"
                  />
                </g>
              )}

              {/* BAR MODE */}
              {chartMode === "bar" &&
                data.map((pt, idx) => {
                  const cx = layout.getCenterX(idx);
                  const count = Math.max(1, series.length);
                  const groupGap = count > 1 ? 3 : 0;
                  const maxSingleW = count > 1 ? 16 : 26;
                  const barW = Math.max(
                    5,
                    Math.min(maxSingleW, (layout.slotW * 0.68 - groupGap * (count - 1)) / count)
                  );
                  const groupW = barW * count + groupGap * (count - 1);
                  const startX = cx - groupW / 2;
                  const isHovered = activeIdx === idx;
                  const isDimmed = activeIdx !== null && activeIdx !== idx;

                  return (
                    <g
                      key={getDateLabel(pt)}
                      style={{
                        opacity: isDimmed ? 0.45 : 1,
                        transition: "opacity 150ms ease-out",
                      }}
                    >
                      {series.map((s, sIdx) => {
                        const rawVal = Math.max(0, s.getValue(pt));
                        const y = layout.toY(rawVal);
                        const rawH = layout.baselineY - y;
                        const barH = rawVal > 0 ? Math.max(4, rawH) : 0;
                        const barY = layout.baselineY - barH;
                        const bx = startX + sIdx * (barW + groupGap);

                        return (
                          <rect
                            key={s.key}
                            x={bx}
                            y={barY}
                            width={barW}
                            height={barH}
                            rx={Math.min(4, barW / 2)}
                            fill={`url(#bar-grad-${uid}-${s.key})`}
                            className="admin-chart-bar"
                            style={{
                              animationDelay: `${Math.min(idx * 16, 200)}ms`,
                              filter: isHovered ? "brightness(1.06)" : undefined,
                            }}
                          />
                        );
                      })}
                    </g>
                  );
                })}

              {/* LINE + AREA MODE */}
              {chartMode === "line" && (
                <g>
                  {seriesPaths.map(({ config, points, linePath, areaPath }) => (
                    <g key={config.key}>
                      {areaPath && (
                        <path
                          d={areaPath}
                          fill={`url(#area-grad-${uid}-${config.key})`}
                          className="admin-chart-area"
                        />
                      )}
                      {points.length > 1 && (
                        <path
                          d={linePath}
                          fill="none"
                          stroke={config.color}
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="admin-chart-line"
                        />
                      )}
                      {points.map((pt, idx) => {
                        const isHovered = activeIdx === idx;
                        const showStaticDot = points.length <= 14 || pt.val > 0;
                        if (!isHovered && !showStaticDot) return null;
                        return (
                          <g key={`${config.key}-${idx}`}>
                            {isHovered && (
                              <circle
                                cx={pt.x}
                                cy={pt.y}
                                r={10}
                                fill={config.color}
                                fillOpacity={0.2}
                              />
                            )}
                            <circle
                              cx={pt.x}
                              cy={pt.y}
                              r={isHovered ? 5 : 3}
                              fill={isHovered ? config.color : "#ffffff"}
                              stroke={config.color}
                              strokeWidth={isHovered ? 2.5 : 2}
                            />
                          </g>
                        );
                      })}
                    </g>
                  ))}
                </g>
              )}

              {/* X-Axis Date Labels */}
              {data.map((pt, idx) => {
                const stride = Math.max(1, Math.ceil(data.length / 9));
                const isLast = idx === data.length - 1;
                const tooCloseToLast =
                  data.length > 12 && !isLast && data.length - 1 - idx < Math.max(2, Math.floor(stride / 2));
                const showRegular =
                  data.length <= 12 ||
                  idx === 0 ||
                  isLast ||
                  (!tooCloseToLast && idx % stride === 0);
                const isHovered = activeIdx === idx;
                const tooCloseToHovered =
                  activeIdx !== null &&
                  !isHovered &&
                  data.length > 12 &&
                  Math.abs(activeIdx - idx) === 1;
                if ((!showRegular || tooCloseToHovered) && !isHovered) return null;
                return (
                  <text
                    key={`x-${getDateLabel(pt)}`}
                    x={layout.getCenterX(idx)}
                    y={layout.baselineY + 20}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight={isHovered ? "700" : "500"}
                    fill={isHovered ? "#0f172a" : "#64748b"}
                  >
                    {getDateLabel(pt).slice(5)}
                  </text>
                );
              })}
            </svg>

            {/* Pixel-anchored Interactive Glass Tooltip */}
            {activeItem && tooltipCoords && (
              <div
                role="tooltip"
                className="pointer-events-none absolute z-20 rounded-xl bg-slate-950/95 text-white px-3.5 py-2.5 shadow-2xl border border-slate-800 backdrop-blur-md transition-[left,top] duration-100 ease-out"
                style={{
                  left: `${tooltipCoords.left}px`,
                  top: `${tooltipCoords.top}px`,
                  width: `${tooltipCoords.width}px`,
                }}
              >
                <div className="text-[11px] font-bold text-slate-300 border-b border-slate-800 pb-1.5 mb-2 flex items-center justify-between gap-2">
                  <span>{formatTooltipTitle ? formatTooltipTitle(activeItem) : getDateLabel(activeItem)}</span>
                  <span className="text-[10px] font-mono text-slate-400">
                    {chartMode === "line" ? "LINE" : "BAR"}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {series.map((s) => {
                    const val = s.getValue(activeItem);
                    const sub = s.getSubtext?.(activeItem);
                    return (
                      <div key={s.key} className="flex items-start justify-between gap-3 text-xs">
                        <div className="flex items-center gap-1.5 text-slate-300 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: s.color }}
                          />
                          <span className="truncate">{s.label}</span>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono font-bold tabular-nums text-white">
                            {s.formatValue(val, activeItem)}
                          </div>
                          {sub && <div className="text-[10px] text-slate-400">{sub}</div>}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {getTooltipFooter && getTooltipFooter(activeItem) && (
                  <div className="mt-2 pt-1.5 border-t border-slate-800 text-[10px] font-semibold text-slate-300">
                    {getTooltipFooter(activeItem)}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
