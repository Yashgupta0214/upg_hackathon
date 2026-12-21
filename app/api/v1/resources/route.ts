import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { database } from "../../../../lib/db";
import { errorResponse } from "../../../../lib/errors";
const query = z.object({ type: z.string().trim().min(1).max(64).optional(), limit: z.coerce.number().int().min(1).max(100).default(20), offset: z.coerce.number().int().min(0).max(10000).default(0) });
export const runtime = "nodejs";
export async function GET(req: NextRequest) {
  const search = req.nextUrl.searchParams;
  if ([...search.keys()].some(k => !["type", "limit", "offset"].includes(k))) return errorResponse(400, "INVALID_QUERY", "Unsupported query parameter.");
  const input = query.safeParse(Object.fromEntries(search));
  if (!input.success) return errorResponse(400, "INVALID_QUERY", "Invalid resources query.");
  const { type, limit, offset } = input.data;
  try {
    const result = await database().query(`SELECT id, name, resource_type, address, phone, operating_hours, availability, availability_note, last_verified_at, updated_at, ST_AsGeoJSON(geom::geometry)::json AS geometry FROM resources WHERE is_active AND ($1::text IS NULL OR resource_type = $1) ORDER BY name, id LIMIT $2 OFFSET $3`, [type ?? null, limit, offset]);
    return NextResponse.json({ data: result.rows, pagination: { limit, offset } }, { headers: { "Cache-Control": "no-store" } });
  } catch { return errorResponse(503, "DATABASE_UNAVAILABLE", "Resources are temporarily unavailable."); }
}
