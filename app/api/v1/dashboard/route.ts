import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { database } from "../../../../lib/db";
import { publicFilter } from "../../../../lib/alerts";
import { errorResponse } from "../../../../lib/errors";

const query = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  radius_m: z.coerce.number().min(100).max(50000).default(5000),
  resource_radius_m: z.coerce.number().min(100).max(50000).default(3000),
});
const center = "ST_SetSRID(ST_MakePoint($1,$2),4326)::geography";
const DASHBOARD_CACHE_TTL_MS = 3_000;
const MAX_DASHBOARD_CACHE_ENTRIES = 100;
const cacheStore = globalThis as typeof globalThis & {
  safeSOSDashboardCache?: Map<string, { expiresAt: number; data: unknown }>;
};
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const parsed = query.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return errorResponse(400, "INVALID_QUERY", "Provide valid lat and lon.");
  const { lat, lon, radius_m, resource_radius_m } = parsed.data;
  const demoMode = process.env.DEMO_MODE === "true";
  const cacheKey = `${lat.toFixed(3)},${lon.toFixed(3)},${radius_m},${resource_radius_m},${demoMode}`;
  const cache = (cacheStore.safeSOSDashboardCache ??= new Map());
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json({ data: cached.data }, { headers: { "Cache-Control": "no-store" } });
  }
  if (cached) cache.delete(cacheKey);
  const nearby = [lon, lat, radius_m];
  const nearbyResources = [lon, lat, resource_radius_m];
  try {
    const pool = database();
    const [alerts, resources, observations, verifiedReports, broadcasts] = await Promise.all([
      pool.query(`SELECT id,hazard_type,headline,instruction,severity,issued_at,expires_at,
                         a.alert_status AS status,a.source_url,ST_AsGeoJSON(geometry::geometry)::json AS geometry
                  FROM alerts a WHERE ${publicFilter}
                    AND ST_DWithin(geometry,${center},$3)
                  ORDER BY issued_at DESC NULLS LAST LIMIT 50`, nearby),
      pool.query(`SELECT id,name,resource_type,address,availability,last_verified_at,
                         ST_Distance(geom,${center}) AS distance_m,
                         ST_AsGeoJSON(geom::geometry)::json AS geometry
                  FROM resources WHERE is_active AND ST_DWithin(geom,${center},$3)
                  ORDER BY distance_m ASC, name LIMIT 50`, nearbyResources),
      pool.query(`SELECT DISTINCT ON (o.metric) o.metric,o.value_numeric,o.value_text,o.unit,
                         o.category,o.observed_at,o.fetched_at,
                         o.metadata->>'station' AS station,
                         coalesce(o.metadata->>'source_url',s.base_url) AS source_url,
                         coalesce(o.metadata->>'demo'='true',false) AS is_test
                  FROM observations o LEFT JOIN data_sources s ON s.id=o.source_id
                  WHERE ST_DWithin(o.location,${center},$3)
                    AND ($4::boolean OR o.metadata->>'demo' IS DISTINCT FROM 'true')
                  ORDER BY o.metric,o.observed_at DESC,o.id LIMIT 30`, [
        ...nearby, demoMode,
      ]),
      pool.query(`SELECT r.id, r.category, r.description, r.submitted_at, r.observed_at,
                         i.title AS headline, i.verification_state, i.verified_at,
                         ST_Y(r.geom::geometry) AS latitude, ST_X(r.geom::geometry) AS longitude
                  FROM incident_reports r
                  JOIN incidents i ON i.id = r.incident_id
                  WHERE r.report_status = 'verified'
                  ORDER BY COALESCE(i.verified_at, r.submitted_at) DESC
                  LIMIT 50`),
      pool.query(`SELECT id, title, body, created_at, expires_at, source_summary
                  FROM notices
                  WHERE is_test = false
                    AND notice_type = 'emergency_buzzer'
                    AND status IN ('approved','queued','published')
                    AND (expires_at IS NULL OR expires_at > now())
                  ORDER BY COALESCE(published_at, approved_at, created_at) DESC
                  LIMIT 20`),
    ]);
    const data = {
      alerts: alerts.rows,
      resources: resources.rows,
      observations: observations.rows,
      verified_reports: verifiedReports.rows,
      broadcasts: broadcasts.rows,
      center: { latitude: lat, longitude: lon },
      radius_m,
      resource_radius_m,
    };
    cache.delete(cacheKey);
    while (cache.size >= MAX_DASHBOARD_CACHE_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey === undefined) break;
      cache.delete(oldestKey);
    }
    cache.set(cacheKey, { expiresAt: Date.now() + DASHBOARD_CACHE_TTL_MS, data });
    return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Dashboard unavailable.");
  }
}
