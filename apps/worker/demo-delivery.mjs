import pg from 'pg';
import { z } from 'zod';

const deliveryRequest = z.object({
  channel: z.enum(['web_push', 'sms']),
  noticeId: z.uuid(),
  userId: z.uuid(),
});

export async function simulateDelivery(pool, request) {
  const { channel, noticeId, userId } = deliveryRequest.parse(request);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const notice = await client.query(`
      SELECT status, is_test, approved_by, approved_at, (expires_at <= now()) AS expired
      FROM notices WHERE id=$1 FOR UPDATE`, [noticeId]);
    const item = notice.rows[0];
    if (!item?.is_test || item.status !== 'approved' || !item.approved_by || !item.approved_at || item.expired) {
      throw new Error('Simulation requires an approved, unexpired test notice.');
    }
    const recipient = await client.query(`
      SELECT 1 FROM app_users u
      JOIN notification_preferences p ON p.user_id=u.id
      JOIN notices n ON n.id=$1
      WHERE u.id=$2 AND u.is_active
        AND CASE WHEN $3='web_push' THEN p.web_push_enabled ELSE p.sms_enabled END
        AND (
          u.id=ANY(n.target_user_ids)
          OR (coalesce(cardinality(n.target_user_ids),0)=0
              AND EXISTS (SELECT 1 FROM saved_locations s
                          WHERE s.user_id=u.id AND ST_Intersects(n.target_geometry,s.geom)))
        )`, [noticeId, userId, channel]);
    if (!recipient.rowCount) throw new Error('Recipient must be active, targeted, and opted in for the selected channel.');

    const requestId = `demo-delivery:${noticeId}:${userId}:${channel}`;
    const existing = await client.query(`
      SELECT id FROM audit_events WHERE request_id=$1 AND action='notification.simulated' LIMIT 1`, [requestId]);
    if (!existing.rowCount) {
      await client.query(`
        INSERT INTO audit_events (actor_type,action,entity_type,entity_id,after_state,reason,request_id)
        VALUES ('system','notification.simulated','notice',$1,$2::jsonb,'Person 4 demo simulation',$3)`,
      [noticeId, JSON.stringify({ channel, user_id: userId, status: 'simulated', is_test: true }), requestId]);
    }
    await client.query('COMMIT');
    return { notice_id: noticeId, channel, status: 'simulated', is_test: true, repeated: Boolean(existing.rowCount) };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

if (import.meta.main) {
  if (process.env.DEMO_MODE !== 'true' || !process.env.DATABASE_URL) {
    throw new Error('Simulation requires DEMO_MODE=true and DATABASE_URL.');
  }
  const [channel, noticeId, userId] = process.argv.slice(2);
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
  try {
    console.log(JSON.stringify(await simulateDelivery(pool, { channel, noticeId, userId })));
  } finally {
    await pool.end();
  }
}
