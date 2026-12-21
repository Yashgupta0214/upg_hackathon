import { NextResponse } from "next/server";
import { z } from "zod";
import { actor } from "../../../../../../lib/authorization";
import type { PoolClient } from "pg";
import { database } from "../../../../../../lib/db";
import { errorResponse } from "../../../../../../lib/errors";

const schema = z.object({
  outcome: z.string().trim().min(2).max(2000),
  observed_at: z.string().datetime({ offset: true }),
  note: z.string().trim().max(2000).optional(),
  evidence_ids: z.array(z.string().uuid()).max(20).optional(),
}).strict();
export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await actor(request.headers);
  if (!user) return errorResponse(401, "UNAUTHORIZED", "Sign in first.");
  if (!["verifier", "coordinator", "admin", "authority"].includes(user.role)) return errorResponse(403, "FORBIDDEN", "Assigned verifier access required.");
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return errorResponse(400, "INVALID_ID", "Invalid task ID.");
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, "INVALID_RESPONSE", "Task response is invalid.");
  const response = {
    outcome: parsed.data.outcome,
    observedAt: parsed.data.observed_at,
    ...(parsed.data.note ? { note: parsed.data.note } : {}),
    ...(parsed.data.evidence_ids ? { evidenceIds: parsed.data.evidence_ids } : {}),
  };
  let client: PoolClient | undefined;
  try {
    client = await database().connect();
    await client.query("BEGIN");
    const task = await client.query(
      `SELECT id,incident_id FROM verification_tasks
       WHERE id=$1 AND assigned_to=$2 AND (assigned_role IS NULL OR assigned_role=$3) AND status='accepted'
       FOR UPDATE`, [id, user.id, user.role],
    );
    if (!task.rowCount) {
      await client.query("ROLLBACK");
      return errorResponse(409, "INVALID_STATE", "Accept this task first; only its assignee can submit a result.");
    }
    if (parsed.data.evidence_ids?.length) {
      const incidentId = task.rows[0].incident_id as string | null;
      if (!incidentId) {
        await client.query("ROLLBACK");
        return errorResponse(400, "EVIDENCE_SCOPE_INVALID", "Evidence IDs can only be attached to incident-linked verification tasks.");
      }
      const evidence = await client.query(
        `SELECT count(*)::int AS count FROM evidence_items e
         LEFT JOIN incident_reports r ON r.id=e.report_id
         WHERE e.id=ANY($1::uuid[]) AND (e.incident_id=$2 OR r.incident_id=$2)`,
        [parsed.data.evidence_ids, incidentId],
      );
      if (evidence.rows[0].count !== parsed.data.evidence_ids.length) {
        await client.query("ROLLBACK");
        return errorResponse(400, "EVIDENCE_SCOPE_INVALID", "Evidence must belong to the incident being verified.");
      }
    }
    const updated = await client.query(
      `UPDATE verification_tasks SET status='submitted',response=$4::jsonb,submitted_at=now()
       WHERE id=$1 AND assigned_to=$2 AND (assigned_role IS NULL OR assigned_role=$3) AND status='accepted' RETURNING id`,
      [id, user.id, user.role, JSON.stringify(response)],
    );
    if (!updated.rowCount) {
      await client.query("ROLLBACK");
      return errorResponse(409, "INVALID_STATE", "Accept this task first; only its assignee can submit a result.");
    }
    await client.query(
      `INSERT INTO audit_events(actor_user_id,actor_type,action,entity_type,entity_id,after_state)
       VALUES($1,'user','verification_task.submitted','verification_task',$2,$3::jsonb)`,
      [user.id, id, JSON.stringify({ status: "submitted", response })],
    );
    await client.query("COMMIT");
    return NextResponse.json({ data: { task_id: id, status: "submitted" } });
  } catch {
    await client?.query("ROLLBACK").catch(() => undefined);
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Task response could not be saved.");
  } finally {
    client?.release();
  }
}
