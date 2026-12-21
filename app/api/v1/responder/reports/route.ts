import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { NextResponse } from "next/server";
import { z } from "zod";
import { emitBroadcast, type BroadcastEvent } from "../../../../../lib/broadcast-bus";
import { database } from "../../../../../lib/db";
import { errorResponse } from "../../../../../lib/errors";
import { sendPushToAll } from "../../../../../lib/web-push";
import { responderActor } from "../../../../../lib/responder-session";

const responderReportSchema = z.object({
  agency: z.enum(["police", "fire"]),
  station: z.string().trim().min(2).max(120),
  category: z.enum([
    "fire",
    "public_safety",
    "traffic",
    "flood",
    "heatwave",
    "air_quality",
    "water_shortage",
    "weather",
    "other",
  ]),
  headline: z.string().trim().min(3).max(140),
  description: z.string().trim().min(5).max(3000),
  severity: z.enum(["critical", "high", "moderate"]).default("high"),
  area: z.string().trim().max(200).optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  source_url: z
    .string()
    .trim()
    .url()
    .max(2048)
    .refine((value) => /^https?:\/\//i.test(value), "Link must start with http:// or https://")
    .optional(),
  alert_all: z.boolean().default(true),
}).strict();

export const runtime = "nodejs";

function readable(value: string): string {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function deriveAgency(headline: string): "police" | "fire" | "community" {
  if (headline.startsWith("[POLICE]")) return "police";
  if (headline.startsWith("[FIRE DEPT]")) return "fire";
  return "community";
}

interface ReportRow {
  id: string;
  category: string;
  description: string;
  report_status: string;
  submitted_at: string;
  observed_at: string | null;
  headline: string;
  verification_state: string;
  verified_at: string | null;
  latitude: number | null;
  longitude: number | null;
}

export async function GET(request: Request) {
  const user = await responderActor(request.headers);
  if (!user) {
    return errorResponse(401, "UNAUTHORIZED", "Unlock the Police & Fire responder desk first.");
  }

  try {
    const result = await database().query<ReportRow>(
      `SELECT r.id, r.category, r.description, r.report_status, r.submitted_at, r.observed_at,
              i.title AS headline, i.verification_state, i.verified_at,
              ST_Y(r.geom::geometry) AS latitude, ST_X(r.geom::geometry) AS longitude
         FROM incident_reports r
         JOIN incidents i ON i.id = r.incident_id
        ORDER BY r.submitted_at DESC
        LIMIT 100`,
    );
    const data = result.rows.map((row) => ({
      ...row,
      agency: deriveAgency(row.headline),
    }));
    return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Responder reports are temporarily unavailable.");
  }
}

export async function POST(request: Request) {
  const user = await responderActor(request.headers);
  if (!user) {
    return errorResponse(401, "UNAUTHORIZED", "Unlock the Police & Fire responder desk first.");
  }

  const parsed = responderReportSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return errorResponse(400, "INVALID_REPORT", "Check the agency, station, headline, description, and coordinates.");
  }

  const {
    agency,
    station,
    category,
    headline,
    description,
    severity,
    area,
    latitude,
    longitude,
    source_url,
    alert_all,
  } = parsed.data;

  const tag = agency === "police" ? "[POLICE]" : "[FIRE DEPT]";
  const agencyLabel = agency === "police" ? "Police Department" : "Fire Department";
  const fullTitle = `${tag} ${headline}`;
  const storedDescription = `${description}\n\nReported by: ${agencyLabel} (${station})`;

  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const publicOrigin =
    process.env.BETTER_AUTH_URL?.trim().replace(/\/$/, "") ||
    (forwardedProto && forwardedHost ? `${forwardedProto}://${forwardedHost}` : new URL(request.url).origin);

  let client: PoolClient | undefined;
  try {
    client = await database().connect();
    await client.query("BEGIN");

    const incident = await client.query<{ id: string }>(
      `INSERT INTO incidents(
         hazard_type, title, description, geom, status, verification_state,
         severity, observed_at, verified_at, created_by
       ) VALUES(
         $1, $2, $3, ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography,
         'verified', 'verified', $6, now(), now(), $7
       )
       RETURNING id`,
      [category, fullTitle, storedDescription, longitude, latitude, severity, user.id],
    );
    const incidentId = incident.rows[0].id;

    const report = await client.query<{ id: string }>(
      `INSERT INTO incident_reports(
         incident_id, reporter_id, client_submission_id, category, description,
         geom, observed_at, report_status, consent_to_contact
       ) VALUES(
         $1, $2, $3, $4, $5,
         ST_SetSRID(ST_MakePoint($6, $7), 4326)::geography,
         now(), 'verified', false
       )
       RETURNING id`,
      [incidentId, user.id, randomUUID(), category, storedDescription, longitude, latitude],
    );
    const reportId = report.rows[0].id;

    let noticeId: string | null = null;
    let broadcastEvent: BroadcastEvent | null = null;
    if (alert_all) {
      const linkUrl = source_url || `${publicOrigin}/reports/${reportId}`;
      const linkTitle = source_url ? "Open official / reference link" : "Open verified report";
      const issuedAt = new Date().toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Kolkata",
      });

      const body = [
        `Agency: ${agencyLabel}`,
        `Station: ${station}`,
        `Hazard: ${readable(category)} · Severity: ${severity.toUpperCase()}`,
        area ? `Affected area: ${area}` : null,
        `Issued: ${issuedAt} IST`,
        "",
        description,
        "",
        "For immediate emergencies, call 112 (Emergency), 100 (Police), or 101 (Fire).",
      ]
        .filter((line): line is string => line !== null)
        .join("\n");

      const recipients = await client.query<{ ids: string[]; count: number }>(
        `SELECT COALESCE(array_agg(id ORDER BY id), '{}'::uuid[]) AS ids, count(*)::int AS count
           FROM app_users
          WHERE is_active`,
      );

      const sourceSummary = [{ title: linkTitle, source_url: linkUrl }];
      const notice = await client.query<{ id: string; created_at: Date | string; expires_at: Date | string | null }>(
        `INSERT INTO notices(
           incident_id, notice_type, language, title, body, target_user_ids, status, is_test,
           source_summary, expires_at, created_by, approved_by, approved_at, published_at
         ) VALUES(
           $1, 'emergency_buzzer', 'en-IN', $2, $3, $4, 'published', false,
           $5::jsonb, now() + interval '24 hours', $6, $6, now(), now()
         )
         RETURNING id, created_at, expires_at`,
        [
          incidentId,
          fullTitle,
          body,
          recipients.rows[0].ids,
          JSON.stringify(sourceSummary),
          user.id,
        ],
      );
      noticeId = notice.rows[0].id;
      broadcastEvent = {
        id: notice.rows[0].id,
        notice_id: notice.rows[0].id,
        status: "published",
        created_at:
          notice.rows[0].created_at instanceof Date
            ? notice.rows[0].created_at.toISOString()
            : notice.rows[0].created_at,
        title: fullTitle,
        body,
        language: "en-IN",
        expires_at:
          notice.rows[0].expires_at instanceof Date
            ? notice.rows[0].expires_at.toISOString()
            : notice.rows[0].expires_at ?? null,
        source_summary: sourceSummary,
      };

      if (recipients.rows[0].count > 0) {
        await client.query(
          `INSERT INTO notification_deliveries(notice_id, user_id, channel, idempotency_key, status)
           SELECT $1::uuid, u.id, 'in_app', $1::text || ':' || u.id::text || ':in_app', 'queued'
             FROM app_users u
            WHERE u.is_active
           ON CONFLICT(idempotency_key) DO NOTHING`,
          [noticeId],
        );
      }
    }

    await client.query(
      `INSERT INTO audit_events(actor_user_id, actor_type, action, entity_type, entity_id, after_state, reason)
       VALUES($1, 'authority', $2, 'incident', $3, $4::jsonb, $5)`,
      [
        user.id,
        alert_all ? "responder.report_broadcast" : "responder.report_filed",
        incidentId,
        JSON.stringify({
          report_id: reportId,
          notice_id: noticeId,
          agency,
          station,
          category,
          severity,
          area: area ?? null,
          alert_sent: alert_all,
        }),
        alert_all
          ? `${agencyLabel} filed verified report and activated emergency broadcast`
          : `${agencyLabel} filed verified responder report`,
      ],
    );

    await client.query("COMMIT");
    if (alert_all && noticeId) {
      if (broadcastEvent) {
        emitBroadcast(broadcastEvent);
      }
      await sendPushToAll({
        title: fullTitle,
        body: description.slice(0, 200),
        url: source_url || `${publicOrigin}/reports/${reportId}`,
        tag: `safesos-${noticeId}`,
      });
    }
    return NextResponse.json(
      {
        data: {
          report_id: reportId,
          incident_id: incidentId,
          headline: fullTitle,
          agency,
          notice_id: noticeId,
          alert_sent: alert_all,
        },
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    await client?.query("ROLLBACK").catch(() => undefined);
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Responder report could not be saved.");
  } finally {
    client?.release();
  }
}
