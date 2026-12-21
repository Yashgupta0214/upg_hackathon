import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { TrustState } from "@/lib/demo-data";

const trustLabels: Record<TrustState, string> = {
  official: "Official",
  verified: "Verified",
  unverified: "Unverified",
  stale: "Needs recheck",
  demo: "Replay data",
};

const trustStyles: Record<TrustState, string> = {
  official: "border-sky-200 bg-sky-50 text-sky-950",
  verified: "border-emerald-200 bg-emerald-50 text-emerald-950",
  unverified: "border-amber-300 bg-amber-50 text-amber-950",
  stale: "border-rose-200 bg-rose-50 text-rose-950",
  demo: "border-slate-300 bg-slate-100 text-slate-900",
};

const dotStyles: Record<TrustState, string> = {
  official: "bg-sky-700",
  verified: "bg-emerald-700",
  unverified: "bg-amber-700",
  stale: "bg-rose-700",
  demo: "bg-slate-700",
};

export function TrustBadge({ status, label }: { status: TrustState; label?: string }) {
  return (
    <Badge variant="outline" className={cn("gap-1.5 border px-2.5", trustStyles[status])}>
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", dotStyles[status])} />
      {label ?? trustLabels[status]}
    </Badge>
  );
}

export function SectionHeading({
  title,
  description,
  action,
  id,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  id?: string;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h2 id={id} className="text-lg font-semibold tracking-[-0.02em] text-foreground sm:text-xl">
          {title}
        </h2>
        {description ? <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function DemoNotice({ message, label }: { message: string; label: string }) {
  return (
    <div
      role="status"
      className="mx-4 mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-primary/15 bg-secondary/50 px-4 py-3 text-sm text-foreground sm:mx-7 2xl:mx-10"
    >
      <TrustBadge status="demo" label={label} />
      <p className="min-w-0 flex-1 break-words leading-5">
        {message}
      </p>
    </div>
  );
}
