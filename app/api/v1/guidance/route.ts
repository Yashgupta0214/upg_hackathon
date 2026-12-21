import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { database } from "../../../../lib/db";
import { errorResponse } from "../../../../lib/errors";
const query = z.object({ hazard: z.string().trim().min(1).max(64).optional(), phase: z.enum(["before", "during", "after", "everyday"]).optional(), lang: z.string().trim().min(2).max(35).optional(), limit: z.coerce.number().int().min(1).max(100).default(20), offset: z.coerce.number().int().min(0).max(10000).default(0) });
export const runtime = "nodejs";
export async function GET(req: NextRequest) {
  const search = req.nextUrl.searchParams;
  if ([...search.keys()].some(k => !["hazard", "phase", "lang", "limit", "offset"].includes(k))) return errorResponse(400, "INVALID_QUERY", "Unsupported query parameter.");
  const input = query.safeParse(Object.fromEntries(search));
  if (!input.success) return errorResponse(400, "INVALID_QUERY", "Invalid guidance query.");
  const { hazard, phase, lang, limit, offset } = input.data;
  try {
    const result = await database().query(`SELECT id, hazard_type, phase, language, title, body_md, source_name, source_url, reviewed_at, version, updated_at FROM guidance_articles WHERE status = 'approved' AND ($1::text IS NULL OR hazard_type = $1) AND ($2::text IS NULL OR phase = $2) AND ($3::text IS NULL OR language = $3) ORDER BY updated_at DESC, id LIMIT $4 OFFSET $5`, [hazard ?? null, phase ?? null, lang ?? null, limit, offset]);
    return NextResponse.json({ data: result.rows, pagination: { limit, offset } }, { headers: { "Cache-Control": "no-store" } });
  } catch { return errorResponse(503, "DATABASE_UNAVAILABLE", "Guidance is temporarily unavailable."); }
}
