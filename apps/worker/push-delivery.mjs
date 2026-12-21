import pg from 'pg';
import webpush from 'web-push';
import { setTimeout as sleep } from 'node:timers/promises';
import { postgresConnectionOptions } from '../../packages/database/postgres-connection-options.mjs';

const { DATABASE_URL, WEB_PUSH_VAPID_PUBLIC_KEY, WEB_PUSH_VAPID_PRIVATE_KEY, WEB_PUSH_VAPID_SUBJECT } = process.env;
if (!DATABASE_URL) throw new Error('DATABASE_URL is required.');
if (!WEB_PUSH_VAPID_PUBLIC_KEY || !WEB_PUSH_VAPID_PRIVATE_KEY || !WEB_PUSH_VAPID_SUBJECT) {
  throw new Error('WEB_PUSH_VAPID_PUBLIC_KEY, WEB_PUSH_VAPID_PRIVATE_KEY and WEB_PUSH_VAPID_SUBJECT are required.');
}
webpush.setVapidDetails(WEB_PUSH_VAPID_SUBJECT, WEB_PUSH_VAPID_PUBLIC_KEY, WEB_PUSH_VAPID_PRIVATE_KEY);

const pool = new pg.Pool({
  ...postgresConnectionOptions(DATABASE_URL), max: 2, connectionTimeoutMillis: 15000,
  idleTimeoutMillis: 30000, keepAlive: true, keepAliveInitialDelayMillis: 10000,
  statement_timeout: 15000, application_name: 'safesos-web-push-worker',
});
pool.on('error', (error) => console.error(JSON.stringify({ channel: 'web_push', status: 'pool_error', code: error?.code ?? 'PG_POOL_ERROR' })));
const limit = Number(process.env.PUSH_DELIVERY_BATCH_SIZE ?? 50);
if (!Number.isInteger(limit) || limit < 1 || limit > 500) throw new Error('PUSH_DELIVERY_BATCH_SIZE must be between 1 and 500.');
const intervalSeconds = Number(process.env.PUSH_DELIVERY_POLL_SECONDS ?? 15);
if (!Number.isInteger(intervalSeconds) || intervalSeconds < 5 || intervalSeconds > 3600) throw new Error('PUSH_DELIVERY_POLL_SECONDS must be from 5 to 3600.');
const once = process.argv.includes('--once');
const stop = new AbortController();
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => stop.abort());

