import { NextResponse } from "next/server";
import { getCachedBroadcasts, setCachedBroadcasts, type BroadcastEvent } from "../../../../lib/broadcast-bus";
import { database } from "../../../../lib/db";
import { errorResponse } from "../../../../lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const cached = getCachedBroadcasts();
  if (cached) {
    return NextResponse.json(
      { data: cached },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  try {
    const result = await database().query<BroadcastEvent>(
      `SELECT id, id AS notice_id, status, created_at, title, body, language, expires_at, source_summary
         FROM notices
        WHERE is_test = false
          AND notice_type <> 'responder_dispatch'
          AND status IN ('approved', 'queued', 'published')
          AND (expires_at IS NULL OR expires_at > now())
        ORDER BY COALESCE(published_at, approved_at, created_at) DESC, id
        LIMIT 20`,
    );
    setCachedBroadcasts(result.rows, 3_000);
    return NextResponse.json(
      { data: result.rows },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Broadcast alerts are temporarily unavailable.");
  }
}
