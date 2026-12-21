"use client";

import { useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { translations, type Language } from "@/lib/translations";

export type TrendPoint = { label: string; value: number; time?: string };

const AQI_ALERT_THRESHOLD = 250;

function getAqiMeta(aqi: number): {
  band: string;
  tip: string;
  badgeClass: string;
  dotColor: string;
} {
  if (aqi <= 50) {
    return {
      band: "Good",
      tip: "Air quality is satisfactory. Normal outdoor activity is safe.",
      badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
      dotColor: "#059669",
    };
  }
  if (aqi <= 100) {
    return {
      band: "Moderate",
      tip: "Acceptable air quality. Sensitive individuals should watch for symptoms.",
      badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
      dotColor: "#d97706",
    };
  }
  if (aqi <= 150) {
    return {
      band: "Sensitive",
      tip: "Reduce prolonged outdoor exertion if you have asthma or heart issues.",
      badgeClass: "border-orange-200 bg-orange-50 text-orange-800",
      dotColor: "#ea580c",
    };
  }
  if (aqi <= 200) {
    return {
      band: "Unhealthy",
      tip: "Limit heavy outdoor exercise. Consider a mask near traffic or smoke.",
      badgeClass: "border-red-200 bg-red-50 text-red-800",
      dotColor: "#dc2626",
    };
  }
  if (aqi <= 300) {
    return {
      band: "Very unhealthy",
      tip: "Stay indoors with windows closed. Wear an N95 mask if going outside.",
      badgeClass: "border-rose-300 bg-rose-100 text-rose-900",
      dotColor: "#be123c",
    };
  }
  return {
    band: "Hazardous",
    tip: "Avoid all outdoor exposure. Call 112 for severe breathing difficulty.",
    badgeClass: "border-red-400 bg-red-700 text-white",
    dotColor: "#991b1b",
  };
}

export function MonitoringChart({
  areaLabel,
  points: rawPoints,
  language,
  sourceNote,
}: {
  areaLabel: string;
  points: TrendPoint[];
  language: Language;
  sourceNote?: string;
}) {
  const copy = translations[language];
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [pinnedIndex, setPinnedIndex] = useState<number | null>(null);
  const [showThreshold, setShowThreshold] = useState<boolean>(false);

  const width = 720;
  const height = 270;
  const left = 44;
  const right = 20;
  const top = 18;
  const bottom = 38;
  const plotHeight = height - top - bottom;
  const plotWidth = width - left - right;

  const stats = useMemo(() => {
    if (!rawPoints.length) return null;
    const values = rawPoints.map((p) => p.value);
    let minIdx = 0;
    let maxIdx = 0;
    let sum = 0;
    for (let i = 0; i < values.length; i++) {
      sum += values[i];
      if (values[i] < values[minIdx]) minIdx = i;
      if (values[i] > values[maxIdx]) maxIdx = i;
    }
    return {
      minIdx,
      maxIdx,
      min: values[minIdx],
      max: values[maxIdx],
      avg: Math.round(sum / values.length),
      latest: values[values.length - 1],
      windowDelta: values[values.length - 1] - values[0],
    };
  }, [rawPoints]);

  const effectiveShowThreshold = showThreshold || (stats != null && stats.max >= 200);
  const maxVal = stats ? stats.max : 0;
  const ceiling = Math.max(
    100,
    effectiveShowThreshold ? 300 : 100,
    Math.ceil(maxVal / 50) * 50 + (maxVal % 50 === 0 && maxVal >= 100 ? 50 : 0),
  );

  const plotPoints = useMemo(
    () =>
      rawPoints.map((item, index) => ({
        x: left + (rawPoints.length <= 1 ? plotWidth / 2 : (index * plotWidth) / (rawPoints.length - 1)),
        y: top + (1 - item.value / ceiling) * plotHeight,
        value: item.value,
        label: item.label,
        time: item.time,
      })),
    [rawPoints, ceiling, plotHeight, plotWidth],
  );

  const line = plotPoints.map(({ x, y }, index) => `${index === 0 ? "M" : "L"}${x},${y}`).join(" ");
  const areaPath = plotPoints.length
    ? `${line} L${plotPoints.at(-1)?.x ?? left},${height - bottom} L${plotPoints[0]?.x ?? left},${height - bottom} Z`
    : "";
  const titleId = `monitoring-chart-${areaLabel.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-")}`;
  const tickValues = [ceiling, Math.round(ceiling / 2), 0];
  const thresholdY = top + (1 - AQI_ALERT_THRESHOLD / ceiling) * plotHeight;

  const lastIndex = Math.max(0, plotPoints.length - 1);
  const validPinned = pinnedIndex != null && pinnedIndex >= 0 && pinnedIndex < plotPoints.length ? pinnedIndex : null;
  const validHovered = hoveredIndex != null && hoveredIndex >= 0 && hoveredIndex < plotPoints.length ? hoveredIndex : null;
  const activeIndex = validHovered ?? validPinned ?? lastIndex;
  const activePoint = plotPoints[activeIndex] ?? null;
  const prevPoint = activeIndex > 0 ? plotPoints[activeIndex - 1] : null;
  const stepDelta = activePoint && prevPoint ? activePoint.value - prevPoint.value : 0;
  const activeMeta = activePoint ? getAqiMeta(activePoint.value) : null;
  const isInteractiveFocus = validHovered !== null || validPinned !== null;

  function pickIndexFromPointer(event: PointerEvent<SVGSVGElement>): number | null {
    if (!plotPoints.length) return null;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width) return null;
    const svgX = ((event.clientX - rect.left) / rect.width) * width;
    let closest = 0;
    let bestDist = Infinity;
    for (let i = 0; i < plotPoints.length; i++) {
      const dist = Math.abs(plotPoints[i].x - svgX);
      if (dist < bestDist) {
        bestDist = dist;
        closest = i;
      }
    }
    return closest;
  }

  function handlePointerMove(event: PointerEvent<SVGSVGElement>) {
    const idx = pickIndexFromPointer(event);
    if (idx !== null) setHoveredIndex(idx);
  }

  function handlePointerDown(event: PointerEvent<SVGSVGElement>) {
    const idx = pickIndexFromPointer(event);
    if (idx === null) return;
    setPinnedIndex((current) => (current === idx ? null : idx));
    setHoveredIndex(idx);
  }

  function handleKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (!plotPoints.length) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      setPinnedIndex((current) => Math.max(0, (current ?? lastIndex) - 1));
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      setPinnedIndex((current) => Math.min(lastIndex, (current ?? lastIndex) + 1));
    } else if (event.key === "Escape") {
      setPinnedIndex(null);
      setHoveredIndex(null);
    }
  }

  const tooltipLeftPct = activePoint ? (activePoint.x / width) * 100 : 50;
  const tooltipAlignClass =
    tooltipLeftPct < 24
      ? "left-2 sm:left-4"
      : tooltipLeftPct > 76
        ? "right-2 sm:right-4"
        : "-translate-x-1/2";
  const tooltipStyle =
    tooltipLeftPct >= 24 && tooltipLeftPct <= 76 ? { left: `${tooltipLeftPct}%` } : undefined;

  return (
    <Card className="rounded-lg border border-border bg-card py-0 shadow-none">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 px-5 pt-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-lg font-semibold tracking-[-0.025em]">{copy.airQualityTrend}</CardTitle>
            {activeMeta ? (
              <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${activeMeta.badgeClass}`}>
                {activeMeta.band}
              </span>
            ) : null}
          </div>
          <CardDescription className="mt-1">
            {sourceNote || (rawPoints.length ? "Recent hourly US AQI · Open-Meteo Air Quality" : "Waiting for live air quality data")}
          </CardDescription>
        </div>
        <div className="shrink-0 text-right">
          <div className="flex items-baseline justify-end gap-1.5">
            <span className="text-2xl font-semibold tabular-nums tracking-[-0.04em] text-foreground">
              {activePoint?.value ?? "—"}
            </span>
            {prevPoint && activePoint ? (
              <span
                className={`text-xs font-semibold tabular-nums ${
                  stepDelta > 0 ? "text-destructive" : stepDelta < 0 ? "text-emerald-700" : "text-muted-foreground"
                }`}
              >
                {stepDelta > 0 ? `+${stepDelta}` : stepDelta === 0 ? "0" : stepDelta}
              </span>
            ) : null}
          </div>
          <div className="flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
            <span>
              {activePoint
                ? isInteractiveFocus
                  ? `At ${activePoint.label}`
                  : "Latest US AQI"
                : "Unavailable"}
            </span>
            {validPinned !== null ? (
              <button
                type="button"
                onClick={() => setPinnedIndex(null)}
                className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline"
                aria-label="Reset to latest reading"
              >
                <RotateCcw aria-hidden="true" className="size-3" />
                Reset
              </button>
            ) : null}
          </div>
        </div>
      </CardHeader>

      <CardContent className="px-4 pb-4 pt-2 sm:px-5">
        {plotPoints.length && stats ? (
          <>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setPinnedIndex((c) => (c === stats.minIdx ? null : stats.minIdx))}
                  className={`rounded-md border px-2 py-1 font-medium transition-colors ${
                    validPinned === stats.minIdx
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  Low <span className="tabular-nums text-foreground">{stats.min}</span>
                </button>
                <span className="rounded-md border border-border bg-muted/20 px-2 py-1 font-medium text-muted-foreground">
                  Avg <span className="tabular-nums text-foreground">{stats.avg}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setPinnedIndex((c) => (c === stats.maxIdx ? null : stats.maxIdx))}
                  className={`rounded-md border px-2 py-1 font-medium transition-colors ${
                    validPinned === stats.maxIdx
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  Peak <span className="tabular-nums text-foreground">{stats.max}</span>
                </button>
              </div>
              <button
                type="button"
                aria-pressed={effectiveShowThreshold}
                disabled={stats.max >= 200}
                onClick={() => setShowThreshold((current) => !current)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  effectiveShowThreshold
                    ? "border-destructive/40 bg-destructive/10 text-destructive"
                    : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                } disabled:cursor-default disabled:opacity-90`}
              >
                <AlertTriangle aria-hidden="true" className="size-3.5" />
                <span>250 Alert Line</span>
              </button>
            </div>

            <div className="relative select-none">
              {isInteractiveFocus && activePoint && activeMeta ? (
                <div
                  role="status"
                  aria-live="polite"
                  style={tooltipStyle}
                  className={`pointer-events-none absolute top-0 z-10 w-52 max-w-[85%] rounded-lg border border-border bg-popover/95 px-3 py-2 text-xs shadow-md backdrop-blur-sm transition-all duration-100 ${tooltipAlignClass}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{activePoint.label}</span>
                    <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${activeMeta.badgeClass}`}>
                      {activeMeta.band}
                    </span>
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-base font-bold tabular-nums text-foreground">US AQI {activePoint.value}</span>
                    {prevPoint ? (
                      <span className={`font-medium tabular-nums ${stepDelta > 0 ? "text-destructive" : stepDelta < 0 ? "text-emerald-700" : "text-muted-foreground"}`}>
                        {stepDelta > 0 ? `↑ +${stepDelta}` : stepDelta < 0 ? `↓ ${stepDelta}` : "→ steady"}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 leading-snug text-muted-foreground">{activeMeta.tip}</p>
                </div>
              ) : null}

              <svg
                aria-labelledby={`${titleId}-title`}
                className="h-[220px] w-full cursor-crosshair touch-none overflow-visible focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                onKeyDown={handleKeyDown}
                onPointerDown={handlePointerDown}
                onPointerLeave={() => setHoveredIndex(null)}
                onPointerMove={handlePointerMove}
                role="img"
                tabIndex={0}
                viewBox={`0 0 ${width} ${height}`}
              >
                <title id={`${titleId}-title`}>Live hourly air quality trend for {areaLabel}</title>
                <desc>
                  Interactive hourly US AQI chart for {areaLabel}. Hover, tap, or use left and right arrow keys to inspect each reading. Latest reading is {stats.latest}.
                </desc>
                <defs>
                  <linearGradient id={`${titleId}-fill`} x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.01" />
                  </linearGradient>
                </defs>
                {tickValues.map((tick) => {
                  const y = top + (1 - tick / ceiling) * plotHeight;
                  return (
                    <g key={tick}>
                      <line x1={left} x2={width - right} y1={y} y2={y} stroke="var(--border)" strokeDasharray="4 6" />
                      <text x={left - 10} y={y + 4} textAnchor="end" className="fill-muted-foreground" fontSize="12">
                        {tick}
                      </text>
                    </g>
                  );
                })}
                {effectiveShowThreshold && AQI_ALERT_THRESHOLD <= ceiling ? (
                  <g>
                    <line
                      x1={left}
                      x2={width - right}
                      y1={thresholdY}
                      y2={thresholdY}
                      stroke="var(--destructive)"
                      strokeDasharray="6 4"
                      strokeWidth="1.5"
                    />
                    <text
                      x={width - right}
                      y={thresholdY - 6}
                      textAnchor="end"
                      className="fill-destructive"
                      fontSize="11"
                      fontWeight="600"
                    >
                      Auto-alert threshold · 250
                    </text>
                  </g>
                ) : null}

                <path d={areaPath} fill={`url(#${titleId}-fill)`} />
                <path d={line} fill="none" stroke="var(--primary)" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" />

                {activePoint ? (
                  <line
                    x1={activePoint.x}
                    x2={activePoint.x}
                    y1={top}
                    y2={height - bottom}
                    stroke={activeMeta?.dotColor ?? "var(--primary)"}
                    strokeDasharray="3 4"
                    strokeOpacity={isInteractiveFocus ? 0.85 : 0}
                    strokeWidth="1.5"
                  />
                ) : null}

                {plotPoints.map(({ x, y, value, label }, index) => {
                  const isActive = index === activeIndex;
                  const meta = getAqiMeta(value);
                  return (
                    <g key={`${index}-${label}-${value}`}>
                      {isActive ? (
                        <circle
                          cx={x}
                          cy={y}
                          r={10}
                          fill={meta.dotColor}
                          fillOpacity={isInteractiveFocus ? 0.2 : 0.12}
                        />
                      ) : null}
                      <circle
                        cx={x}
                        cy={y}
                        r={isActive ? 6 : 3.5}
                        fill={isActive ? meta.dotColor : "var(--primary)"}
                        stroke="var(--card)"
                        strokeWidth="2"
                      />
                      <text
                        x={x}
                        y={height - 10}
                        textAnchor="middle"
                        className={isActive ? "fill-foreground font-semibold" : "fill-muted-foreground"}
                        fontSize="12"
                      >
                        {label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>Live hourly readings from Open-Meteo Air Quality for {areaLabel}.</span>
              <span>Hover, tap, or use ←/→ keys to inspect hours.</span>
            </div>
          </>
        ) : (
          <div className="flex h-[220px] items-center justify-center rounded-lg border border-dashed border-border px-4 text-center text-sm text-muted-foreground">
            Live hourly AQI trend is currently unavailable for {areaLabel}.
          </div>
        )}
      </CardContent>
    </Card>
  );
}
