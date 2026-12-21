import { NextResponse } from "next/server";
import { actor } from "../../../../../lib/authorization";
import { errorResponse } from "../../../../../lib/errors";
import { sourceHealth } from "../../../../../lib/source-health";
export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const user = await actor(request.headers);
    if (!user) return errorResponse(401, "UNAUTHORIZED", "Sign in with a linked account.");
    if (!["admin", "authority"].includes(user.role)) return errorResponse(403, "FORBIDDEN", "You do not have access to this resource.");
    return NextResponse.json({ data: await sourceHealth() }, { headers: { "Cache-Control": "no-store" } });
  } catch { return errorResponse(503, "SERVICE_UNAVAILABLE", "Source health is temporarily unavailable."); }
}
