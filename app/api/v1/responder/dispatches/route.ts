import { NextResponse } from "next/server";
import { database } from "../../../../../lib/db";
import { errorResponse } from "../../../../../lib/errors";
import { responderActor } from "../../../../../lib/responder-session";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const responder = await responderActor(request.headers);
  if (!responder) {
    return errorResponse(401, "UNAUTHORIZED", "Sign in at the Police & Fire desk first.");
  }

  try {
    const result = await database().query(
      `SELECT id, notice_type, title, body, status, created_at, expires_at, source_summary
         FROM notices
        WHERE is_test = false
          AND notice_type IN ('responder_dispatch', 'emergency_buzzer')
          AND status IN ('approved', 'queued', 'published')
        ORDER BY COALESCE(published_at, approved_at, created_at) DESC, id
        LIMIT 30`,
    );
    return NextResponse.json(
      { data: result.rows },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Responder dispatches are temporarily unavailable.");
  }
}
