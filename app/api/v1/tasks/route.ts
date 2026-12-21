import type { PoolClient } from "pg";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { actor } from "../../../../lib/authorization";
import { database } from "../../../../lib/db";
import { errorResponse } from "../../../../lib/errors";

export const runtime = "nodejs";

const createTaskSchema = z.object({
  assigned_role: z.enum(["police", "fire", "ambulance"]),
  prompt: z.string().trim().min(5).max(1000),
  task_type: z.string().trim().min(2).max(64).default("field_dispatch"),
  incident_id: z.string().uuid().optional(),
}).strict();

export async function GET(req: NextRequest) {
  const user = await actor(req.headers);
  if (!user) return errorResponse(401, "UNAUTHORIZED", "Sign in first.");
  if (!["verifier", "coordinator", "admin", "authority"].includes(user.role)) {
    return errorResponse(403, "FORBIDDEN", "Verifier or coordinator access required.");
  }
  const status = req.nextUrl.searchParams.get("status");
  if (status && !["open", "accepted", "submitted", "reviewed", "cancelled", "expired"].includes(status)) {
    return errorResponse(400, "INVALID_STATUS", "Unknown task status.");
  }
  try {
    const result = await database().query(
      `SELECT id,incident_id,resource_id,assigned_to,assigned_role,task_type,prompt,status,due_at,
              response,submitted_at,review_decision,review_reason,reviewed_by,reviewed_at,created_at
         FROM verification_tasks
        WHERE ($1::text IS NULL OR status=$1)
          AND ($2::boolean OR assigned_to=$3 OR assigned_role IN ('police','fire','ambulance'))
        ORDER BY due_at NULLS LAST,created_at DESC
        LIMIT 100`,
      [status, user.role !== "verifier", user.id],
    );
    return NextResponse.json({ data: result.rows }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Tasks are temporarily unavailable.");
  }
}

export async function POST(req: Request) {
  const user = await actor(req.headers);
  if (!user) return errorResponse(401, "UNAUTHORIZED", "Sign in first.");
  if (!["coordinator", "admin", "authority"].includes(user.role)) {
    return errorResponse(403, "FORBIDDEN", "Admin or coordinator access required.");
  }
  const parsed = createTaskSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return errorResponse(400, "INVALID_TASK", "Choose Police, Fire, or Ambulance and enter task details (5+ chars).");
  }
  const { assigned_role, prompt, task_type, incident_id } = parsed.data;

  let client: PoolClient | undefined;
  try {
    client = await database().connect();
    await client.query("BEGIN");
    const created = await client.query(
      `INSERT INTO verification_tasks(incident_id, assigned_to, assigned_role, created_by, task_type, prompt, status)
       VALUES($1, $2, $3, $4, $5, $6, 'open')
       RETURNING id, incident_id, assigned_role, task_type, prompt, status, created_at`,
      [incident_id ?? null, user.id, assigned_role, user.id, task_type, prompt],
    );
    await client.query(
      `INSERT INTO audit_events(actor_user_id, actor_type, action, entity_type, entity_id, after_state, reason)
       VALUES($1, 'admin', 'task.assigned_team', 'verification_task', $2, $3::jsonb, $4)`,
      [user.id, created.rows[0].id, JSON.stringify({ assigned_role, task_type }), `Assigned task to ${assigned_role}`],
    );
    await client.query("COMMIT");
    return NextResponse.json({ data: created.rows[0] }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    await client?.query("ROLLBACK").catch(() => undefined);
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Task could not be assigned.");
  } finally {
    client?.release();
  }
}