async function deliver(item) {
  const client = await pool.connect();
  let row;
  let subscriptions = [];
  try {
    await client.query('BEGIN');
    const locked = await client.query(`
      SELECT d.id,d.notice_id,d.user_id,n.title,n.body,n.expires_at
      FROM notification_deliveries d JOIN notices n ON n.id=d.notice_id
      WHERE d.id=$1 AND d.status='queued' AND d.channel='web_push'
        AND (d.next_attempt_at IS NULL OR d.next_attempt_at<=now())
        AND n.status='queued' AND n.is_test=false AND n.approved_by IS NOT NULL AND n.approved_at IS NOT NULL
        AND (n.expires_at IS NULL OR n.expires_at>now())
      FOR UPDATE OF d,n
    `, [item.id]);
    if (!locked.rowCount) { await client.query('ROLLBACK'); return 'skipped'; }
    row = locked.rows[0];
    const recipient = await client.query(`
      SELECT s.id,s.endpoint,s.p256dh_key,s.auth_key,p.quiet_hours_start::text,p.quiet_hours_end::text,a.severity,a.hazard_type
      FROM push_subscriptions s JOIN notification_preferences p ON p.user_id=s.user_id
      JOIN app_users u ON u.id=s.user_id
      JOIN notices eligibility_notice ON eligibility_notice.id=$2
      LEFT JOIN alerts a ON a.id=eligibility_notice.alert_id
      WHERE s.user_id=$1 AND u.is_active AND p.web_push_enabled
        AND (eligibility_notice.notice_type='verified_community_report'
          OR coalesce(cardinality(p.hazard_types),0)=0 OR EXISTS(
          SELECT 1 FROM notices hn LEFT JOIN alerts ha ON ha.id=hn.alert_id
          WHERE hn.id=$2 AND (hn.notice_type=ANY(p.hazard_types) OR ha.hazard_type=ANY(p.hazard_types))
        ))
        AND EXISTS(SELECT 1 FROM notices n WHERE n.id=$2 AND (
          u.id=ANY(n.target_user_ids)
          OR (coalesce(cardinality(n.target_user_ids),0)=0 AND EXISTS(
            SELECT 1 FROM saved_locations l WHERE l.user_id=u.id AND ST_Intersects(n.target_geometry,l.geom)
          ))
        ))
      ORDER BY s.created_at DESC
    `, [row.user_id, row.notice_id]);
    if (!recipient.rowCount) {
      await client.query(`UPDATE notification_deliveries SET status='failed',attempt_count=attempt_count+1,last_attempt_at=now(),error_code='NO_ACTIVE_SUBSCRIPTION' WHERE id=$1`, [row.id]);
      await client.query('COMMIT');
      return 'failed';
    }
    const user = recipient.rows[0];
    if (user.quiet_hours_start && user.quiet_hours_end && !['severe', 'extreme'].includes(user.severity)) {
      const currentTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
      const nowMinutes = Number(currentTime.slice(0, 2)) * 60 + Number(currentTime.slice(3));
      const startMinutes = Number(user.quiet_hours_start.slice(0, 2)) * 60 + Number(user.quiet_hours_start.slice(3, 5));
      const endMinutes = Number(user.quiet_hours_end.slice(0, 2)) * 60 + Number(user.quiet_hours_end.slice(3, 5));
      const quiet = startMinutes === endMinutes || (startMinutes < endMinutes ? nowMinutes >= startMinutes && nowMinutes < endMinutes : nowMinutes >= startMinutes || nowMinutes < endMinutes);
      if (quiet) {
        let waitMinutes = endMinutes - nowMinutes;
        if (waitMinutes <= 0) waitMinutes += 24 * 60;
        await client.query('UPDATE notification_deliveries SET next_attempt_at=$2 WHERE id=$1', [row.id, new Date(Date.now() + waitMinutes * 60_000).toISOString()]);
        await client.query('COMMIT');
        return 'skipped';
      }
    }
    subscriptions = recipient.rows.map(({ id, endpoint, p256dh_key, auth_key }) => ({ id, endpoint, keys: { p256dh: p256dh_key, auth: auth_key } }));
    await client.query(`UPDATE notification_deliveries SET attempt_count=attempt_count+1,last_attempt_at=now(),next_attempt_at=now()+interval '5 minutes' WHERE id=$1`, [row.id]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }

  const payload = JSON.stringify({ title: row.title.slice(0, 120), body: row.body.slice(0, 700), tag: `safesos-${row.notice_id}`, url: `/account?notice=${row.notice_id}` });
  let transientCode = null;
  for (const subscription of subscriptions) {
    try {
      const result = await webpush.sendNotification({ endpoint: subscription.endpoint, keys: subscription.keys }, payload, { TTL: 300, urgency: 'high' });
      await pool.query('UPDATE push_subscriptions SET last_success_at=now() WHERE id=$1', [subscription.id]);
      await pool.query(`UPDATE notification_deliveries SET status='sent',provider_message_id=$2,next_attempt_at=NULL,error_code=NULL WHERE id=$1`, [row.id, result.headers?.['location'] ?? null]);
      return 'processed';
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) {
        await pool.query('DELETE FROM push_subscriptions WHERE id=$1', [subscription.id]);
        continue;
      }
      const terminal = error.statusCode >= 400 && error.statusCode < 500 && error.statusCode !== 429;
      const code = `PUSH_${error.statusCode ?? 'NETWORK'}`;
      if (terminal) {
        await pool.query(`UPDATE notification_deliveries SET status='failed',next_attempt_at=NULL,error_code=$2 WHERE id=$1`, [row.id, code]);
        return 'failed';
      }
      transientCode = code;
      break;
    }
  }
  if (transientCode) {
    const delayMinutes = Math.min(60, 2 ** Math.min(row.attempt_count + 1, 6));
    await pool.query(`UPDATE notification_deliveries SET status='queued',next_attempt_at=now()+($2::text||' minutes')::interval,error_code=$3 WHERE id=$1`, [row.id, delayMinutes, transientCode]);
    return 'failed';
  }
  await pool.query(`UPDATE notification_deliveries SET status='failed',next_attempt_at=NULL,error_code='NO_VALID_SUBSCRIPTION' WHERE id=$1`, [row.id]);
  return 'failed';
}

try {
  do {
    try {
    const jobs = await pool.query(`
      UPDATE notification_deliveries SET status='failed',error_code='RETRY_LIMIT'
      WHERE channel='web_push' AND status='queued' AND attempt_count>=5
    `);
    const batch = await pool.query(`
      SELECT d.id FROM notification_deliveries d JOIN notices n ON n.id=d.notice_id
      WHERE d.status='queued' AND d.channel='web_push' AND d.attempt_count<5
        AND (d.next_attempt_at IS NULL OR d.next_attempt_at<=now())
        AND (d.last_attempt_at IS NULL OR d.last_attempt_at < now() - (interval '1 minute' * power(2,d.attempt_count)))
        AND n.status='queued' AND n.is_test=false AND n.approved_by IS NOT NULL AND n.approved_at IS NOT NULL
        AND (n.expires_at IS NULL OR n.expires_at>now())
      ORDER BY d.created_at LIMIT $1
    `, [limit]);
    const results = { sent: 0, failed: 0, skipped: 0, retry_limit: jobs.rowCount ?? 0 };
    for (const job of batch.rows) {
      try {
        const status = await deliver(job);
        if (status === 'processed') results.sent += 1;
        else results[status] += 1;
      } catch (error) {
        results.failed += 1;
        console.error(JSON.stringify({ channel: 'web_push', delivery_id: job.id, status: 'error', code: error?.code ?? 'DELIVERY_ERROR' }));
      }
    }
    if (batch.rowCount || results.retry_limit) console.log(JSON.stringify({ channel: 'web_push', ...results }));
    } catch (error) {
      console.error(JSON.stringify({ channel: 'web_push', status: 'poll_error', code: error?.code ?? 'POLL_ERROR' }));
      if (once) process.exitCode = 1;
    }
    if (once) break;
    await sleep(intervalSeconds * 1000, undefined, { signal: stop.signal });
  } while (!stop.signal.aborted);
} catch (error) {
  if (error?.name !== 'AbortError') throw error;
} finally { await pool.end(); }
