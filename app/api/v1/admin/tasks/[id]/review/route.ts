import { NextResponse } from "next/server";
import { z } from "zod";
import { actor } from "../../../../../../../lib/authorization";
import type { PoolClient } from "pg";
import { database } from "../../../../../../../lib/db";
import { errorResponse } from "../../../../../../../lib/errors";

const schema = z.object({
  decision: z.enum(["confirmed", "not_confirmed", "conflicting", "unable_to_check"]),
  reason: z.string().trim().min(3).max(1000),
}).strict();
export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await actor(request.headers);
  if (!user) return errorResponse(401, "UNAUTHORIZED", "Sign in first.");
  if (!["coordinator", "admin", "authority"].includes(user.role)) return errorResponse(403, "FORBIDDEN", "Coordinator review access required.");
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return errorResponse(400, "INVALID_ID", "Invalid task ID.");
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, "INVALID_REVIEW", "Review decision and reason are required.");
  let client: PoolClient | undefined;
  try {
    client = await database().connect();
    await client.query("BEGIN");
    const updated = await client.query(
      `UPDATE verification_tasks SET status='reviewed',review_decision=$2,review_reason=$3,reviewed_by=$4,reviewed_at=now()
       WHERE id=$1 AND status='submitted' AND response IS NOT NULL RETURNING id`,
      [id, parsed.data.decision, parsed.data.reason, user.id],
    );
    if (!updated.rowCount) {
      await client.query("ROLLBACK");
      return errorResponse(409, "INVALID_STATE", "Only a submitted task can be reviewed.");
    }
    await client.query(
      `INSERT INTO audit_events(actor_user_id,actor_type,action,entity_type,entity_id,after_state,reason)
       VALUES($1,'admin','verification_task.reviewed','verification_task',$2,$3::jsonb,$4)`,
      [user.id, id, JSON.stringify({ status: "reviewed", decision: parsed.data.decision }), parsed.data.reason],
    );
    await client.query("COMMIT");
    return NextResponse.json({ data: { task_id: id, status: "reviewed", decision: parsed.data.decision } });
  } catch {
    await client?.query("ROLLBACK").catch(() => undefined);
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Task review could not be saved.");
  } finally {
    client?.release();
  }
}
