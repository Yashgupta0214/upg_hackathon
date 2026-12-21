import webpush from "web-push";
import { database } from "./db";

export function isWebPushConfigured() {
  return Boolean(
    process.env.WEB_PUSH_VAPID_PUBLIC_KEY &&
      process.env.WEB_PUSH_VAPID_PRIVATE_KEY &&
      process.env.WEB_PUSH_VAPID_SUBJECT,
  );
}

export function configureWebPush() {
  const publicKey = process.env.WEB_PUSH_VAPID_PUBLIC_KEY;
  const privateKey = process.env.WEB_PUSH_VAPID_PRIVATE_KEY;
  const subject = process.env.WEB_PUSH_VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) {
    console.warn("[web-push] Incomplete VAPID env vars:", {
      hasPublicKey: Boolean(publicKey),
      hasPrivateKey: Boolean(privateKey),
      hasSubject: Boolean(subject),
    });
    return false;
  }
  webpush.setVapidDetails(subject, publicKey, privateKey);
  return true;
}

export function webPushPublicKey() {
  return process.env.WEB_PUSH_VAPID_PUBLIC_KEY || null;
}

export type PushPayload = {
  title: string;
  body: string;
  url: string;
  tag: string;
};

export async function sendPushToAll(payload: PushPayload): Promise<{ configured: boolean; total: number; sent: number; failed: number }> {
  if (!configureWebPush()) return { configured: false, total: 0, sent: 0, failed: 0 };
  let sent = 0;
  let failed = 0;
  let total = 0;
  try {
    const pool = database();
    const subs = await pool.query<{ id: string; endpoint: string; p256dh_key: string; auth_key: string }>(
      `SELECT id, endpoint, p256dh_key, auth_key FROM push_subscriptions LIMIT 500`,
    );
    total = subs.rows.length;
    if (total === 0) {
      console.warn("[web-push] No push subscriptions registered.");
      return { configured: true, total: 0, sent: 0, failed: 0 };
    }
    const body = JSON.stringify({
      title: payload.title.slice(0, 120),
      body: payload.body.slice(0, 500),
      url: payload.url,
      tag: payload.tag.slice(0, 120),
    });
    const results = await Promise.allSettled(
      subs.rows.map(async (sub) => {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh_key, auth: sub.auth_key } },
            body,
            { TTL: 3600, urgency: "high" },
          );
          await pool.query(`UPDATE push_subscriptions SET last_success_at = now() WHERE id = $1`, [sub.id]).catch(() => {});
          return true;
        } catch (err: unknown) {
          const status = (err as { statusCode?: number })?.statusCode;
          console.warn("[web-push] sendNotification failed:", { status, message: err instanceof Error ? err.message : String(err) });
          if (status === 404 || status === 410) {
            await pool.query(`DELETE FROM push_subscriptions WHERE id = $1`, [sub.id]).catch(() => {});
          }
          throw err;
        }
      }),
    );
    for (const r of results) {
      if (r.status === "fulfilled") sent += 1;
      else failed += 1;
    }
  } catch (err) {
    console.warn("[web-push] sendPushToAll error:", err instanceof Error ? err.message : String(err));
  }
  return { configured: true, total, sent, failed };
}
