import { NextRequest, NextResponse } from "next/server";
import { database } from "../../../../lib/db";
import { columns, publicFilter } from "../../../../lib/alerts";
import { errorResponse } from "../../../../lib/errors";
import { alertQuery } from "../../../../packages/contracts/alerts";
export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  if ([...params.keys()].some(k => !["hazard", "limit", "offset", "bbox"].includes(k)))
    return errorResponse(400, "INVALID_QUERY", "Unsupported query parameter.");
  const input = alertQuery.safeParse(Object.fromEntries(params));
  if (!input.success) return errorResponse(400, "INVALID_QUERY", "Invalid alert query.");
  const raw = params.get("bbox");
  const bounds = raw ? raw.split(",").map(Number) : null;
  if (bounds && (bounds.length !== 4 || bounds.some(v => !Number.isFinite(v)) || bounds[0] < -180 || bounds[2] > 180 || bounds[1] < -90 || bounds[3] > 90 || bounds[0] >= bounds[2] || bounds[1] >= bounds[3])) return errorResponse(400,"INVALID_BBOX","bbox must be west,south,east,north coordinates.");
  try {
    const { hazard, limit, offset } = input.data;
    const result = await database().query(`SELECT ${columns} FROM alerts a WHERE ${publicFilter}
      AND ($1::text IS NULL OR a.hazard_type = $1)
      AND ($2::float8 IS NULL OR (a.geometry IS NOT NULL AND ST_Intersects(a.geometry,ST_MakeEnvelope($2,$3,$4,$5,4326)::geography)))
      ORDER BY a.issued_at DESC NULLS LAST, a.id LIMIT $6 OFFSET $7`, [hazard ?? null, ...(bounds ?? [null,null,null,null]), limit, offset]);
    return NextResponse.json({ data: result.rows, pagination: { limit, offset } }, { headers: { "Cache-Control": "no-store" } });
  } catch { return errorResponse(503, "DATABASE_UNAVAILABLE", "Alerts are temporarily unavailable."); }
}
