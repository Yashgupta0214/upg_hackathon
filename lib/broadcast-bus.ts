export type BroadcastEvent = {
  id: string;
  notice_id: string;
  status: string;
  created_at: string;
  title: string;
  body: string;
  language?: string;
  expires_at?: string | null;
  source_summary?: unknown;
};

type Listener = (event: BroadcastEvent) => void;

const shared = globalThis as typeof globalThis & {
  safeSOSBroadcastListeners?: Set<Listener>;
  safeSOSBroadcastCache?: { expiresAt: number; items: BroadcastEvent[] };
  safeSOSDashboardCache?: Map<string, unknown>;
};

function listeners(): Set<Listener> {
  return (shared.safeSOSBroadcastListeners ??= new Set<Listener>());
}

export function getCachedBroadcasts(): BroadcastEvent[] | null {
  const cached = shared.safeSOSBroadcastCache;
  if (!cached || cached.expiresAt <= Date.now()) return null;
  return cached.items;
}

export function setCachedBroadcasts(items: BroadcastEvent[], ttlMs = 3_000): void {
  shared.safeSOSBroadcastCache = { expiresAt: Date.now() + ttlMs, items };
}

export function invalidateBroadcastCache(): void {
  shared.safeSOSBroadcastCache = undefined;
  shared.safeSOSDashboardCache?.clear();
}

export function emitBroadcast(event: BroadcastEvent): void {
  shared.safeSOSDashboardCache?.clear();
  const current = shared.safeSOSBroadcastCache?.items ?? [];
  const next = [event, ...current.filter((item) => item.notice_id !== event.notice_id)].slice(0, 20);
  shared.safeSOSBroadcastCache = { expiresAt: Date.now() + 3_000, items: next };

  for (const listener of listeners()) {
    try {
      listener(event);
    } catch {
      // Isolate failing stream listeners from other connected clients.
    }
  }
}

export function subscribeBroadcast(listener: Listener): () => void {
  const set = listeners();
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}
