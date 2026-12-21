import Link from "next/link";
import { headers } from "next/headers";
import { Activity, ArrowLeft, Clock3, Database, Radio } from "lucide-react";
import { actor } from "../../../lib/authorization";
import { sourceHealth } from "../../../lib/source-health";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

const timestamp = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

function time(value: Date | null) {
  return value ? `${timestamp.format(value)} UTC` : "No attempt recorded";
}

export default async function SourceHealthPage() {
  const requestHeaders = await headers();
  const user = await actor(requestHeaders).catch(() => null);
  if (!user || !["admin", "authority"].includes(user.role)) {
    return (
      <main className="mx-auto flex min-h-screen max-w-3xl items-center px-4 py-10 sm:px-6">
        <Card className="w-full rounded-2xl shadow-none">
          <CardContent className="p-6 sm:p-8">
            <div className="flex size-11 items-center justify-center rounded-xl bg-secondary text-primary"><Database aria-hidden="true" className="size-5" /></div>
            <h1 className="mt-5 text-2xl font-semibold tracking-tight">Source health</h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Sign in with an administrator or authority account to view ingestion status.</p>
            <Link href="/admin" className={`${buttonVariants({ variant: "outline" })} mt-5 min-h-11`}><ArrowLeft aria-hidden="true" className="size-4" />Back to operations</Link>
          </CardContent>
        </Card>
      </main>
    );
  }

  let sources: Awaited<ReturnType<typeof sourceHealth>> = [];
  let unavailable = false;
  try {
    sources = await sourceHealth();
  } catch {
    sources = [];
    unavailable = true;
  }

  return (
    <main className="min-h-screen bg-muted/30 px-4 py-5 sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto max-w-6xl">
        <Link href="/admin" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft aria-hidden="true" className="size-4" />Operations overview</Link>
        <header className="mt-5 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">System monitoring</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">Source health</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Review the last ingestion attempts and successful polls for configured information sources.</p>
          </div>
          <Badge variant="outline" className="min-h-8 gap-2 rounded-full bg-background px-3"><Activity aria-hidden="true" className="size-3.5" />Admin view</Badge>
        </header>

        {unavailable ? (
          <Card className="mt-6 rounded-2xl border-amber-200 bg-amber-50/70 shadow-none dark:border-amber-900 dark:bg-amber-950/20">
            <CardContent className="flex gap-3 p-4 sm:p-5"><Radio aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-amber-700 dark:text-amber-300" /><div><h2 className="font-semibold">Source health is temporarily unavailable</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">The monitoring service could not return source records. Try again after the data service is available.</p></div></CardContent>
          </Card>
        ) : sources.length === 0 ? (
          <Card className="mt-6 rounded-2xl shadow-none"><CardContent className="p-6 sm:p-8"><div className="flex size-11 items-center justify-center rounded-xl bg-secondary text-primary"><Database aria-hidden="true" className="size-5" /></div><h2 className="mt-4 text-lg font-semibold">No sources registered</h2><p className="mt-1 text-sm text-muted-foreground">Configure an ingestion source to see poll health here.</p></CardContent></Card>
        ) : (
          <section aria-label="Configured information sources" className="mt-6 grid gap-4 lg:grid-cols-2">
            {sources.map((source) => {
              const status = source.enabled ? source.health_status : "disabled";
              return (
                <Card key={source.id} className="rounded-2xl shadow-none">
                  <CardContent className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0"><h2 className="break-words text-base font-semibold">{source.name}</h2><p className="mt-1 text-xs text-muted-foreground">Source ID · {source.id}</p></div>
                      <Badge variant="outline" className="rounded-full capitalize">{status.replaceAll("_", " ")}</Badge>
                    </div>
                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl bg-muted/50 p-3"><p className="flex items-center gap-2 text-xs font-medium text-muted-foreground"><Clock3 aria-hidden="true" className="size-3.5" />Last attempt</p><p className="mt-2 text-sm font-medium">{time(source.last_attempt_at)}</p></div>
                      <div className="rounded-xl bg-muted/50 p-3"><p className="flex items-center gap-2 text-xs font-medium text-muted-foreground"><Activity aria-hidden="true" className="size-3.5" />Last successful poll</p><p className="mt-2 text-sm font-medium">{time(source.last_success_at)}</p></div>
                    </div>
                    {source.last_error ? <div className="mt-3 rounded-xl border border-destructive/20 bg-destructive/5 p-3"><p className="text-xs font-semibold text-destructive">Latest error</p><p className="mt-1 break-words text-sm leading-6">{source.last_error}</p></div> : null}
                  </CardContent>
                </Card>
              );
            })}
          </section>
        )}
      </div>
    </main>
  );
}
