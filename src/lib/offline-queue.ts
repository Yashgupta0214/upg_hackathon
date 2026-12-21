export type QueuedReport = {
  clientSubmissionId: string;
  category: string;
  description: string;
  locationNote?: string;
  latitude?: number;
  longitude?: number;
  observedAt: string;
  createdAt: string;
  status: "queued" | "submitted";
  serverReportId?: string;
  accessToken?: string;
};

const databaseName = "safesos-offline";
const storeName = "reports";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(storeName)) {
        request.result.createObjectStore(storeName, { keyPath: "clientSubmissionId" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open the offline report queue."));
    request.onblocked = () => reject(new Error("The offline report queue is blocked by another app tab."));
  });
}

export async function getQueuedReports(): Promise<QueuedReport[]> {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = database.transaction(storeName, "readonly").objectStore(storeName).getAll();
      request.onsuccess = () => resolve(request.result as QueuedReport[]);
      request.onerror = () => reject(request.error ?? new Error("Could not read queued reports."));
    });
  } finally {
    database.close();
  }
}

export async function saveReportLocally(report: Omit<QueuedReport, "clientSubmissionId" | "createdAt" | "status" | "serverReportId">): Promise<QueuedReport> {
  const queued: QueuedReport = {
    ...report,
    clientSubmissionId: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    status: "queued",
  };
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(storeName, "readwrite");
      transaction.objectStore(storeName).add(queued);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Could not save the report locally."));
      transaction.onabort = () => reject(transaction.error ?? new Error("The local report save was interrupted."));
    });
  } finally {
    database.close();
  }
  return queued;
}

async function markReportSubmitted(report: QueuedReport, serverReportId: string, accessToken: string): Promise<void> {
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(storeName, "readwrite");
      transaction.objectStore(storeName).put({ ...report, status: "submitted", serverReportId, accessToken });
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Could not update the synced report."));
      transaction.onabort = () => reject(transaction.error ?? new Error("The queue update was interrupted."));
    });
  } finally {
    database.close();
  }
}

export async function syncQueuedReports(): Promise<{ synced: number; remaining: number }> {
  const queued = (await getQueuedReports()).filter((report) => report.status === "queued");
  if (!navigator.onLine) return { synced: 0, remaining: queued.length };

  let synced = 0;
  for (const report of queued) {
    if (!Number.isFinite(report.latitude) || !Number.isFinite(report.longitude)) continue;
    try {
      const response = await fetch("/api/v1/reports", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": report.clientSubmissionId,
        },
        body: JSON.stringify({
          category: report.category,
          description: report.locationNote ? `Location note: ${report.locationNote}\n\n${report.description}` : report.description,
          latitude: report.latitude,
          longitude: report.longitude,
          observed_at: report.observedAt,
          consent_to_contact: false,
        }),
      });
      if (!response.ok) continue;
      const responseData: unknown = await response.json().catch(() => null);
      if (!responseData || typeof responseData !== "object" || !("data" in responseData) || !("access_token" in responseData)) continue;
      const data = responseData as { data?: { id?: unknown }; access_token?: unknown };
      if (typeof data.data?.id !== "string" || typeof data.access_token !== "string") continue;
      await markReportSubmitted(report, data.data.id, data.access_token);
      synced += 1;
    } catch {
      // Keep failed items until the server confirms receipt.
    }
  }

  return { synced, remaining: (await getQueuedReports()).filter((report) => report.status === "queued").length };
}
