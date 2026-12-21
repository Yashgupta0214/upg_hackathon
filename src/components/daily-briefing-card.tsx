import { CloudSun } from "lucide-react";
import type { DemoArea } from "@/lib/demo-data";
import { Card, CardContent } from "@/components/ui/card";

export function DailyBriefingCard({ area, metrics = area.metrics, alertCount = area.alerts.length, title, note }: { area: DemoArea; metrics?: DemoArea["metrics"]; alertCount?: number; title: string; note: string }) {
  const air = metrics.find((metric) => metric.kind === "air");
  const temperature = metrics.find((metric) => metric.kind === "heat");

  return (
    <Card className="mt-5 rounded-2xl border border-border bg-card py-0 shadow-none">
      <CardContent className="flex gap-3 px-4 py-4 sm:gap-4 sm:px-5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
          <CloudSun aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="text-sm font-semibold">{title}</h2>
            <span className="text-xs text-muted-foreground">{note}</span>
          </div>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">{area.introduction}</p>
          <p className="mt-1 text-xs font-medium text-foreground">
            {air?.label}: {air?.value} ({air?.note}) · {temperature?.label}: {temperature?.value} ({temperature?.note}) · {alertCount} alert/report records
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
