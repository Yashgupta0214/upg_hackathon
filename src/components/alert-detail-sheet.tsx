"use client";

import type { DemoAlert } from "@/lib/demo-data";
import { TrustBadge } from "@/components/safe-ui";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

export function AlertDetailSheet({
  alert,
  onOpenChange,
}: {
  alert: DemoAlert | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet open={alert !== null} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-xl">
        {alert ? (
          <>
            <SheetHeader className="border-b px-5 py-5">
              <div className="mb-2"><TrustBadge status={alert.trust} /></div>
              <SheetTitle className="text-xl leading-7">{alert.title}</SheetTitle>
              <SheetDescription className="max-w-lg leading-6">{alert.detail}</SheetDescription>
            </SheetHeader>
            <div className="space-y-5 overflow-y-auto px-5 py-5">
              <dl className="grid gap-4 sm:grid-cols-2">
                <div><dt className="text-xs font-medium text-muted-foreground">Source</dt><dd className="mt-1 text-sm font-medium">{alert.source}{alert.sourceUrl ? <> · <a href={alert.sourceUrl} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-2">Open source</a></> : null}</dd></div>
                <div><dt className="text-xs font-medium text-muted-foreground">Affected area</dt><dd className="mt-1 text-sm font-medium">{alert.area}</dd></div>
                <div><dt className="text-xs font-medium text-muted-foreground">Issue time</dt><dd className="mt-1 text-sm font-medium">{alert.issuedAt}</dd></div>
                <div><dt className="text-xs font-medium text-muted-foreground">Expiry / review</dt><dd className="mt-1 text-sm font-medium">{alert.expiresAt}</dd></div>
              </dl>
              <section aria-labelledby="alert-guidance-title" className="rounded-2xl border border-border bg-secondary/40 p-4">
                <h3 id="alert-guidance-title" className="text-sm font-semibold">Recommended guidance</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{alert.guidance}</p>
              </section>
              <p className="text-xs leading-5 text-muted-foreground">
                This is a labelled replay fixture. It is not a live alert and Surakshit SOS has not contacted emergency services.
              </p>
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
