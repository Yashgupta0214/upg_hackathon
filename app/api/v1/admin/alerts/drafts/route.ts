import { NextResponse } from "next/server";
import { z } from "zod";
import { actor } from "../../../../../../lib/authorization";
import type { PoolClient } from "pg";
import { database } from "../../../../../../lib/db";
import { errorResponse } from "../../../../../../lib/errors";

const schema = z.object({
  notice_type: z.string().min(1).max(64), language: z.string().min(2).max(35),
  title: z.string().trim().min(3).max(200), body: z.string().trim().min(5).max(5000),
  alert_id: z.string().uuid().optional(), incident_id: z.string().uuid().optional(),
  source_url: z.string().trim().url().max(2048).refine((value) => /^https?:\/\//i.test(value), "Source must use HTTP or HTTPS.").optional(),
  expires_at: z.string().datetime({ offset: true }).optional(), is_test: z.boolean().default(false),
  source_summary: z.array(z.record(z.string(), z.unknown())).max(20).default([]),
  target_user_ids: z.array(z.string().uuid()).max(5000).optional(),
}).strict();
export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await actor(request.headers);
  if (!user) return errorResponse(401, "UNAUTHORIZED", "Sign in first.");
  if (!["coordinator", "admin", "authority"].includes(user.role)) return errorResponse(403, "FORBIDDEN", "Coordinator access required.");
  try {
    const result = await database().query(
      `SELECT id,notice_type,language,title,body,source_summary,status,is_test,expires_at,created_at,updated_at,approved_at,published_at,
       COALESCE(cardinality(target_user_ids),0) AS target_count
       FROM notices ORDER BY created_at DESC LIMIT 100`,
    );
    return NextResponse.json({ data: result.rows }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Notice drafts are temporarily unavailable.");
  }
}

export async function POST(request: Request) {
  const user = await actor(request.headers);
  if (!user) return errorResponse(401, "UNAUTHORIZED", "Sign in first.");
  if (!["coordinator", "admin", "authority"].includes(user.role)) return errorResponse(403, "FORBIDDEN", "Coordinator access required.");
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, "INVALID_NOTICE", "Notice draft is invalid.");
  let client: PoolClient | undefined;
  try {
    client = await database().connect();
    await client.query("BEGIN");
    const notice = await client.query(
      `INSERT INTO notices(notice_type,language,title,body,alert_id,incident_id,expires_at,is_test,source_summary,target_user_ids,created_by,status)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,'draft') RETURNING id,status,created_at`,
      [parsed.data.notice_type, parsed.data.language, parsed.data.title, parsed.data.body, parsed.data.alert_id ?? null,
        parsed.data.incident_id ?? null, parsed.data.expires_at ?? null, parsed.data.is_test,
        JSON.stringify([
          ...parsed.data.source_summary,
          ...(parsed.data.source_url ? [{ title: "Official information", source_url: parsed.data.source_url }] : []),
        ]), parsed.data.target_user_ids ?? null, user.id],
    );
    await client.query(
      `INSERT INTO audit_events(actor_user_id,actor_type,action,entity_type,entity_id,after_state)
       VALUES($1,'admin','notice.drafted','notice',$2,$3::jsonb)`,
      [user.id, notice.rows[0].id, JSON.stringify({ status: "draft", is_test: parsed.data.is_test })],
    );
    await client.query("COMMIT");
    return NextResponse.json({ data: notice.rows[0] }, { status: 201 });
  } catch {
    await client?.query("ROLLBACK").catch(() => undefined);
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Notice draft could not be saved.");
  } finally {
    client?.release();
  }
}
