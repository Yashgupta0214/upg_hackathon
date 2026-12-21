"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { apiData, formatDate } from "@/lib/api-client";
import { getQueuedReports, syncQueuedReports, type QueuedReport } from "@/lib/offline-queue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type ServerStatus = { report_status: string; verification_state: string; submitted_at: string; observed_at?: string | null };

export function ReportStatus() {
  const [reports, setReports] = useState<QueuedReport[]>([]);
  const [serverStatuses, setServerStatuses] = useState<Record<string, ServerStatus>>({});
  const [error, setError] = useState("");
  const [syncing, setSyncing] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const saved = await getQueuedReports();
      setReports(saved);
      const statuses = await Promise.all(saved.filter((item) => item.serverReportId && item.accessToken).map(async (item) => {
        try {
          const status = await apiData<ServerStatus>(`/api/v1/reports/${item.serverReportId}`, { headers: { "Report-Access-Token": item.accessToken! } });
          return [item.clientSubmissionId, status] as const;
        } catch { return null; }
      }));
      setServerStatuses(Object.fromEntries(statuses.filter((entry): entry is NonNullable<typeof entry> => entry !== null)));
      setError("");
    } catch {
      setError("This browser could not read its locally saved report queue.");
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    void refresh();
    const handleOnline = () => { if (mounted) void refresh(); };
    window.addEventListener("online", handleOnline);
    return () => { mounted = false; window.removeEventListener("online", handleOnline); };
  }, [refresh]);

  async function retrySync() {
    setSyncing(true);
    try { await syncQueuedReports(); await refresh(); }
    catch { setError("Queued reports could not be sent. They are still saved on this device."); }
    finally { setSyncing(false); }
  }

  return (
    <main className="mx-auto min-h-svh w-full max-w-5xl px-4 py-6 pb-24 sm:px-7 sm:py-10">
      <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft aria-hidden="true" className="size-4" />Back to dashboard</Link>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">Surakshit SOS · resident view</p><h1 className="mt-1 text-3xl font-semibold tracking-[-0.04em]">My report status</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Status tokens stay in this browser. Reports remain unverified until an authorized person reviews them.</p></div>
        <Button variant="outline" className="min-h-11" onClick={retrySync} disabled={syncing}><RefreshCw aria-hidden="true" className={`size-4 ${syncing ? "animate-spin" : ""}`} />Retry queued reports</Button>
      </div>
      {error ? <p role="alert" className="mt-5 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</p> : null}
      <div className="mt-6 space-y-3">
        {reports.map((report) => {
          const server = serverStatuses[report.clientSubmissionId];
          const needsLocation = report.status === "queued" && (!Number.isFinite(report.latitude) || !Number.isFinite(report.longitude));
          return (
            <Card key={report.clientSubmissionId} className="rounded-2xl border-border bg-card shadow-none"><CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
              <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold">{report.category.replaceAll("_", " ")}</h2><Badge variant="outline" className={server?.verification_state === "verified" ? "border-emerald-300 bg-emerald-50 text-emerald-900" : ""}>{server?.report_status?.replaceAll("_", " ") ?? (needsLocation ? "needs location" : report.status === "submitted" ? "received · checking status" : "waiting to sync")}</Badge></div><p className="mt-1 text-sm text-muted-foreground">Observed {formatDate(report.observedAt)} · saved {formatDate(report.createdAt)}</p><p className="mt-2 line-clamp-3 text-sm leading-6">{report.description}</p>{needsLocation ? <p className="mt-2 text-xs leading-5 text-amber-900">This saved draft predates location capture and cannot sync. Submit it again with a location to send it to the review queue.</p> : null}</div>
              <div className="shrink-0 text-left text-xs text-muted-foreground sm:text-right"><div>Reference</div><code className="mt-1 block max-w-48 break-all text-[0.68rem]">{report.serverReportId ?? report.clientSubmissionId}</code>{server?.submitted_at ? <div className="mt-1">Received {formatDate(server.submitted_at)}</div> : null}</div>
            </CardContent></Card>
          );
        })}
        {reports.length === 0 && !error ? <Card className="rounded-2xl border-dashed shadow-none"><CardContent className="p-6 text-sm text-muted-foreground">No reports are saved in this browser yet. Submit a report from the resident dashboard to see its review status here.</CardContent></Card> : null}
      </div>
    </main>
  );
}
