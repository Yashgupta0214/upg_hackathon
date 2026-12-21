import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { database } from "../../../../../lib/db";
import { errorResponse } from "../../../../../lib/errors";

const query = z.object({
  q: z.string().trim().min(2).max(120),
  kind: z.enum(["resource", "locality"]).default("resource"),
});
const demoLocalities = [
  { id: "demo-nashik", name: "Nashik, Maharashtra", latitude: 20.0, longitude: 73.79, aliases: ["nasik", "नाशिक"] },
  { id: "demo-delhi", name: "Delhi", latitude: 28.614, longitude: 77.209, aliases: ["new delhi", "दिल्ली"] },
];
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const parsed = query.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return errorResponse(400, "INVALID_QUERY", "Provide a search term and a supported search kind.");
  const { q, kind } = parsed.data;
  if (kind === "locality") {
    const term = q.toLowerCase();
    const data = process.env.DEMO_MODE === "true" ? demoLocalities
      .filter(({ name, aliases }) => [name.toLowerCase(), ...aliases].some((entry) => entry.includes(term)))
      .map(({ id, name, latitude, longitude }) => ({ id, name, latitude, longitude, is_test: true })) : [];
    return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
  }
  try {
    const result = await database().query(`
      SELECT id,name,address,resource_type,ST_Y(geom::geometry) AS latitude,ST_X(geom::geometry) AS longitude
      FROM resources WHERE is_active AND (name ILIKE $1 OR address ILIKE $1) ORDER BY name LIMIT 20`, [`%${q}%`]);
    return NextResponse.json({ data: result.rows });
  } catch {
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Location search unavailable.");
  }
}
