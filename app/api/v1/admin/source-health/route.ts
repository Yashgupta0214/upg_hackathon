import { NextResponse } from "next/server";
import { actor } from "../../../../../lib/authorization";
import { database } from "../../../../../lib/db";
import { errorResponse } from "../../../../../lib/errors";
export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const user = await actor(request.headers);
    if (!user) return errorResponse(401, "UNAUTHORIZED", "Sign in with a linked account.");
    if (!["admin", "authority"].includes(user.role)) return errorResponse(403, "FORBIDDEN", "You do not have access to this resource.");
    const result = await database().query(`SELECT id, name, source_type, authority_name, enabled, last_attempt_at, last_success_at, health_status FROM data_sources ORDER BY name, id LIMIT 100`);
    return NextResponse.json({ data: result.rows }, { headers: { "Cache-Control": "no-store" } });
  } catch { return errorResponse(503, "SERVICE_UNAVAILABLE", "Source health is temporarily unavailable."); }
}
