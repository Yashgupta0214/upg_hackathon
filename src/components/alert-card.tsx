import { Clock3, MapPin, Radio, ArrowUpRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { TrustBadge } from "@/components/safe-ui";
import type { DemoAlert } from "@/lib/demo-data";

export function AlertCard({ alert, onOpen }: { alert: DemoAlert; onOpen: (alert: DemoAlert) => void }) {
  const isUnverified = alert.trust === "unverified";

  return (
    <article className="-mx-2 rounded-lg border-b border-border px-2 py-3.5 transition-colors first:pt-2 last:border-b-0 last:pb-2 hover:bg-muted/35">
      <div className="flex flex-col gap-2">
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
          <h3 className="text-sm font-semibold leading-snug tracking-[-0.01em] text-foreground sm:text-[0.95rem]">
            <button
              className="group inline-flex max-w-full items-center gap-1.5 text-left transition-colors hover:text-primary focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              onClick={() => onOpen(alert)}
              type="button"
            >
              <span>{alert.title}</span>
              <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0 opacity-60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100" />
            </button>
          </h3>
          <p className="mt-1 line-clamp-2 max-w-3xl text-sm leading-5 text-muted-foreground">{alert.detail}</p>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <MapPin aria-hidden="true" className="size-3.5 text-primary/80" />
            {alert.area}
          </span>
          <span className="inline-flex items-center gap-1">
            <Radio aria-hidden="true" className="size-3.5 text-primary/80" />
            {alert.source}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock3 aria-hidden="true" className="size-3.5 text-primary/80" />
            {alert.updatedAt}
          </span>
        </div>
      </div>
    </article>
  );
}
