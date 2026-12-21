import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { translations, type Language } from "@/lib/translations";

export function MonitoringChart({ areaLabel, values, language }: { areaLabel: string; values: number[]; language: Language }) {
  const copy = translations[language];
  const width = 720;
  const height = 270;
  const left = 44;
  const right = 16;
  const top = 12;
  const bottom = 38;
  const plotHeight = height - top - bottom;
  const plotWidth = width - left - right;
  const latest = values.at(-1) ?? 0;
  const ceiling = Math.max(100, Math.ceil(Math.max(0, ...values) / 50) * 50);
  const points = values.map((value, index) => ({
    x: left + (values.length === 1 ? plotWidth / 2 : (index * plotWidth) / (values.length - 1)),
    y: top + (1 - value / ceiling) * plotHeight,
    value,
  }));
  const line = points.map(({ x, y }, index) => `${index === 0 ? "M" : "L"}${x},${y}`).join(" ");
  const areaPath = `${line} L${points.at(-1)?.x ?? left},${height - bottom} L${points[0]?.x ?? left},${height - bottom} Z`;
  const titleId = `monitoring-chart-${areaLabel.toLowerCase().replaceAll(" ", "-")}`;
  const tickValues = [ceiling, ceiling / 2, 0];

  return (
    <Card className="rounded-2xl border border-border bg-card py-0 shadow-none">
      <CardHeader className="flex-row items-start justify-between gap-4 px-5 pt-5">
        <div>
          <CardTitle className="text-lg font-semibold tracking-[-0.025em]">{copy.airQualityTrend}</CardTitle>
          <CardDescription className="mt-1">{copy.replaySnapshots}</CardDescription>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-2xl font-semibold tracking-[-0.04em] text-foreground">{latest}</div>
          <div className="text-xs text-muted-foreground">{copy.latestSample}</div>
        </div>
      </CardHeader>
      <CardContent className="px-4 pb-4 pt-2 sm:px-5">
        <svg
          aria-labelledby={`${titleId}-title`}
          className="h-[220px] w-full overflow-visible"
          role="img"
          viewBox={`0 0 ${width} ${height}`}
        >
          <title id={`${titleId}-title`}>{`${areaLabel} air quality replay trend`}</title>
          <desc>Six simulated AQI snapshots. The latest sample is {latest}. This is not live monitoring data.</desc>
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
          {points.map(({ x, y, value }, index) => (
            <g key={`${index}-${value}`}>
              <circle cx={x} cy={y} r={index === points.length - 1 ? 5 : 3} fill="var(--primary)" stroke="var(--card)" strokeWidth="2" />
              <text x={x} y={height - 10} textAnchor="middle" className="fill-muted-foreground" fontSize="12">S{index + 1}</text>
            </g>
          ))}
        </svg>
        <p className="mt-1 text-xs text-muted-foreground">{copy.replaySequence}</p>
      </CardContent>
    </Card>
  );
}
