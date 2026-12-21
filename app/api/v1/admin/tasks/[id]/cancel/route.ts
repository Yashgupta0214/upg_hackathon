import { NextResponse } from "next/server";
import { z } from "zod";
import { actor } from "../../../../../../../lib/authorization";
import type { PoolClient } from "pg";
import { database } from "../../../../../../../lib/db";
import { errorResponse } from "../../../../../../../lib/errors";

const schema = z.object({ reason: z.string().trim().min(3).max(1000) }).strict();
export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await actor(request.headers);
  if (!user) return errorResponse(401, "UNAUTHORIZED", "Sign in first.");
  if (!["coordinator", "admin", "authority"].includes(user.role)) return errorResponse(403, "FORBIDDEN", "Coordinator access required.");
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return errorResponse(400, "INVALID_ID", "Invalid task ID.");
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, "REASON_REQUIRED", "Provide a cancellation reason.");
  let client: PoolClient | undefined;
  try {
    client = await database().connect();
    await client.query("BEGIN");
    const result = await client.query(
      `UPDATE verification_tasks SET status='cancelled'
       WHERE id=$1 AND status IN ('open','accepted') RETURNING id`, [id],
    );
    if (!result.rowCount) {
      await client.query("ROLLBACK");
      return errorResponse(409, "INVALID_STATE", "Only open or accepted tasks can be cancelled.");
    }
    await client.query(
      `INSERT INTO audit_events(actor_user_id,actor_type,action,entity_type,entity_id,after_state,reason)
       VALUES($1,'admin','verification_task.cancelled','verification_task',$2,'{"status":"cancelled"}'::jsonb,$3)`,
      [user.id, id, parsed.data.reason],
    );
    await client.query("COMMIT");
    return NextResponse.json({ data: { task_id: id, status: "cancelled" } });
  } catch {
    await client?.query("ROLLBACK").catch(() => undefined);
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Task could not be cancelled.");
  } finally {
    client?.release();
  }
}
