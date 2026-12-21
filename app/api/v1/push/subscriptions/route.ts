import { NextResponse } from "next/server";
import { z } from "zod";
import { actor } from "../../../../../lib/authorization";
import { database } from "../../../../../lib/db";
import { errorResponse } from "../../../../../lib/errors";
import { webPushPublicKey } from "../../../../../lib/web-push";

export const runtime = "nodejs";
const schema = z.object({
  endpoint: z.string().url().max(2048),
  keys: z.object({ p256dh: z.string().min(32).max(256), auth: z.string().min(16).max(256) }).strict(),
}).strict();

function safePushEndpoint(value: string) {
  try {
    const url = new URL(value);
    const allowedHosts = ["fcm.googleapis.com", "android.googleapis.com", "updates.push.services.mozilla.com", "push.services.mozilla.com", "web.push.apple.com", "notify.windows.com"];
    return url.protocol === "https:" && !url.username && !url.password && allowedHosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
  } catch { return false; }
}

export async function POST(req: Request) {
  const user = await actor(req.headers);
  if (!user) return errorResponse(401, "UNAUTHORIZED", "Sign in first.");
  if (!webPushPublicKey()) return errorResponse(503, "PUSH_NOT_CONFIGURED", "Browser notifications are not configured on this server.");
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !safePushEndpoint(parsed.data.endpoint)) return errorResponse(400, "INVALID_SUBSCRIPTION", "The browser push subscription is invalid or unsupported.");
  try {
    await database().query(`
      INSERT INTO push_subscriptions(user_id,endpoint,p256dh_key,auth_key)
      VALUES($1,$2,$3,$4)
      ON CONFLICT(endpoint) DO UPDATE SET user_id=EXCLUDED.user_id,p256dh_key=EXCLUDED.p256dh_key,auth_key=EXCLUDED.auth_key,created_at=now()
    `, [user.id, parsed.data.endpoint, parsed.data.keys.p256dh, parsed.data.keys.auth]);
    await database().query(`INSERT INTO notification_preferences(user_id,web_push_enabled) VALUES($1,true)
      ON CONFLICT(user_id) DO UPDATE SET web_push_enabled=true,updated_at=now()`, [user.id]);
    return NextResponse.json({ data: { registered: true } }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch { return errorResponse(503, "SERVICE_UNAVAILABLE", "Push subscription could not be saved."); }
}

export async function DELETE(req: Request) {
  const user = await actor(req.headers);
  if (!user) return errorResponse(401, "UNAUTHORIZED", "Sign in first.");
  const parsed = z.object({ endpoint: z.string().url().max(2048) }).strict().safeParse(await req.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, "INVALID_SUBSCRIPTION", "A valid browser endpoint is required.");
  try {
    await database().query("DELETE FROM push_subscriptions WHERE user_id=$1 AND endpoint=$2", [user.id, parsed.data.endpoint]);
    const remaining = await database().query("SELECT 1 FROM push_subscriptions WHERE user_id=$1 LIMIT 1", [user.id]);
    if (!remaining.rowCount) await database().query("UPDATE notification_preferences SET web_push_enabled=false,updated_at=now() WHERE user_id=$1", [user.id]);
    return NextResponse.json({ data: { removed: true } }, { headers: { "Cache-Control": "no-store" } });
  } catch { return errorResponse(503, "SERVICE_UNAVAILABLE", "Push subscription could not be removed."); }
}
