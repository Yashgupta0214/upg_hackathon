import type { PoolClient } from "pg";
import { NextResponse } from "next/server";
import { z } from "zod";
import { actor } from "../../../../../../lib/authorization";
import { invalidateBroadcastCache } from "../../../../../../lib/broadcast-bus";
import { database } from "../../../../../../lib/db";
import { errorResponse } from "../../../../../../lib/errors";

export const runtime = "nodejs";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await actor(request.headers);
  if (!user) return errorResponse(401, "UNAUTHORIZED", "Unlock the admin desk first.");
  if (!["coordinator", "admin", "authority"].includes(user.role)) {
    return errorResponse(403, "FORBIDDEN", "Coordinator or admin access required.");
  }

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return errorResponse(400, "INVALID_ID", "Invalid notice ID.");
  }

  let client: PoolClient | undefined;
  try {
    client = await database().connect();
    await client.query("BEGIN");
    const current = await client.query<{ id: string; status: string; title: string }>(
      `SELECT id, status, title FROM notices WHERE id = $1 FOR UPDATE`,
      [id],
    );
    if (!current.rowCount) {
      await client.query("ROLLBACK");
      return errorResponse(404, "NOT_FOUND", "Notice not found.");
    }
    const previous = current.rows[0];
    await client.query(
      `UPDATE notices SET status = 'cancelled', updated_at = now() WHERE id = $1`,
      [id],
    );
    await client.query(
      `UPDATE notification_deliveries SET status = 'expired' WHERE notice_id = $1 AND status = 'queued'`,
      [id],
    );
    await client.query(
      `INSERT INTO audit_events(actor_user_id, actor_type, action, entity_type, entity_id, before_state, after_state, reason)
       VALUES($1, 'admin', 'notice.removed', 'notice', $2, $3::jsonb, $4::jsonb, $5)`,
      [
        user.id,
        id,
        JSON.stringify({ status: previous.status, title: previous.title }),
        JSON.stringify({ status: "cancelled" }),
        "Removed from admin desk",
      ],
    );
    await client.query("COMMIT");
    invalidateBroadcastCache();
    return NextResponse.json({ data: { id, status: "cancelled" } }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    await client?.query("ROLLBACK").catch(() => undefined);
    return errorResponse(503, "SERVICE_UNAVAILABLE", "Notice could not be removed.");
  } finally {
    client?.release();
  }
}
