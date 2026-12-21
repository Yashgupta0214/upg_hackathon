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

type BroadcastListener = (event: BroadcastEvent) => void;

const globalForBroadcast = globalThis as typeof globalThis & {
  safeSOSBroadcastListeners?: Set<BroadcastListener>;
};

function listeners(): Set<BroadcastListener> {
  if (!globalForBroadcast.safeSOSBroadcastListeners) {
    globalForBroadcast.safeSOSBroadcastListeners = new Set<BroadcastListener>();
  }
  return globalForBroadcast.safeSOSBroadcastListeners;
}

export function emitBroadcast(event: BroadcastEvent): void {
  for (const listener of listeners()) {
    try {
      listener(event);
    } catch {
      // Ignore individual listener failures so remaining clients still receive the event.
    }
  }
}

export function subscribeBroadcast(listener: BroadcastListener): () => void {
  const set = listeners();
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}
