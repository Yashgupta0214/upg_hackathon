import { NextRequest, NextResponse } from "next/server";
import { database } from "../../../../lib/db";
import { columns, publicFilter } from "../../../../lib/alerts";
import { errorResponse } from "../../../../lib/errors";
import { alertQuery } from "../../../../packages/contracts/alerts";
export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  if ([...params.keys()].some(k => !["hazard", "limit", "offset"].includes(k)))
    return errorResponse(400, "INVALID_QUERY", "Unsupported query parameter.");
  const input = alertQuery.safeParse(Object.fromEntries(params));
  if (!input.success) return errorResponse(400, "INVALID_QUERY", "Invalid alert query.");
  try {
    const { hazard, limit, offset } = input.data;
    const result = await database().query(`SELECT ${columns} FROM alerts a WHERE ${publicFilter}
      AND ($1::text IS NULL OR a.hazard_type = $1) ORDER BY a.issued_at DESC NULLS LAST, a.id LIMIT $2 OFFSET $3`, [hazard ?? null, limit, offset]);
    return NextResponse.json({ data: result.rows, pagination: { limit, offset } }, { headers: { "Cache-Control": "no-store" } });
  } catch { return errorResponse(503, "DATABASE_UNAVAILABLE", "Alerts are temporarily unavailable."); }
}
