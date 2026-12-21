import { NextResponse } from "next/server";
import { z } from "zod";
import { actor } from "../../../../../lib/authorization";
import { database } from "../../../../../lib/db";
import { errorResponse } from "../../../../../lib/errors";
import { webPushPublicKey } from "../../../../../lib/web-push";

export const runtime = "nodejs";
const PUBLIC_PUSH_EMAIL = "public-push@safesos.local";
const schema = z.object({
  endpoint: z.string().url().max(2048),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({ p256dh: z.string().min(32).max(256), auth: z.string().min(16).max(256) }),
});

function safePushEndpoint(value: string) {
  try {
    const url = new URL(value);
    const allowedHosts = [
      "fcm.googleapis.com",
      "android.googleapis.com",
      "updates.push.services.mozilla.com",
      "push.services.mozilla.com",
      "web.push.apple.com",
      "notify.windows.com",
      "wns.windows.com",
    ];
    return url.protocol === "https:" && !url.username && !url.password && allowedHosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
  } catch { return false; }
}

async function resolvePushOwnerId(headers: Headers): Promise<string> {
  const user = await actor(headers).catch(() => null);
  if (user) return user.id;
  const pool = database();
  const existing = await pool.query<{ id: string }>(`SELECT id FROM app_users WHERE email = $1 LIMIT 1`, [PUBLIC_PUSH_EMAIL]);
  if (existing.rowCount && existing.rows[0]) return existing.rows[0].id;
  const inserted = await pool.query<{ id: string }>(
    `INSERT INTO app_users(id, display_name, email, role, is_active)
     VALUES(gen_random_uuid(), 'Public device subscriber', $1, 'resident', true)
     ON CONFLICT (email) DO UPDATE SET is_active = true
     RETURNING id`,
    [PUBLIC_PUSH_EMAIL],
  );
  return inserted.rows[0].id;
}

export async function POST(req: Request) {
  if (!webPushPublicKey()) return errorResponse(503, "PUSH_NOT_CONFIGURED", "Browser notifications are not configured on this server.");
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !safePushEndpoint(parsed.data.endpoint)) return errorResponse(400, "INVALID_SUBSCRIPTION", "The browser push subscription is invalid or unsupported.");
  try {
    const ownerId = await resolvePushOwnerId(req.headers);
    await database().query(`
      INSERT INTO push_subscriptions(user_id,endpoint,p256dh_key,auth_key)
      VALUES($1,$2,$3,$4)
      ON CONFLICT(endpoint) DO UPDATE SET user_id=EXCLUDED.user_id,p256dh_key=EXCLUDED.p256dh_key,auth_key=EXCLUDED.auth_key,created_at=now()
    `, [ownerId, parsed.data.endpoint, parsed.data.keys.p256dh, parsed.data.keys.auth]);
    await database().query(`INSERT INTO notification_preferences(user_id,web_push_enabled) VALUES($1,true)
      ON CONFLICT(user_id) DO UPDATE SET web_push_enabled=true,updated_at=now()`, [ownerId]);
    return NextResponse.json({ data: { registered: true } }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch { return errorResponse(503, "SERVICE_UNAVAILABLE", "Push subscription could not be saved."); }
}

export async function DELETE(req: Request) {
  const parsed = z.object({ endpoint: z.string().url().max(2048) }).strict().safeParse(await req.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, "INVALID_SUBSCRIPTION", "A valid browser endpoint is required.");
  try {
    const user = await actor(req.headers).catch(() => null);
    if (user) {
      await database().query("DELETE FROM push_subscriptions WHERE user_id=$1 AND endpoint=$2", [user.id, parsed.data.endpoint]);
      const remaining = await database().query("SELECT 1 FROM push_subscriptions WHERE user_id=$1 LIMIT 1", [user.id]);
      if (!remaining.rowCount) await database().query("UPDATE notification_preferences SET web_push_enabled=false,updated_at=now() WHERE user_id=$1", [user.id]);
    } else {
      await database().query("DELETE FROM push_subscriptions WHERE endpoint=$1 AND user_id IN (SELECT id FROM app_users WHERE email=$2)", [parsed.data.endpoint, PUBLIC_PUSH_EMAIL]);
    }
    return NextResponse.json({ data: { removed: true } }, { headers: { "Cache-Control": "no-store" } });
  } catch { return errorResponse(503, "SERVICE_UNAVAILABLE", "Push subscription could not be removed."); }
}
