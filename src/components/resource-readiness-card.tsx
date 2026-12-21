import type { DemoResource } from "@/lib/demo-data";
import { translations, type Language } from "@/lib/translations";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const readiness = [
  { sourceLabel: "Available", key: "available", color: "bg-emerald-600" },
  { sourceLabel: "Limited", key: "limited", color: "bg-primary" },
  { sourceLabel: "Needs recheck", key: "needsRecheck", color: "bg-amber-600" },
] as const;

export function ResourceReadinessCard({ resources, language }: { resources: DemoResource[]; language: Language }) {
  const copy = translations[language];
  return (
    <Card className="rounded-lg border border-border bg-card py-0 shadow-none">
      <CardHeader className="px-5 pt-5">
        <CardTitle className="text-base font-semibold tracking-[-0.02em] sm:text-lg">{copy.resourceReadiness}</CardTitle>
        <CardDescription className="mt-1">Status breakdown for {resources.length} help {resources.length === 1 ? "location" : "locations"} within 3 km</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 px-5 pb-5 pt-2">
        {readiness.map(({ sourceLabel, key, color }) => {
          const label = copy[key];
          const count = resources.filter((resource) => resource.availability === sourceLabel).length;
          const percent = resources.length ? Math.round((count / resources.length) * 100) : 0;
          return (
            <div key={label}>
              <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                <span className="font-medium text-foreground">{label}</span>
                <span className="tabular-nums text-muted-foreground">{count} / {resources.length}</span>
              </div>
              <div
                aria-label={`${label}: ${count} of ${resources.length} help locations`}
                aria-valuemax={100}
                aria-valuemin={0}
                aria-valuenow={percent}
                className="h-2 overflow-hidden rounded-full bg-muted"
                role="progressbar"
              >
                <div className={`h-full rounded-full transition-all duration-300 ${color}`} style={{ width: `${percent}%` }} />
              </div>
            </div>
          );
        })}
        <p className="border-t border-border pt-3 text-xs leading-5 text-muted-foreground">
          OpenStreetMap entries show live distance; confirm opening hours before travelling.
        </p>
      </CardContent>
    </Card>
  );
}
