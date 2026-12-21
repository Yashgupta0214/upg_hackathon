import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import pg from 'pg';
import { parseReplay, pollSource, sources } from './ingest.mjs';
import { simulateDelivery } from './demo-delivery.mjs';

const connectionString = process.env.SAFESOS_WORKER_TEST_DB;

test('fixtures cannot lose the test label or acquire coordinates outside their valid range', async () => {
  const raw = await readFile(new URL('./fixtures/cap-replay.json', import.meta.url), 'utf8');
  const data = JSON.parse(raw);
  assert.equal(parseReplay(raw, sources[0]).kind, 'alert');
  assert.throws(() => parseReplay(JSON.stringify({ ...data, is_test: false }), sources[0]));
  data.geometry.coordinates[0][0][1] = 99;
  assert.throws(() => parseReplay(JSON.stringify(data), sources[0]));
});

test('PostGIS ingests and deduplicates all fixtures and preserves last success after a bad poll', { skip: !connectionString }, async (t) => {
  const pool = new pg.Pool({ connectionString });
  const fixtures = sources.map((source) => ({ ...source, id: randomUUID() }));
  const ids = fixtures.map(({ id }) => id);
  t.after(async () => {
    try {
      for (const table of ['alerts', 'observations', 'source_records']) {
        await pool.query(`DELETE FROM ${table} WHERE source_id=ANY($1::uuid[])`, [ids]);
      }
      await pool.query('DELETE FROM data_sources WHERE id=ANY($1::uuid[])', [ids]);
    } finally {
      await pool.end();
    }
  });

  const results = await Promise.all([...fixtures, ...fixtures].map((source) => pollSource(pool, source, 60)));
  assert.ok(results.every(({ status }) => status === 'healthy'), JSON.stringify(results));
  const { rows: [counts] } = await pool.query(`
    SELECT (SELECT count(*)::int FROM source_records WHERE source_id=ANY($1::uuid[])) AS raw,
           (SELECT count(*)::int FROM alerts WHERE source_id=ANY($1::uuid[])) AS alerts,
           (SELECT count(*)::int FROM observations WHERE source_id=ANY($1::uuid[])) AS observations`, [ids]);
  assert.deepEqual(counts, { raw: 3, alerts: 1, observations: 2 });
  const { rows: [coverage] } = await pool.query(`
    SELECT alert_status,
           ST_Intersects(geometry, ST_SetSRID(ST_MakePoint(73.79,20.0),4326)::geography) AS nashik,
           ST_Intersects(geometry, ST_SetSRID(ST_MakePoint(77.209,28.614),4326)::geography) AS delhi
    FROM alerts WHERE source_id=$1`, [ids[0]]);
  assert.deepEqual(coverage, { alert_status: 'test', nashik: true, delhi: false });

  const before = await pool.query('SELECT last_success_at FROM data_sources WHERE id=$1', [ids[0]]);
  assert.equal((await pollSource(pool, fixtures[0], 60, async () => 'invalid JSON')).status, 'failed');
  const { rows: [health] } = await pool.query('SELECT last_success_at,health_status,last_error FROM data_sources WHERE id=$1', [ids[0]]);
  assert.deepEqual(health, { ...before.rows[0], health_status: 'failed', last_error: 'Invalid fixture data' });
});

test('demo delivery requires approval and consent and records one audit event across retries', { skip: !connectionString }, async (t) => {
  const pool = new pg.Pool({ connectionString });
  const [noticeId, userId, approverId] = [randomUUID(), randomUUID(), randomUUID()];
  t.after(async () => {
    try {
      await pool.query('DELETE FROM audit_events WHERE entity_id=$1', [noticeId]);
      await pool.query('DELETE FROM notices WHERE id=$1', [noticeId]);
      await pool.query('DELETE FROM app_users WHERE id=ANY($1::uuid[])', [[userId, approverId]]);
    } finally {
      await pool.end();
    }
  });
  await pool.query("INSERT INTO app_users (id,role) VALUES ($1,'resident'),($2,'coordinator')", [userId, approverId]);
  await pool.query(`
    INSERT INTO notices (id,notice_type,language,title,body,is_test,target_user_ids)
    VALUES ($1,'demo','en-IN','DEMO fixture','Practice notice',true,ARRAY[$2::uuid])`, [noticeId, userId]);
  const request = { noticeId, userId, channel: 'web_push' };
  await assert.rejects(simulateDelivery(pool, request), /approved/);
  await pool.query("UPDATE notices SET status='approved',approved_by=$2,approved_at=now() WHERE id=$1", [noticeId, approverId]);
  await assert.rejects(simulateDelivery(pool, request), /opted in/);
  await pool.query('INSERT INTO notification_preferences (user_id,web_push_enabled) VALUES ($1,true)', [userId]);
  const results = await Promise.all([simulateDelivery(pool, request), simulateDelivery(pool, request)]);
  assert.deepEqual(results.map(({ repeated }) => repeated).sort(), [false, true]);
  const { rows: [stored] } = await pool.query(`
    SELECT (SELECT status FROM notices WHERE id=$1) AS notice_status,
           (SELECT count(*)::int FROM audit_events WHERE entity_id=$1 AND action='notification.simulated') AS simulations,
           (SELECT count(*)::int FROM notification_deliveries WHERE notice_id=$1) AS deliveries`, [noticeId]);
  assert.deepEqual(stored, { notice_status: 'approved', simulations: 1, deliveries: 0 });
});
