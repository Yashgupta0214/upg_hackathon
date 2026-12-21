import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { z } from 'zod';

const point = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]);
const ring = z.array(point).min(4).refine((points) => {
  const [first, last] = [points[0], points.at(-1)];
  return first !== undefined && last !== undefined && first[0] === last[0] && first[1] === last[1];
}, 'Polygon rings must be closed');
const common = {
  external_id: z.string().min(1),
  is_test: z.literal(true),
  source_url: z.url({ protocol: /^https$/ }),
};
const fixtureSchema = z.discriminatedUnion('kind', [
  z.object({
    ...common,
    kind: z.literal('alert'),
    hazard_type: z.string(),
    event_name: z.string(),
    headline: z.string().startsWith('DEMO'),
    description: z.string(),
    instruction: z.string(),
    issuer: z.string(),
    severity: z.enum(['minor', 'moderate', 'severe', 'extreme']),
    urgency: z.enum(['future', 'expected', 'immediate', 'past']),
    certainty: z.enum(['unlikely', 'possible', 'likely', 'observed']),
    valid_hours: z.number().int().min(1).max(48),
    geometry: z.object({ type: z.literal('Polygon'), coordinates: z.array(ring).min(1) }),
  }),
  z.object({
    ...common,
    kind: z.literal('observation'),
    metric: z.enum(['temperature', 'aqi']),
    value: z.number(),
    unit: z.string().nullable(),
    category: z.string().optional(),
    station: z.string().startsWith('Fictional'),
    location: point,
  }),
]);

export const sources = [
  { id: 'ebd15bf0-7130-4c15-bd66-17d3b2f40601', name: 'DEMO — SACHET CAP replay', file: 'cap-replay.json', kind: 'alert' },
  { id: 'ebd15bf0-7130-4c15-bd66-17d3b2f40602', name: 'DEMO — IMD weather fixture', file: 'imd-replay.json', kind: 'observation', metric: 'temperature' },
  { id: 'ebd15bf0-7130-4c15-bd66-17d3b2f40603', name: 'DEMO — CPCB AQI fixture', file: 'cpcb-replay.json', kind: 'observation', metric: 'aqi' },
];

export function parseReplay(raw, source) {
  const record = fixtureSchema.parse(JSON.parse(raw));
  if (record.kind !== source.kind || (source.metric && record.metric !== source.metric)) {
    throw new Error('Fixture does not match its configured source');
  }
  return record;
}

async function storeProjection(client, sourceId, sourceRecord, data) {
  const { id, published_at: recordedAt } = sourceRecord;
  if (data.kind === 'alert') {
    await client.query(`
      INSERT INTO alerts (
        source_id, source_record_id, external_alert_id, hazard_type, event_name,
        headline, description, instruction, issuer, source_url, severity, urgency,
        certainty, source_status, message_type, alert_status, issued_at, effective_at,
        expires_at, geometry
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'Test','Alert','test',
        $14,$14,$14::timestamptz + make_interval(hours => $15),
        ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($16::text),4326))::geography)
      ON CONFLICT (source_id,external_alert_id) DO UPDATE SET
        source_record_id=EXCLUDED.source_record_id, hazard_type=EXCLUDED.hazard_type,
        event_name=EXCLUDED.event_name, headline=EXCLUDED.headline,
        description=EXCLUDED.description, instruction=EXCLUDED.instruction,
        issuer=EXCLUDED.issuer, source_url=EXCLUDED.source_url, severity=EXCLUDED.severity,
        urgency=EXCLUDED.urgency, certainty=EXCLUDED.certainty, issued_at=EXCLUDED.issued_at,
        effective_at=EXCLUDED.effective_at, expires_at=EXCLUDED.expires_at,
        geometry=EXCLUDED.geometry, updated_at=clock_timestamp()
      WHERE alerts.alert_status='test' AND alerts.source_record_id IS DISTINCT FROM EXCLUDED.source_record_id`, [
      sourceId, id, data.external_id, data.hazard_type, data.event_name,
      data.headline, data.description, data.instruction, data.issuer, data.source_url,
      data.severity, data.urgency, data.certainty, recordedAt, data.valid_hours, JSON.stringify(data.geometry),
    ]);
    return;
  }
  const [lon, lat] = data.location;
  await client.query(`
    INSERT INTO observations (
      source_id, source_record_id, metric, value_numeric, unit, category,
      observed_at, location, metadata
    )
    SELECT $1,$2,$3,$4,$5,$6,$7,ST_SetSRID(ST_MakePoint($8,$9),4326)::geography,$10::jsonb
    WHERE NOT EXISTS (SELECT 1 FROM observations WHERE source_record_id=$2)`, [
    sourceId, id, data.metric, data.value, data.unit, data.category ?? null, recordedAt, lon, lat,
    JSON.stringify({ demo: true, station: data.station, source_url: data.source_url }),
  ]);
}

export async function pollSource(pool, source, intervalSeconds, load = () => readFile(new URL(`./fixtures/${source.file}`, import.meta.url), 'utf8')) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`
      INSERT INTO data_sources (id,name,source_type,authority_name,polling_interval_seconds)
      VALUES ($1,$2,'manual','SafeSOS fictional demo',$3)
      ON CONFLICT (id) DO UPDATE SET polling_interval_seconds=EXCLUDED.polling_interval_seconds`,
    [source.id, source.name, intervalSeconds]);
    const registered = await client.query('SELECT enabled FROM data_sources WHERE id=$1 FOR UPDATE', [source.id]);
    if (!registered.rows[0].enabled) {
      await client.query('COMMIT');
      return { source: source.name, status: 'disabled' };
    }

    await client.query('SAVEPOINT ingest_fixture');
    try {
      const raw = await load();
      const data = parseReplay(raw, source);
      const hash = createHash('sha256').update(raw).digest('hex');
      const { rows: [sourceRecord] } = await client.query(`
        INSERT INTO source_records
          (source_id,external_id,payload_hash,raw_payload,published_at,parser_version,parse_status)
        VALUES ($1,$2,$3,$4::jsonb,clock_timestamp(),'fixture-v1','parsed')
        ON CONFLICT (source_id,payload_hash) DO UPDATE SET fetched_at=clock_timestamp()
        RETURNING id,published_at`, [source.id, data.external_id, hash, raw]);
      await storeProjection(client, source.id, sourceRecord, data);
      await client.query(`
        UPDATE data_sources SET base_url=$2,last_attempt_at=clock_timestamp(),last_success_at=clock_timestamp(),
          health_status='healthy',last_error=NULL WHERE id=$1`, [source.id, data.source_url]);
      await client.query('COMMIT');
      return { source: source.name, status: 'healthy' };
    } catch (error) {
      await client.query('ROLLBACK TO SAVEPOINT ingest_fixture');
      const reason = error instanceof z.ZodError || error instanceof SyntaxError
        ? 'Invalid fixture data'
        : error?.code === 'ENOENT' ? 'Fixture file missing' : 'Fixture ingestion failed';
      await client.query(`
        UPDATE data_sources SET last_attempt_at=clock_timestamp(),health_status='failed',last_error=$2 WHERE id=$1`,
      [source.id, reason]);
      await client.query('COMMIT');
      return { source: source.name, status: 'failed', error: reason };
    }
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
