import { NextResponse } from "next/server";
import { actor } from "../../../../../lib/authorization";
import { database } from "../../../../../lib/db";
import { errorResponse } from "../../../../../lib/errors";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await actor(request.headers);
  if (!user) return errorResponse(401, "UNAUTHORIZED", "Sign in first.");
  if (!["coordinator", "admin", "authority"].includes(user.role)) return errorResponse(403, "FORBIDDEN", "Coordinator access required.");
  try {
    const result = await database().query(
      `SELECT id,display_name,preferred_language FROM app_users WHERE role='resident' AND is_active ORDER BY display_name,id LIMIT 5000`,
    );
    return NextResponse.json({ data: result.rows }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Resident audience is temporarily unavailable.");
  }
}
