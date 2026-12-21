import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { actor } from "../../../../../lib/authorization";
import { database } from "../../../../../lib/db";
import { errorResponse } from "../../../../../lib/errors";

export const runtime = "nodejs";
const querySchema = z.object({
  status: z.enum(["submitted", "under_review", "verified", "rejected", "merged", "resolved"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(10000).default(0),
});

export async function GET(request: NextRequest) {
  const user = await actor(request.headers);
  if (!user) return errorResponse(401, "UNAUTHORIZED", "Sign in first.");
  if (!["coordinator", "admin", "authority"].includes(user.role)) return errorResponse(403, "FORBIDDEN", "Coordinator access required.");
  const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return errorResponse(400, "INVALID_QUERY", "Report filters are invalid.");
  const { status, limit, offset } = parsed.data;
  try {
    const result = await database().query(
      `SELECT r.id,r.category,r.description,r.report_status,r.submitted_at,r.observed_at,
       i.hazard_type,i.title AS incident_title,i.status AS incident_status,i.verification_state,
       ST_Y(r.geom::geometry) AS latitude,ST_X(r.geom::geometry) AS longitude
       FROM incident_reports r JOIN incidents i ON i.id=r.incident_id
       WHERE ($1::text IS NULL OR r.report_status=$1)
       ORDER BY r.submitted_at DESC LIMIT $2 OFFSET $3`,
      [status ?? null, limit, offset],
    );
    return NextResponse.json({ data: result.rows, pagination: { limit, offset, count: result.rowCount } }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Reports are temporarily unavailable.");
  }
}
