import { timingSafeEqual } from "node:crypto";
import type { PoolClient } from "pg";
import { NextResponse } from "next/server";
import { z } from "zod";
import { actor } from "./authorization";
import { database } from "./db";
import { errorResponse } from "./errors";

const reasonSchema = z.object({ reason: z.string().trim().min(3).max(1000) }).strict();
const approverRoles = ["coordinator", "admin", "authority"];
export type NoticeAction = "submit" | "approve" | "reject" | "queue" | "publish" | "cancel";

function isDeliveryWorker(request: Request): boolean {
  const secret = process.env.DELIVERY_WORKER_SECRET;
  if (!secret || secret.length < 32) return false;
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !/^Bearer\s+/i.test(authHeader)) return false;
  const supplied = authHeader.replace(/^Bearer\s+/i, "");
  if (!supplied) return false;
  const expectedBuffer = Buffer.from(secret);
  const suppliedBuffer = Buffer.from(supplied);
  return expectedBuffer.length === suppliedBuffer.length && timingSafeEqual(expectedBuffer, suppliedBuffer);
}

export async function noticeAction(request: Request, id: string, action: NoticeAction) {
  const worker = action === "publish" && isDeliveryWorker(request);
  const user = worker ? null : await actor(request.headers);
  if (!worker && !user) return errorResponse(401, "UNAUTHORIZED", "Sign in first.");
  if (!worker && !approverRoles.includes(user!.role)) return errorResponse(403, "FORBIDDEN", "Coordinator access required.");
  if (action === "publish" && !worker) return errorResponse(401, "WORKER_AUTH_REQUIRED", "Only the configured delivery worker can confirm publication.");
  if (!z.string().uuid().safeParse(id).success) return errorResponse(400, "INVALID_ID", "Invalid notice ID.");

  let reason: string | null = null;
  if (action !== "submit" && action !== "publish") {
    const input = reasonSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) return errorResponse(400, "REASON_REQUIRED", "Provide a reason.");
    reason = input.data.reason;
  }

  let client: PoolClient | undefined;
  try {
    client = await database().connect();
    await client.query("BEGIN");
    const current = await client.query(
      `SELECT id,status,is_test,expires_at,target_user_ids,approved_by,approved_at
       FROM notices WHERE id=$1 FOR UPDATE`, [id],
    );
    if (!current.rowCount) {
      await client.query("ROLLBACK");
      return errorResponse(404, "NOT_FOUND", "Notice not found.");
    }
    const notice = current.rows[0];
    const unexpired = !notice.expires_at || new Date(notice.expires_at).getTime() > Date.now();
    const transitions: Record<NoticeAction, { from: string; to: string }> = {
      submit: { from: "draft", to: "pending_approval" },
      approve: { from: "pending_approval", to: "approved" },
      reject: { from: "pending_approval", to: "rejected" },
      queue: { from: "approved", to: "queued" },
      publish: { from: "queued", to: "published" },
      cancel: { from: notice.status, to: "cancelled" },
    };
    const transition = transitions[action];
    const cancelAllowed = ["draft", "pending_approval", "approved", "queued", "published"].includes(notice.status);
    if (notice.status !== transition.from || (action === "cancel" && !cancelAllowed)) {
      await client.query("ROLLBACK");
      return errorResponse(409, "INVALID_STATE", `Notice cannot ${action} from status '${notice.status}'.`);
    }
    if ((action === "queue" || action === "publish") && (notice.is_test || !unexpired)) {
      await client.query("ROLLBACK");
      return errorResponse(409, "INVALID_STATE", "Test or expired notices cannot be delivered.");
    }
    if ((action === "queue" || action === "publish") && (!notice.approved_by || !notice.approved_at)) {
      await client.query("ROLLBACK");
      return errorResponse(409, "APPROVAL_REQUIRED", "A recorded human approval is required before delivery.");
    }

    const update = action === "approve"
      ? await client.query(`UPDATE notices SET status='approved',approved_by=$2,approved_at=now(),updated_at=now() WHERE id=$1 RETURNING id,status`, [id, user!.id])
      : await client.query(`UPDATE notices SET status=$2,published_at=CASE WHEN $2='published' THEN now() ELSE published_at END,updated_at=now() WHERE id=$1 RETURNING id,status`, [id, transition.to]);

    if (action === "queue") {
      await client.query(
        `INSERT INTO notification_deliveries(notice_id,user_id,channel,idempotency_key,status)
         SELECT $1::uuid,u.id,'in_app',$1::text||':'||u.id::text||':in_app','delivered'
         FROM notices n JOIN app_users u ON u.is_active
         WHERE n.id=$1 AND (
           u.id=ANY(coalesce(n.target_user_ids,'{}'::uuid[]))
           OR (coalesce(cardinality(n.target_user_ids),0)=0 AND EXISTS (
             SELECT 1 FROM saved_locations l WHERE l.user_id=u.id AND ST_Intersects(n.target_geometry,l.geom)
           ))
         )
         ON CONFLICT(idempotency_key) DO NOTHING`, [id],
      );
      await client.query(`UPDATE notification_deliveries SET delivered_at=now()
        WHERE notice_id=$1 AND channel='in_app' AND status='delivered' AND delivered_at IS NULL`, [id]);
      await client.query(
        `INSERT INTO notification_deliveries(notice_id,user_id,channel,idempotency_key,status)
         SELECT n.id,u.id,'web_push',n.id::text||':'||u.id::text||':web_push','queued'
         FROM notices n JOIN app_users u ON u.is_active
         JOIN notification_preferences p ON p.user_id=u.id AND p.web_push_enabled
         WHERE n.id=$1 AND (
           u.id=ANY(coalesce(n.target_user_ids,'{}'::uuid[]))
           OR (coalesce(cardinality(n.target_user_ids),0)=0 AND EXISTS (
             SELECT 1 FROM saved_locations l WHERE l.user_id=u.id AND ST_Intersects(n.target_geometry,l.geom)
           ))
         )
           AND (coalesce(cardinality(p.hazard_types),0)=0 OR n.notice_type=ANY(p.hazard_types))
           AND EXISTS(SELECT 1 FROM push_subscriptions s WHERE s.user_id=u.id)
         ON CONFLICT(idempotency_key) DO NOTHING`, [id],
      );
    }
    if (action === "cancel") {
      await client.query(`UPDATE notification_deliveries SET status='expired' WHERE notice_id=$1 AND status='queued'`, [id]);
    }
    const actorType = worker ? "system" : user!.role === "authority" ? "authority" : "admin";
    await client.query(
      `INSERT INTO audit_events(actor_user_id,actor_type,action,entity_type,entity_id,before_state,after_state,reason)
       VALUES($1,$2,$3,'notice',$4,$5::jsonb,$6::jsonb,$7)`,
      [user?.id ?? null, actorType, `notice.${action}`, id, JSON.stringify({ status: notice.status }), JSON.stringify({ status: transition.to }), reason ?? (worker ? "Delivery adapter confirmed publication." : null)],
    );
    await client.query("COMMIT");
    return NextResponse.json({ data: { ...update.rows[0], previous_status: notice.status } });
  } catch {
    await client?.query("ROLLBACK").catch(() => {});
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Notice action failed.");
  } finally {
    client?.release();
  }
}

export async function handleNoticeAction(
  request: Request,
  context: { params: Promise<{ id: string }> },
  action: NoticeAction,
) {
  const { id } = await context.params;
  return noticeAction(request, id, action);
}
