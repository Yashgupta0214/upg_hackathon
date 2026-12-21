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
    <Card className="rounded-2xl border border-border bg-card py-0 shadow-none">
      <CardHeader className="px-5 pt-5">
        <CardTitle className="text-lg font-semibold tracking-[-0.025em]">{copy.resourceReadiness}</CardTitle>
        <CardDescription className="mt-1">{copy.sampleResources}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5 px-5 pb-5 pt-1">
        {readiness.map(({ sourceLabel, key, color }) => {
          const label = copy[key];
          const count = resources.filter((resource) => resource.availability === sourceLabel).length;
          const percent = resources.length ? Math.round((count / resources.length) * 100) : 0;
          return (
            <div key={label}>
              <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                <span className="font-medium text-foreground">{label}</span>
                <span className="text-muted-foreground">{count} of {resources.length}</span>
              </div>
              <div
                aria-label={`${label}: ${count} of ${resources.length} sample resources`}
                aria-valuemax={100}
                aria-valuemin={0}
                aria-valuenow={percent}
                className="h-2.5 overflow-hidden rounded-full bg-muted"
                role="progressbar"
              >
                <div className={`h-full rounded-full ${color}`} style={{ width: `${percent}%` }} />
              </div>
            </div>
          );
        })}
        <p className="border-t border-border pt-4 text-xs leading-5 text-muted-foreground">
          Availability is simulated and should be locally confirmed.
        </p>
      </CardContent>
    </Card>
  );
}
