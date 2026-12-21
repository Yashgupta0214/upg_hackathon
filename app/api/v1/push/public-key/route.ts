import { NextResponse } from "next/server";
import { isWebPushConfigured, webPushPublicKey } from "../../../../../lib/web-push";
import { errorResponse } from "../../../../../lib/errors";

export const runtime = "nodejs";
export function GET() {
  const key = webPushPublicKey();
  if (!key) return errorResponse(503, "PUSH_NOT_CONFIGURED", "Browser notifications are not configured on this server.");
  return NextResponse.json(
    { data: { public_key: key, configured: isWebPushConfigured() } },
    { headers: { "Cache-Control": "no-store" } },
  );
}
