import { Clock3, MapPin, Radio, ArrowUpRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { TrustBadge } from "@/components/safe-ui";
import type { DemoAlert } from "@/lib/demo-data";

export function AlertCard({ alert, onOpen }: { alert: DemoAlert; onOpen: (alert: DemoAlert) => void }) {
  const isUnverified = alert.trust === "unverified";

  return (
    <article className="border-b border-border py-4 first:pt-0 last:border-b-0 last:pb-0">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className={
              isUnverified
                ? "border-amber-300 bg-amber-50 text-amber-950"
                : "border-border bg-muted text-foreground"
            }
          >
            {alert.label}
          </Badge>
          <TrustBadge status={alert.trust} />
        </div>
        <div>
          <h3 className="text-base font-semibold tracking-[-0.015em] text-foreground">
            <button
              className="group inline-flex max-w-full items-center gap-1.5 text-left hover:text-primary focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              onClick={() => onOpen(alert)}
              type="button"
            >
              {alert.title}<ArrowUpRight aria-hidden="true" className="size-4 shrink-0 opacity-60" />
            </button>
          </h3>
          <p className="mt-1.5 max-w-3xl text-sm leading-6 text-muted-foreground">{alert.detail}</p>
        </div>
      <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <MapPin aria-hidden="true" className="size-3.5 text-primary" />
          {alert.area}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Radio aria-hidden="true" className="size-3.5 text-primary" />
          {alert.source}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Clock3 aria-hidden="true" className="size-3.5 text-primary" />
          {alert.updatedAt}
        </span>
      </div>
      </div>
    </article>
  );
}
