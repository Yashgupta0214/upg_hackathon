import pg from 'pg';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const ids = {
  source: 'd0000000-0000-4000-8000-000000000001',
  records: ['d0000000-0000-4000-8000-000000000011', 'd0000000-0000-4000-8000-000000000012'],
  alerts: ['d0000000-0000-4000-8000-000000000021', 'd0000000-0000-4000-8000-000000000022'],
  resources: ['d0000000-0000-4000-8000-000000000031', 'd0000000-0000-4000-8000-000000000032'],
  guidance: 'd0000000-0000-4000-8000-000000000041',
  observations: ['d0000000-0000-4000-8000-000000000051', 'd0000000-0000-4000-8000-000000000052'],
};
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query('BEGIN');
  const seedAlerts = await client.query(`SELECT id FROM alerts WHERE id=ANY($1::uuid[])
    AND alert_status IN ('test','exercise') AND issuer='SafeSOS fictional demo'
    AND source_url='https://example.test/safesos-demo'`, [ids.alerts]);
  if (seedAlerts.rowCount) {
    await client.query('DELETE FROM notices WHERE alert_id=ANY($1::uuid[])', [ids.alerts]);
    await client.query('DELETE FROM observations WHERE id=ANY($1::uuid[])', [ids.observations]);
    await client.query('DELETE FROM resources WHERE id=ANY($1::uuid[])', [ids.resources]);
    await client.query('DELETE FROM guidance_articles WHERE id=$1', [ids.guidance]);
    await client.query("DELETE FROM audit_events WHERE entity_type='alert' AND entity_id=ANY($1::uuid[])", [ids.alerts]);
    await client.query('DELETE FROM alerts WHERE id=ANY($1::uuid[]) AND alert_status IN (\'test\',\'exercise\')', [ids.alerts]);
    await client.query('DELETE FROM source_records WHERE id=ANY($1::uuid[])', [ids.records]);
    await client.query('DELETE FROM data_sources WHERE id=$1', [ids.source]);
  }
  await client.query('COMMIT');
  console.log(JSON.stringify({ removed_fictional_alerts: seedAlerts.rowCount, demo_seed_ids_checked: true }));
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally { await client.end(); }
