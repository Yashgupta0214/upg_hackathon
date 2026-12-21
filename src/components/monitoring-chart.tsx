import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { translations, type Language } from "@/lib/translations";

export type TrendPoint = { label: string; value: number; time?: string };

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
  const width = 720;
  const height = 270;
  const left = 44;
  const right = 16;
  const top = 12;
  const bottom = 38;
  const plotHeight = height - top - bottom;
  const plotWidth = width - left - right;
  const values = rawPoints.map((item) => item.value);
  const latest = values.at(-1) ?? null;
  const ceiling = Math.max(100, Math.ceil(Math.max(0, ...values) / 50) * 50);
  const plotPoints = rawPoints.map((item, index) => ({
    x: left + (rawPoints.length <= 1 ? plotWidth / 2 : (index * plotWidth) / (rawPoints.length - 1)),
    y: top + (1 - item.value / ceiling) * plotHeight,
    value: item.value,
    label: item.label,
  }));
  const line = plotPoints.map(({ x, y }, index) => `${index === 0 ? "M" : "L"}${x},${y}`).join(" ");
  const areaPath = plotPoints.length
    ? `${line} L${plotPoints.at(-1)?.x ?? left},${height - bottom} L${plotPoints[0]?.x ?? left},${height - bottom} Z`
    : "";
  const titleId = `monitoring-chart-${areaLabel.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-")}`;
  const tickValues = [ceiling, ceiling / 2, 0];

  return (
    <Card className="rounded-2xl border border-border bg-card py-0 shadow-none">
      <CardHeader className="flex-row items-start justify-between gap-4 px-5 pt-5">
        <div>
          <CardTitle className="text-lg font-semibold tracking-[-0.025em]">{copy.airQualityTrend}</CardTitle>
          <CardDescription className="mt-1">
            {sourceNote || (rawPoints.length ? "Recent hourly US AQI · Open-Meteo Air Quality" : "Waiting for live air quality data")}
          </CardDescription>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-2xl font-semibold tabular-nums tracking-[-0.04em] text-foreground">{latest ?? "—"}</div>
          <div className="text-xs text-muted-foreground">{latest != null ? "Latest US AQI" : "Unavailable"}</div>
        </div>
      </CardHeader>
      <CardContent className="px-4 pb-4 pt-2 sm:px-5">
        {plotPoints.length ? (
          <>
            <svg
              aria-labelledby={`${titleId}-title`}
              className="h-[220px] w-full overflow-visible"
              role="img"
              viewBox={`0 0 ${width} ${height}`}
            >
              <title id={`${titleId}-title`}>Live hourly air quality trend for {areaLabel}</title>
              <desc>Hourly US AQI readings for {areaLabel}. Latest reading is {latest}.</desc>
              <defs>
                <linearGradient id={`${titleId}-fill`} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.01" />
                </linearGradient>
              </defs>
              {tickValues.map((tick) => {
                const y = top + (1 - tick / ceiling) * plotHeight;
                return (
                  <g key={tick}>
                    <line x1={left} x2={width - right} y1={y} y2={y} stroke="var(--border)" strokeDasharray="4 6" />
                    <text x={left - 10} y={y + 4} textAnchor="end" className="fill-muted-foreground" fontSize="12">{tick}</text>
                  </g>
                );
              })}
              <path d={areaPath} fill={`url(#${titleId}-fill)`} />
              <path d={line} fill="none" stroke="var(--primary)" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" />
              {plotPoints.map(({ x, y, value, label }, index) => (
                <g key={`${index}-${label}-${value}`}>
                  <circle cx={x} cy={y} r={index === plotPoints.length - 1 ? 5 : 3} fill="var(--primary)" stroke="var(--card)" strokeWidth="2" />
                  <text x={x} y={height - 10} textAnchor="middle" className="fill-muted-foreground" fontSize="12">{label}</text>
                </g>
              ))}
            </svg>
            <p className="mt-1 text-xs text-muted-foreground">Live hourly readings from Open-Meteo Air Quality for {areaLabel}.</p>
          </>
        ) : (
          <div className="flex h-[220px] items-center justify-center rounded-xl border border-dashed border-border px-4 text-center text-sm text-muted-foreground">
            Live hourly AQI trend is currently unavailable for {areaLabel}.
          </div>
        )}
      </CardContent>
    </Card>
  );
}
