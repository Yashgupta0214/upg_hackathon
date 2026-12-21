import { Building2, Droplets, Flame, Hospital, Shield, Sun } from "lucide-react";
import { TrustBadge } from "@/components/safe-ui";
import type { DemoResource } from "@/lib/demo-data";

function getResourceIcon(resource: DemoResource) {
  if (resource.kind === "water") return Droplets;
  if (resource.kind === "cooling") return Sun;
  const text = `${resource.area} ${resource.name}`.toLowerCase();
  if (text.includes("hospital")) return Hospital;
  if (text.includes("police")) return Shield;
  if (text.includes("fire")) return Flame;
  return Building2;
}

const availabilityStyles: Record<DemoResource["availability"], string> = {
  Available: "text-emerald-900",
  Limited: "text-amber-950",
  Unavailable: "text-rose-900",
  "Needs recheck": "text-rose-900",
};

export function ResourceRow({ resource }: { resource: DemoResource }) {
  const Icon = getResourceIcon(resource);

  return (
    <li className="-mx-2 flex items-start gap-3 rounded-lg border-b border-border px-2 py-3.5 transition-colors last:border-b-0 hover:bg-muted/40">
      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 text-sm font-semibold leading-snug text-foreground">{resource.name}</h3>
          {resource.distanceKm != null ? (
            <span className="shrink-0 rounded-md border border-border bg-muted/60 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-foreground">
              {resource.distanceKm < 0.1 ? "<0.1" : resource.distanceKm.toFixed(1)} km
            </span>
          ) : null}
        </div>
        <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-muted-foreground">{resource.area}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
          <TrustBadge status={resource.trust} />
          <span className={availabilityStyles[resource.availability]}>{resource.availability}</span>
          <span className="text-muted-foreground">· {resource.lastChecked}</span>
        </div>
      </div>
    </li>
  );
}
