import { NextResponse } from "next/server";
import { z } from "zod";
import { actor } from "../../../../../../lib/authorization";
import type { PoolClient } from "pg";
import { database } from "../../../../../../lib/db";
import { errorResponse } from "../../../../../../lib/errors";

export const runtime = "nodejs";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await actor(request.headers);
  if (!user) return errorResponse(401, "UNAUTHORIZED", "Sign in first.");
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return errorResponse(400, "INVALID_ID", "Invalid task ID.");
  if (!["verifier", "coordinator", "admin", "authority"].includes(user.role)) return errorResponse(403, "FORBIDDEN", "Verifier access required.");
  let client: PoolClient | undefined;
  try {
    client = await database().connect();
    await client.query("BEGIN");
    const result = await client.query(
      `UPDATE verification_tasks SET status='accepted'
       WHERE id=$1 AND assigned_to=$2 AND (assigned_role IS NULL OR assigned_role=$3) AND status='open' RETURNING id`, [id, user.id, user.role],
    );
    if (!result.rowCount) {
      await client.query("ROLLBACK");
      return errorResponse(409, "INVALID_STATE", "Only the assigned person can accept an open task.");
    }
    await client.query(
      `INSERT INTO audit_events(actor_user_id,actor_type,action,entity_type,entity_id,after_state)
       VALUES($1,'user','verification_task.accepted','verification_task',$2,'{"status":"accepted"}'::jsonb)`, [user.id, id],
    );
    await client.query("COMMIT");
    return NextResponse.json({ data: { task_id: id, status: "accepted" } });
  } catch {
    await client?.query("ROLLBACK").catch(() => undefined);
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Task acceptance audit could not be saved.");
  } finally {
    client?.release();
  }
}
