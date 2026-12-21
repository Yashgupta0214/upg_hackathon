"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getQueuedReports, syncQueuedReports, type QueuedReport } from "@/lib/offline-queue";

export function ReportStatus() {
  const [reports, setReports] = useState<QueuedReport[]>([]);
  const [error, setError] = useState("");
  const [syncing, setSyncing] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setReports(await getQueuedReports());
      setError("");
    } catch {
      setError("This browser could not read the local report queue.");
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const savedReports = await getQueuedReports();
        if (mounted) {
          setReports(savedReports);
          setError("");
        }
      } catch {
        if (mounted) setError("This browser could not read the local report queue.");
      }
    };
    void load();
    window.addEventListener("online", load);
    return () => {
      mounted = false;
      window.removeEventListener("online", load);
    };
  }, []);

  async function retrySync() {
    setSyncing(true);
    try {
      await syncQueuedReports();
      await refresh();
    } catch {
      setError("Queued reports could not be sent. They are still saved on this device.");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <main className="mx-auto min-h-svh w-full max-w-5xl px-4 py-6 sm:px-7 sm:py-10">
      <Link href="/" className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft aria-hidden="true" className="size-4" />Back to dashboard</Link>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">SafeSOS · resident view</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-[-0.04em]">My report status</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Report records are stored in this browser. A record stays queued until the report API confirms receipt.</p>
        </div>
        <Button variant="outline" onClick={retrySync} disabled={syncing}>
          <RefreshCw aria-hidden="true" className={`size-4 ${syncing ? "animate-spin" : ""}`} />
          Retry queued reports
        </Button>
      </div>

      {error ? <p role="alert" className="mt-5 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</p> : null}
      <div className="mt-6 space-y-3">
        {reports.length ? reports.slice().reverse().map((report) => (
          <Card key={report.clientSubmissionId} className="rounded-2xl border border-border bg-card py-0 shadow-none">
            <CardContent className="flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold">{report.category.replaceAll("_", " ")}</h2>
                  <Badge variant="outline" className={report.status === "submitted" ? "border-emerald-200 bg-emerald-50 text-emerald-950" : "border-amber-300 bg-amber-50 text-amber-950"}>
                    {report.status === "submitted" ? "Submitted · awaiting review" : "Queued · not verified"}
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{report.location} · observed {new Date(report.observedAt).toLocaleString()}</p>
                <p className="mt-3 text-sm leading-6">{report.description}</p>
                <p className="mt-3 break-all text-xs text-muted-foreground">ID: {report.serverReportId ?? report.clientSubmissionId}</p>
              </div>
              <time className="shrink-0 text-xs text-muted-foreground" dateTime={report.createdAt}>Saved {new Date(report.createdAt).toLocaleString()}</time>
            </CardContent>
          </Card>
        )) : (
          <Card className="rounded-2xl border border-dashed bg-card py-0 shadow-none">
            <CardContent className="px-5 py-10 text-center">
              <h2 className="font-semibold">No reports saved on this device</h2>
              <p className="mt-2 text-sm text-muted-foreground">Use “Report condition” on the dashboard to save a sample report.</p>
            </CardContent>
          </Card>
        )}
      </div>
    </main>
  );
}
