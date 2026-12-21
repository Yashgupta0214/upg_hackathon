import type { PoolClient } from "pg";
import { NextResponse } from "next/server";
import { z } from "zod";
import { actor } from "../../../../../lib/authorization";
import { emitBroadcast } from "../../../../../lib/broadcast-bus";
import { database } from "../../../../../lib/db";
import { errorResponse } from "../../../../../lib/errors";
import { isWebPushConfigured, sendPushToAll } from "../../../../../lib/web-push";

const buzzerSchema = z.object({
  title: z.string().trim().min(3).max(200),
  message: z.string().trim().min(5).max(3000),
  area: z.string().trim().max(200).optional(),
  hazard_type: z
    .enum(["fire", "flood", "heatwave", "air_quality", "water_shortage", "weather", "public_safety", "traffic", "emergency"])
    .default("emergency"),
  severity: z.enum(["critical", "high", "moderate"]).default("high"),
  audience: z.enum(["everyone", "police", "fire", "police_and_fire"]).default("everyone"),
  source_url: z.string().trim().url().max(2048).refine(
    (value) => /^https?:\/\//i.test(value),
    "Link must start with http:// or https://",
  ).optional(),
}).strict();

const audienceConfig = {
  everyone: { prefix: "", noticeType: "emergency_buzzer" },
  police: { prefix: "[POLICE DISPATCH] ", noticeType: "responder_dispatch" },
  fire: { prefix: "[FIRE DISPATCH] ", noticeType: "responder_dispatch" },
  police_and_fire: { prefix: "[RESPONDER DISPATCH] ", noticeType: "responder_dispatch" },
} as const;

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

  const { title, message, area, hazard_type, severity, audience, source_url } = parsed.data;
  const { prefix, noticeType } = audienceConfig[audience];
  const noticeTitle = `${prefix}${title}`;
  const isPublicBroadcast = audience === "everyone";
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const publicOrigin =
    process.env.BETTER_AUTH_URL?.trim().replace(/\/$/, "") ||
    (forwardedProto && forwardedHost ? `${forwardedProto}://${forwardedHost}` : new URL(request.url).origin);
  const linkUrl = source_url || publicOrigin;
  const linkTitle = source_url ? "Open official / reference link" : "Open Surakshit SOS live dashboard";
  const issuedAt = new Date().toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });

  const bodyLines = [
    `Hazard: ${readable(hazard_type)} · Severity: ${severity.toUpperCase()}`,
    !isPublicBroadcast ? `Audience: ${readable(audience)}` : null,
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
    const recipients = isPublicBroadcast
      ? await client.query<{ ids: string[]; count: number }>(
        `SELECT COALESCE(array_agg(id ORDER BY id), '{}'::uuid[]) AS ids, count(*)::int AS count
           FROM app_users
          WHERE is_active`,
      )
      : { rows: [{ ids: [] as string[], count: 0 }] };
    const sourceSummary = [{ title: linkTitle, source_url: linkUrl }];
    const notice = await client.query<{ id: string; created_at: Date | string; expires_at: Date | string | null }>(
      `INSERT INTO notices(
         notice_type, language, title, body, target_user_ids, status, is_test, source_summary,
         expires_at, created_by, approved_by, approved_at, published_at
       ) VALUES(
         $1, 'en-IN', $2, $3, $4, 'published', false, $5::jsonb,
         now() + interval '24 hours', $6, $6, now(), now()
       )
       RETURNING id, created_at, expires_at`,
      [
        noticeType,
        noticeTitle,
        body,
        recipients.rows[0].ids,
        JSON.stringify(sourceSummary),
        user.id,
      ],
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
        JSON.stringify({
          audience,
          notice_type: noticeType,
          hazard_type,
          severity,
          area: area ?? null,
          link: linkUrl,
          registered_accounts: recipients.rows[0].count,
        }),
        isPublicBroadcast
          ? "Admin activated live emergency buzzer broadcast"
          : `Admin sent targeted dispatch (${audience})`,
      ],
    );

    const pushSubCountResult = isPublicBroadcast
      ? await client.query<{ count: number }>(`SELECT count(*)::int AS count FROM push_subscriptions`).catch(() => ({ rows: [{ count: 0 }] }))
      : { rows: [{ count: 0 }] };
    const pushSubscribers = pushSubCountResult.rows[0]?.count ?? 0;
    const pushConfigured = isWebPushConfigured();
    await client.query("COMMIT");
    if (isPublicBroadcast) {
      const createdAt =
        notice.rows[0].created_at instanceof Date
          ? notice.rows[0].created_at.toISOString()
          : notice.rows[0].created_at;
      const expiresAt =
        notice.rows[0].expires_at instanceof Date
          ? notice.rows[0].expires_at.toISOString()
          : notice.rows[0].expires_at ?? null;
      emitBroadcast({
        id: notice.rows[0].id,
        notice_id: notice.rows[0].id,
        status: "published",
        created_at: createdAt,
        title: noticeTitle,
        body,
        language: "en-IN",
        expires_at: expiresAt,
        source_summary: sourceSummary,
      });
      void sendPushToAll({
        title: noticeTitle,
        body: message.slice(0, 200),
        url: linkUrl,
        tag: `safesos-${notice.rows[0].id}`,
      });
    }
    return NextResponse.json(
      {
        data: {
          notice_id: notice.rows[0].id,
          created_at: notice.rows[0].created_at,
          audience,
          notice_type: noticeType,
          link: linkUrl,
          registered_accounts: recipients.rows[0].count,
          push_configured: pushConfigured,
          push_subscribers: pushSubscribers,
          broadcast: isPublicBroadcast,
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
