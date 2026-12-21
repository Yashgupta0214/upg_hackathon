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
    <li className="flex gap-3 border-b border-border py-4 last:border-b-0 last:pb-0">
      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="min-w-0 text-sm font-semibold text-foreground">{resource.name}</h3>
          <TrustBadge status={resource.trust} />
        </div>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{resource.area}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className={availabilityStyles[resource.availability]}>{resource.availability}</span>
          {resource.distanceKm != null ? (
            <span className="font-medium tabular-nums text-foreground">
              {resource.distanceKm < 0.1 ? "<0.1" : resource.distanceKm.toFixed(1)} km away
            </span>
          ) : null}
          <span className="text-muted-foreground">Checked {resource.lastChecked}</span>
        </div>
      </div>
    </li>
  );
}
