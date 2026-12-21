import { subscribeBroadcast } from "../../../../../lib/broadcast-bus";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEARTBEAT_INTERVAL_MS = 15_000;

export async function GET(request: Request) {
  const encoder = new TextEncoder();
  let cleanup: (() => void) | undefined;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let interval: ReturnType<typeof setInterval> | undefined;
      let unsubscribe: (() => void) | undefined;

      const close = () => {
        if (closed) return;
        closed = true;
        if (interval) {
          clearInterval(interval);
          interval = undefined;
        }
        if (unsubscribe) {
          unsubscribe();
          unsubscribe = undefined;
        }
        request.signal.removeEventListener("abort", close);
        try {
          controller.close();
        } catch {
          // Stream may already be closed or cancelled.
        }
      };
      cleanup = close;

      const enqueue = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          close();
        }
      };

      enqueue(": connected\n\n");

      unsubscribe = subscribeBroadcast((event) => {
        enqueue(`data: ${JSON.stringify(event)}\n\n`);
      });

      interval = setInterval(() => {
        enqueue(": ping\n\n");
      }, HEARTBEAT_INTERVAL_MS);

      if (request.signal.aborted) {
        close();
        return;
      }
      request.signal.addEventListener("abort", close, { once: true });
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
