import type { PoolClient } from "pg";
import { NextResponse } from "next/server";
import { z } from "zod";
import { actor } from "../../../../../../../lib/authorization";
import { emitBroadcast, type BroadcastEvent } from "../../../../../../../lib/broadcast-bus";
import { database } from "../../../../../../../lib/db";
import { errorResponse } from "../../../../../../../lib/errors";
import { sendPushToAll } from "../../../../../../../lib/web-push";

const schema = z.object({
  decision: z.enum(["verify", "reject", "assign"]),
  assignee_id: z.string().uuid().optional(),
  assigned_role: z.enum(["police", "fire", "ambulance"]).optional(),
  reason: z.string().trim().min(3).max(1000),
}).strict();

export const runtime = "nodejs";

function readableCategory(category: string): string {
  return category.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function reportHeadline(category: string, description: string): string {
  const label = readableCategory(category);
  const cleaned = description
    .replace(/^location note:\s*[^\n]*\n*/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return `${label} report`;
  const max = 75;
  const snippet = cleaned.length > max
    ? `${cleaned.slice(0, max).replace(/\s+\S*$/, "").trimEnd() || cleaned.slice(0, max).trimEnd()}…`
    : cleaned;
  return snippet.toLowerCase().startsWith(label.toLowerCase())
    ? snippet
    : `${label} — ${snippet}`;
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await actor(request.headers);
  if (!user) return errorResponse(401, "UNAUTHORIZED", "Sign in first.");
  if (!["coordinator", "admin", "authority"].includes(user.role)) return errorResponse(403, "FORBIDDEN", "Coordinator access required.");

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return errorResponse(400, "INVALID_ID", "Invalid report ID.");
  const input = schema.safeParse(await request.json().catch(() => null));
  if (!input.success) return errorResponse(400, "INVALID_DECISION", "Decision is invalid.");
  if (input.data.decision === "assign" && !input.data.assignee_id && !input.data.assigned_role) {
    return errorResponse(400, "ASSIGNEE_REQUIRED", "Select Police, Fire, Ambulance, or a verifier.");
  }

  let client: PoolClient | undefined;
  try {
    client = await database().connect();
    await client.query("BEGIN");
    const report = await client.query<{
      id: string;
      incident_id: string;
      report_status: string;
      category: string;
      description: string;
      observed_at: Date | string | null;
      latitude: number | string;
      longitude: number | string;
    }>(
      `SELECT r.id,r.incident_id,r.report_status,r.category,r.description,r.observed_at,
              ST_Y(r.geom::geometry) AS latitude,ST_X(r.geom::geometry) AS longitude
         FROM incident_reports r
        WHERE r.id=$1
        FOR UPDATE`,
      [id],
    );
    if (!report.rowCount) {
      await client.query("ROLLBACK");
      return errorResponse(404, "NOT_FOUND", "Report not found.");
    }
    const current = report.rows[0];
    if (input.data.decision === "verify" && current.report_status === "verified") {
      await client.query("ROLLBACK");
      return errorResponse(409, "ALREADY_VERIFIED", "This report was already approved and notified.");
    }
    if (input.data.decision === "verify" && !["submitted", "under_review"].includes(current.report_status)) {
      await client.query("ROLLBACK");
      return errorResponse(409, "INVALID_STATE", "Only a submitted or under-review report can be approved.");
    }

    const status = input.data.decision === "verify" ? "verified" : input.data.decision === "reject" ? "rejected" : "under_review";
    const headline = input.data.decision === "verify" ? reportHeadline(current.category, current.description) : null;
    await client.query(`UPDATE incident_reports SET report_status=$2 WHERE id=$1`, [id, status]);
    await client.query(
      `UPDATE incidents
          SET status=$2::text,verification_state=$3::text,
              title=CASE WHEN $3::text='verified' THEN $4::text ELSE title END,
              verified_at=CASE WHEN $3::text='verified' THEN now() ELSE verified_at END,
              updated_at=now()
        WHERE id=$1::uuid`,
      [current.incident_id, input.data.decision === "assign" ? "assigned" : status, input.data.decision === "verify" ? "verified" : input.data.decision === "reject" ? "rejected" : "under_review", headline],
    );

    let notification: { noticeId: string; recipients: number; pushRecipients: number } | undefined;
    let broadcastEvent: BroadcastEvent | undefined;
    if (input.data.decision === "assign") {
      await client.query(
        `INSERT INTO verification_tasks(incident_id,assigned_to,assigned_role,created_by,task_type,prompt,status)
         VALUES($1,$2,$3,$4,'report_verification',$5,'open')`,
        [
          current.incident_id,
          input.data.assignee_id ?? user.id,
          input.data.assigned_role ?? null,
          user.id,
          input.data.reason,
        ],
      );
    }

    if (input.data.decision === "verify") {
      const recipients = await client.query<{ ids: string[]; count: number }>(
        `SELECT COALESCE(array_agg(id ORDER BY id),'{}'::uuid[]) AS ids,count(*)::int AS count
           FROM app_users WHERE is_active`,
      );
      const residentIds = recipients.rows[0].ids;
      const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
      const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
      const publicOrigin =
        process.env.BETTER_AUTH_URL?.trim().replace(/\/$/, "") ||
        (forwardedProto && forwardedHost ? `${forwardedProto}://${forwardedHost}` : new URL(request.url).origin);
      const reportUrl = `${publicOrigin}/reports/${id}`;
      const category = readableCategory(current.category);
      const observedAt = current.observed_at
        ? new Date(current.observed_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })
        : "Not provided";
      const latitude = Number(current.latitude).toFixed(3);
      const longitude = Number(current.longitude).toFixed(3);
      const title = headline ?? `${category} report verified`;
      const body = `${category} community report approved by a Surakshit SOS administrator.\n\nWhat happened: ${current.description}\n\nApproximate location: ${latitude}, ${longitude}\nObserved at: ${observedAt}\n\nThis is an admin-reviewed community report, not an official agency warning. Open the linked report for details and follow official instructions.`;
      const sourceSummary = [{ title: "View verified Surakshit SOS report", source_url: reportUrl }];
      const notice = await client.query<{ id: string; created_at: Date | string; expires_at: Date | string | null }>(
        `INSERT INTO notices(
           incident_id,notice_type,language,title,body,target_user_ids,status,is_test,source_summary,
           created_by,approved_by,approved_at,published_at
         ) VALUES($1,'verified_community_report','en-IN',$2,$3,$4,'published',false,$5::jsonb,$6,$6,now(),now())
         RETURNING id, created_at, expires_at`,
        [current.incident_id, title, body, residentIds, JSON.stringify(sourceSummary), user.id],
      );
      broadcastEvent = {
        id: notice.rows[0].id,
        notice_id: notice.rows[0].id,
        status: "published",
        created_at:
          notice.rows[0].created_at instanceof Date
            ? notice.rows[0].created_at.toISOString()
            : notice.rows[0].created_at,
        title,
        body,
        language: "en-IN",
        expires_at:
          notice.rows[0].expires_at instanceof Date
            ? notice.rows[0].expires_at.toISOString()
            : notice.rows[0].expires_at ?? null,
        source_summary: sourceSummary,
      };
      await client.query(
        `INSERT INTO notification_deliveries(notice_id,user_id,channel,idempotency_key,status,delivered_at)
         SELECT $1::uuid,u.id,'in_app',$1::text||':'||u.id::text||':in_app','delivered',now()
           FROM app_users u
          WHERE u.is_active
         ON CONFLICT(idempotency_key) DO NOTHING`,
        [notice.rows[0].id],
      );
      const pushRecipients = await client.query<{ count: number }>(
        `SELECT count(DISTINCT u.id)::int AS count
           FROM app_users u
           JOIN notification_preferences p ON p.user_id=u.id AND p.web_push_enabled
           JOIN push_subscriptions s ON s.user_id=u.id
          WHERE u.is_active`,
      );
      await client.query(
        `INSERT INTO notification_deliveries(notice_id,user_id,channel,idempotency_key,status)
         SELECT $1::uuid,u.id,'web_push',$1::text||':'||u.id::text||':web_push','queued'
           FROM app_users u
           JOIN notification_preferences p ON p.user_id=u.id AND p.web_push_enabled
           JOIN push_subscriptions s ON s.user_id=u.id
          WHERE u.is_active
         ON CONFLICT(idempotency_key) DO NOTHING`,
        [notice.rows[0].id],
      );
      await client.query(
        `INSERT INTO audit_events(actor_user_id,actor_type,action,entity_type,entity_id,after_state,reason)
         VALUES($1,'admin','notice.queued_from_verified_report','notice',$2,$3::jsonb,$4)`,
        [user.id, notice.rows[0].id, JSON.stringify({ report_id: id, recipient_count: recipients.rows[0].count, web_push_recipient_count: pushRecipients.rows[0].count }), input.data.reason],
      );
      notification = { noticeId: notice.rows[0].id, recipients: recipients.rows[0].count, pushRecipients: pushRecipients.rows[0].count };
    }

    await client.query(
      `INSERT INTO audit_events(actor_user_id,actor_type,action,entity_type,entity_id,before_state,after_state,reason)
       VALUES($1,'admin','report.decision','incident_report',$2,$3::jsonb,$4::jsonb,$5)`,
      [user.id, id, JSON.stringify({ status: current.report_status }), JSON.stringify({ status, ...(notification ? { notification_id: notification.noticeId, recipients: notification.recipients } : {}) }), input.data.reason],
    );
    await client.query("COMMIT");
    if (notification && headline) {
      if (broadcastEvent) {
        emitBroadcast(broadcastEvent);
      }
      const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
      const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
      const publicOrigin =
        process.env.BETTER_AUTH_URL?.trim().replace(/\/$/, "") ||
        (forwardedProto && forwardedHost ? `${forwardedProto}://${forwardedHost}` : new URL(request.url).origin);
      void sendPushToAll({
        title: headline,
        body: current.description.slice(0, 200),
        url: `${publicOrigin}/reports/${id}`,
        tag: `safesos-${notification.noticeId}`,
      });
    }
    return NextResponse.json({ data: { report_id: id, status, ...(notification ? { notification } : {}) } });
  } catch {
    await client?.query("ROLLBACK").catch(() => undefined);
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Decision could not be saved.");
  } finally {
    client?.release();
  }
}
