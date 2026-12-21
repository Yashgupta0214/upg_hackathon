import type { PoolClient } from "pg";
import { NextResponse } from "next/server";
import { z } from "zod";
import { actor } from "../../../../../lib/authorization";
import { database } from "../../../../../lib/db";
import { errorResponse } from "../../../../../lib/errors";

const buzzerSchema = z.object({
  title: z.string().trim().min(3).max(200),
  message: z.string().trim().min(5).max(3000),
  area: z.string().trim().max(200).optional(),
  hazard_type: z
    .enum(["fire", "flood", "heatwave", "air_quality", "water_shortage", "weather", "public_safety", "traffic", "emergency"])
    .default("emergency"),
  severity: z.enum(["critical", "high", "moderate"]).default("high"),
  source_url: z.string().trim().url().max(2048).refine(
    (value) => /^https?:\/\//i.test(value),
    "Link must start with http:// or https://",
  ).optional(),
}).strict();

export const runtime = "nodejs";

function readable(value: string): string {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export async function POST(request: Request) {
  const user = await actor(request.headers);
  if (!user) return errorResponse(401, "UNAUTHORIZED", "Unlock the admin desk first.");
  if (!["coordinator", "admin", "authority"].includes(user.role)) {
    return errorResponse(403, "FORBIDDEN", "Coordinator or admin access required.");
  }

  const parsed = buzzerSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return errorResponse(400, "INVALID_BUZZER_ALERT", "Provide an alert title (3+ chars) and details (5+ chars).");
  }

  const { title, message, area, hazard_type, severity, source_url } = parsed.data;
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const publicOrigin =
    process.env.BETTER_AUTH_URL?.trim().replace(/\/$/, "") ||
    (forwardedProto && forwardedHost ? `${forwardedProto}://${forwardedHost}` : new URL(request.url).origin);
  const linkUrl = source_url || publicOrigin;
  const linkTitle = source_url ? "Open official / reference link" : "Open SafeSOS live dashboard";
  const issuedAt = new Date().toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });

  const bodyLines = [
    `Hazard: ${readable(hazard_type)} · Severity: ${severity.toUpperCase()}`,
    area ? `Affected area: ${area}` : null,
    `Issued: ${issuedAt} IST`,
    "",
    message,
    "",
    `For immediate life-threatening emergencies, call 112.`,
  ].filter((line): line is string => line !== null);
  const body = bodyLines.join("\n");

  let client: PoolClient | undefined;
  try {
    client = await database().connect();
    await client.query("BEGIN");
    const recipients = await client.query<{ ids: string[]; count: number }>(
      `SELECT COALESCE(array_agg(id ORDER BY id), '{}'::uuid[]) AS ids, count(*)::int AS count
         FROM app_users
        WHERE is_active`,
    );
    const notice = await client.query<{ id: string; created_at: string }>(
      `INSERT INTO notices(
         notice_type, language, title, body, target_user_ids, status, is_test, source_summary,
         expires_at, created_by, approved_by, approved_at, published_at
       ) VALUES(
         'emergency_buzzer', 'en-IN', $1, $2, $3, 'published', false, $4::jsonb,
         now() + interval '24 hours', $5, $5, now(), now()
       )
       RETURNING id, created_at`,
      [title, body, recipients.rows[0].ids, JSON.stringify([{ title: linkTitle, source_url: linkUrl }]), user.id],
    );

    if (recipients.rows[0].count > 0) {
      await client.query(
        `INSERT INTO notification_deliveries(notice_id, user_id, channel, idempotency_key, status)
         SELECT $1::uuid, u.id, 'in_app', $1::text || ':' || u.id::text || ':in_app', 'queued'
           FROM app_users u
          WHERE u.is_active
         ON CONFLICT(idempotency_key) DO NOTHING`,
        [notice.rows[0].id],
      );
    }

    await client.query(
      `INSERT INTO audit_events(actor_user_id, actor_type, action, entity_type, entity_id, after_state, reason)
       VALUES($1, 'admin', 'buzzer.broadcast', 'notice', $2, $3::jsonb, $4)`,
      [
        user.id,
        notice.rows[0].id,
        JSON.stringify({ hazard_type, severity, area: area ?? null, link: linkUrl, registered_accounts: recipients.rows[0].count }),
        "Admin activated live emergency buzzer broadcast",
      ],
    );

    await client.query("COMMIT");
    return NextResponse.json(
      {
        data: {
          notice_id: notice.rows[0].id,
          created_at: notice.rows[0].created_at,
          link: linkUrl,
          registered_accounts: recipients.rows[0].count,
          broadcast: true,
        },
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    await client?.query("ROLLBACK").catch(() => undefined);
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Live buzzer alert could not be sent.");
  } finally {
    client?.release();
  }
}
