"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { CloudOff, Wifi } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { translations, type Language } from "@/lib/translations";
import { getQueuedReports, syncQueuedReports } from "@/lib/offline-queue";

function subscribeToConnectivity(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function getConnectivity() {
  return navigator.onLine;
}

function getServerConnectivity() {
  return true;
}

export function OfflineStatus({ language, cachedAt }: { language: Language; cachedAt?: string }) {
  const copy = translations[language];
  const [queuedCount, setQueuedCount] = useState(0);
  const online = useSyncExternalStore(subscribeToConnectivity, getConnectivity, getServerConnectivity);

  useEffect(() => {
    let mounted = true;
    const refreshCount = async () => {
      try {
        const reports = await getQueuedReports();
        if (mounted) setQueuedCount(reports.filter((report) => report.status === "queued").length);
      } catch {
        if (mounted) setQueuedCount(0);
      }
    };
    const syncAndRefresh = async () => {
      if (navigator.onLine) {
        try {
          await syncQueuedReports();
        } catch {
          // Keep the queue available when IndexedDB or the API is unavailable.
        }
      }
      await refreshCount();
    };
    const handleOnline = async () => {
      await syncAndRefresh();
    };

    void syncAndRefresh();
    window.addEventListener("online", handleOnline);
    return () => {
      mounted = false;
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  const Icon = online ? Wifi : CloudOff;
  return (
    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2" role="status" aria-live="polite">
      <Badge variant="outline" className={online ? "gap-1.5 border-border bg-card text-muted-foreground" : "gap-1.5 border-amber-300 bg-amber-50 text-amber-950"}>
        <Icon aria-hidden="true" className="size-3.5" />
        {online ? copy.online : copy.offline}
      </Badge>
      {queuedCount > 0 ? (
        <Badge variant="outline" className="border-primary/20 bg-secondary text-secondary-foreground">
          {queuedCount} {copy.queued}
        </Badge>
      ) : null}
      {cachedAt ? (
        <span className="min-w-0 break-words text-xs text-muted-foreground">
          {copy.cacheOpened}: {new Date(cachedAt).toLocaleString(language === "hi" ? "hi-IN" : language === "mr" ? "mr-IN" : "en-IN", { dateStyle: "medium", timeStyle: "short" })}
        </span>
      ) : null}
    </div>
  );
}

export function PwaRegistrar() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);
  return null;
}
