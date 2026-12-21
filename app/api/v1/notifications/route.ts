import { NextResponse } from "next/server";
import { actor } from "../../../../lib/authorization";
import { database } from "../../../../lib/db";
import { errorResponse } from "../../../../lib/errors";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await actor(request.headers);
  if (!user) return errorResponse(401, "UNAUTHORIZED", "Sign in first.");
  try {
    const result = await database().query(
      `SELECT d.id,d.notice_id,d.channel,d.status,d.created_at,d.delivered_at,
              n.title,n.body,n.language,n.expires_at,n.source_summary
         FROM notification_deliveries d
         JOIN notices n ON n.id=d.notice_id
        WHERE d.user_id=$1
        ORDER BY d.created_at DESC
        LIMIT 100`,
      [user.id],
    );
    return NextResponse.json({ data: result.rows }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Notifications unavailable.");
  }
}
