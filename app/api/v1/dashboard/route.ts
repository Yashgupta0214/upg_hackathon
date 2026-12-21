import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { database } from "../../../../lib/db";
import { publicFilter } from "../../../../lib/alerts";
import { errorResponse } from "../../../../lib/errors";

const query = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  radius_m: z.coerce.number().min(100).max(50000).default(5000),
});
const center = "ST_SetSRID(ST_MakePoint($1,$2),4326)::geography";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const parsed = query.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return errorResponse(400, "INVALID_QUERY", "Provide valid lat and lon.");
  const { lat, lon, radius_m } = parsed.data;
  const nearby = [lon, lat, radius_m];
  try {
    const pool = database();
    const [alerts, resources, observations] = await Promise.all([
      pool.query(`SELECT id,hazard_type,headline,instruction,severity,issued_at,expires_at,
                         a.alert_status AS status,a.source_url,ST_AsGeoJSON(geometry::geometry)::json AS geometry
                  FROM alerts a WHERE ${publicFilter}
                    AND ST_DWithin(geometry,${center},$3)
                  ORDER BY issued_at DESC NULLS LAST LIMIT 50`, nearby),
      pool.query(`SELECT id,name,resource_type,address,availability,last_verified_at,
                         ST_AsGeoJSON(geom::geometry)::json AS geometry
                  FROM resources WHERE is_active AND ST_DWithin(geom,${center},$3)
                  ORDER BY name LIMIT 50`, nearby),
      pool.query(`SELECT DISTINCT ON (o.metric) o.metric,o.value_numeric,o.value_text,o.unit,
                         o.category,o.observed_at,o.fetched_at,
                         o.metadata->>'station' AS station,
                         coalesce(o.metadata->>'source_url',s.base_url) AS source_url,
                         coalesce(o.metadata->>'demo'='true',false) AS is_test
                  FROM observations o LEFT JOIN data_sources s ON s.id=o.source_id
                  WHERE ST_DWithin(o.location,${center},$3)
                    AND ($4::boolean OR o.metadata->>'demo' IS DISTINCT FROM 'true')
                  ORDER BY o.metric,o.observed_at DESC,o.id LIMIT 30`, [
        ...nearby, process.env.DEMO_MODE === "true",
      ]),
    ]);
    return NextResponse.json({
      data: {
        alerts: alerts.rows,
        resources: resources.rows,
        observations: observations.rows,
        center: { latitude: lat, longitude: lon },
        radius_m,
      },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Dashboard unavailable.");
  }
}
