import { createHash } from 'node:crypto';
import pg from 'pg';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { setTimeout as sleep } from 'node:timers/promises';
import { postgresConnectionOptions } from '../../packages/database/postgres-connection-options.mjs';

const FEED_URL = 'https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml';
const SOURCE_ID = 'd0000000-0000-4000-8000-000000000010';
const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_', parseTagValue: false, trimValues: true, processEntities: true, removeNSPrefix: true });
const pool = new pg.Pool({ ...postgresConnectionOptions(process.env.DATABASE_URL), max: 2, connectionTimeoutMillis: 15000, statement_timeout: 15000 });
const pollSeconds = Number(process.env.SACHET_POLL_SECONDS ?? 300);
const once = process.argv.includes('--once');
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
if (!Number.isInteger(pollSeconds) || pollSeconds < 60 || pollSeconds > 86400) throw new Error('SACHET_POLL_SECONDS must be from 60 to 86400.');
const stop = new AbortController();
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => stop.abort());

function value(input) {
  if (input == null) return null;
  if (Array.isArray(input)) return value(input[0]);
  if (typeof input === 'object') return value(input['#text'] ?? input['#cdata'] ?? null);
  return String(input).trim() || null;
}
function list(input) { return input == null ? [] : Array.isArray(input) ? input : [input]; }
function parseTime(input) {
  const text = value(input);
  if (!text) return null;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
function mapSeverity(input) {
  const s = value(input)?.toLowerCase();
  return ['minor', 'moderate', 'severe', 'extreme'].includes(s) ? s : 'unknown';
}
function mapUrgency(input) {
  const s = value(input)?.toLowerCase();
  return ['future', 'expected', 'immediate', 'past'].includes(s) ? s : 'unknown';
}
function mapCertainty(input) {
  const s = value(input)?.toLowerCase();
  return ['unlikely', 'possible', 'likely', 'observed'].includes(s) ? s : 'unknown';
}
function hazardType(event, category) {
  const text = `${event ?? ''} ${category ?? ''}`.toLowerCase();
  if (/heat|hot day|heatwave/.test(text)) return 'heatwave';
  if (/flood|inundat|waterlog/.test(text)) return 'flood';
  if (/rain|thunderstorm|lightning|wind|storm|fog|cold wave|avalanche/.test(text)) return 'weather';
  if (/air quality|pollution|smog/.test(text)) return 'air_quality';
  if (/fire|wildfire|forest fire/.test(text)) return 'fire';
  if (/drought|water scarcity/.test(text)) return 'water_shortage';
  if (/traffic|road|transport/.test(text)) return 'traffic';
  if (/riot|protest|violence|public order/.test(text)) return 'public_safety';
  return 'other';
}
function polygonWkt(info) {
  const areas = list(info?.area);
  const rings = [];
  for (const area of areas) {
    for (const polygon of list(area?.polygon)) {
      const points = value(polygon)?.split(/\s+/).map((pair) => pair.split(',').map(Number));
      if (!points || points.length < 3 || points.some((p) => p.length !== 2 || !Number.isFinite(p[0]) || !Number.isFinite(p[1]) || Math.abs(p[0]) > 90 || Math.abs(p[1]) > 180)) continue;
      const coords = points.map(([lat, lon]) => `${lon} ${lat}`);
      if (coords[0] !== coords.at(-1)) coords.push(coords[0]);
      if (coords.length >= 4) rings.push(`((${coords.join(',')}))`);
    }
  }
  return rings.length ? `MULTIPOLYGON(${rings.join(',')})` : null;
}
function normalizeCap(cap) {
  const info = list(cap.info).find((row) => value(row.language)?.toLowerCase().startsWith('en')) ?? list(cap.info)[0] ?? {};
  const event = value(info.event) ?? 'Official public warning';
  const headline = value(info.headline) ?? event;
  return {
    identifier: value(cap.identifier), sender: value(cap.sender), sent: parseTime(cap.sent),
    status: value(cap.status), messageType: value(cap.msgType), scope: value(cap.scope),
    event, headline, description: value(info.description), instruction: value(info.instruction),
    language: value(info.language) ?? 'en', severity: mapSeverity(info.severity), urgency: mapUrgency(info.urgency),
    certainty: mapCertainty(info.certainty), effective: parseTime(info.effective), onset: parseTime(info.onset),
    expires: parseTime(info.expires), areaDescription: list(info.area).map((a) => value(a.areaDesc)).filter(Boolean).join('; ') || null,
    geometryWkt: polygonWkt(info), category: list(info.category).map(value).filter(Boolean).join(',') || null,
    contact: value(info.contact), reference: value(cap.references), sourceUrl: null, info,
  };
}
function safeUrl(url, expectedHost = 'sachet.ndma.gov.in') {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || parsed.hostname !== expectedHost || parsed.username || parsed.password) throw new Error('Feed link did not match the approved HTTPS host.');
  return parsed;
}
async function fetchXml(url) {
  const response = await fetch(safeUrl(url), { headers: { Accept: 'application/rss+xml, application/xml, text/xml;q=0.9', 'User-Agent': 'SafeSOS/1.0 (+https://sachet.ndma.gov.in/)' }, signal: AbortSignal.timeout(12000), redirect: 'manual' });
  if (response.status >= 300 && response.status < 400) throw new Error('Feed redirect refused; endpoint must remain on its approved host.');
  if (!response.ok) throw new Error(`Feed returned HTTP ${response.status}.`);
  const xml = await response.text();
  if (xml.length > 2_000_000) throw new Error('Feed response exceeded the 2 MB size limit.');
  if (XMLValidator.validate(xml) !== true) throw new Error('Feed XML failed validation.');
  return { xml, data: parser.parse(xml) };
}
function decodeHtmlText(text) {
  return text.replace(/<[^>]*>/g, '').replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (entity, name) => {
    const key = name.toLowerCase();
    if (key === 'amp') return '&';
    if (key === 'lt') return '<';
    if (key === 'gt') return '>';
    if (key === 'quot') return '"';
    if (key === 'apos' || key === '#39') return "'";
    if (key === 'nbsp') return ' ';
    const code = key.startsWith('#x') ? Number.parseInt(key.slice(2), 16) : Number.parseInt(key.slice(1), 10);
    return Number.isInteger(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  }).trim();
}
function parseSachetFeed(html) {
  const items = [];
  for (const match of html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const link = decodeHtmlText(match[1]);
    let url;
    try { url = safeUrl(link); } catch { continue; }
    if (!url.pathname.endsWith('/FetchXMLFile') || !url.searchParams.get('identifier')) continue;
    const title = decodeHtmlText(match[2]);
    if (!title) continue;
    items.push({ guid: url.searchParams.get('identifier'), link: url.href, title });
  }
  return items;
}
async function storeAlert(client, record, sourceRecordId) {
  const state = record.status?.toLowerCase();
  const msgType = record.messageType?.toLowerCase();
  const alertStatus = state === 'test' || state === 'exercise' ? state : msgType === 'cancel' ? 'cancelled' : msgType === 'update' ? 'updated' : 'active';
  const externalId = `${record.sender ?? 'unknown'}:${record.identifier}`;
  await client.query(`
    INSERT INTO alerts(source_id,source_record_id,external_alert_id,hazard_type,event_name,headline,description,instruction,issuer,source_url,language,severity,urgency,certainty,source_status,message_type,alert_status,issued_at,effective_at,onset_at,expires_at,geometry,original_payload)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,
      CASE WHEN $22::text IS NULL THEN NULL ELSE ST_Multi(ST_GeomFromText($22,4326))::geography END,$23::jsonb)
    ON CONFLICT(source_id,external_alert_id) DO UPDATE SET source_record_id=EXCLUDED.source_record_id,hazard_type=EXCLUDED.hazard_type,event_name=EXCLUDED.event_name,headline=EXCLUDED.headline,description=EXCLUDED.description,instruction=EXCLUDED.instruction,language=EXCLUDED.language,severity=EXCLUDED.severity,urgency=EXCLUDED.urgency,certainty=EXCLUDED.certainty,source_status=EXCLUDED.source_status,message_type=EXCLUDED.message_type,alert_status=EXCLUDED.alert_status,issued_at=EXCLUDED.issued_at,effective_at=EXCLUDED.effective_at,onset_at=EXCLUDED.onset_at,expires_at=EXCLUDED.expires_at,geometry=coalesce(EXCLUDED.geometry,alerts.geometry),original_payload=EXCLUDED.original_payload,updated_at=now()
  `, [SOURCE_ID, sourceRecordId, externalId, hazardType(record.event, record.category), record.event, record.headline,
    [record.description, record.areaDescription ? `Affected area: ${record.areaDescription}` : null].filter(Boolean).join('\n\n') || null,
    record.instruction, 'NDMA SACHET CAP feed', record.sourceUrl || FEED_URL, record.language,
    record.severity, record.urgency, record.certainty, record.status, record.messageType, alertStatus,
    record.sent, record.effective, record.onset, record.expires, record.geometryWkt, JSON.stringify(record)]);
  if (msgType === 'cancel' || msgType === 'update') {
    const references = (record.reference ?? '').split(/\s+/).map((entry) => entry.split(',')).filter((parts) => parts.length >= 2);
    for (const [sender, identifier] of references) {
      if (!sender || !identifier) continue;
      await client.query(`UPDATE alerts SET alert_status=$3,updated_at=now()
        WHERE source_id=$1 AND external_alert_id=$2 AND alert_status IN ('active','updated')`,
      [SOURCE_ID, `${sender}:${identifier}`, msgType === 'cancel' ? 'cancelled' : 'updated']);
    }
  }
}
async function poll() {
  await pool.query(`INSERT INTO data_sources(id,name,source_type,base_url,authority_name,enabled,polling_interval_seconds)
    VALUES($1,'NDMA SACHET India CAP RSS','cap_feed',$2,'National Disaster Management Authority',true,$3)
    ON CONFLICT(id) DO UPDATE SET base_url=EXCLUDED.base_url,enabled=true,polling_interval_seconds=EXCLUDED.polling_interval_seconds`, [SOURCE_ID, FEED_URL, pollSeconds]);
  const response = await fetch(safeUrl(FEED_URL), { headers: { Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, text/html;q=0.8', 'User-Agent': 'SafeSOS/1.0 (+https://sachet.ndma.gov.in/)' }, signal: AbortSignal.timeout(12000), redirect: 'manual' });
  if (response.status >= 300 && response.status < 400) throw new Error('Feed redirect refused; endpoint must remain on its approved host.');
  if (!response.ok) throw new Error(`Feed returned HTTP ${response.status}.`);
  const feedBody = await response.text();
  if (feedBody.length > 2_000_000) throw new Error('Feed response exceeded the 2 MB size limit.');
  const items = parseSachetFeed(feedBody).slice(0, 40);
  const identifiers = items.map((item) => value(item.guid) ?? value(item.link)).filter(Boolean);
  const known = identifiers.length ? await pool.query('SELECT external_id FROM source_records WHERE source_id=$1 AND external_id=ANY($2::text[])', [SOURCE_ID, identifiers.map((id) => `rss:${id}`)]) : { rows: [] };
  const knownSet = new Set(known.rows.map((row) => row.external_id));
  const parsedRecords = [];
  let skipped = 0;
  for (let start = 0; start < items.length; start += 5) {
    const group = await Promise.allSettled(items.slice(start, start + 5).map(async (item) => {
      const itemId = value(item.guid) ?? value(item.link);
      const capUrl = value(item.link);
      if (!itemId || !capUrl || knownSet.has(`rss:${itemId}`)) return null;
      const { data: capDoc } = await fetchXml(capUrl);
      const cap = capDoc.alert;
      if (!cap || value(cap.scope)?.toLowerCase() !== 'public' || value(cap.status)?.toLowerCase() !== 'actual' || !value(cap.identifier)) return null;
      const record = normalizeCap(cap);
      if (!record.sender || !record.sent || !['alert', 'update', 'cancel'].includes(record.messageType?.toLowerCase())) return null;
      record.sourceUrl = capUrl;
      const raw = JSON.stringify({ rss_item: item, cap });
      const digest = createHash('sha256').update(raw).digest('hex');
      return { itemId, record, raw, digest };
    }));
    for (const result of group) {
      if (result.status === 'fulfilled') {
        if (result.value) parsedRecords.push(result.value);
        else skipped += 1;
      } else {
        skipped += 1;
        console.error(JSON.stringify({ source: 'NDMA SACHET CAP', status: 'item_skipped', reason: result.reason?.message ?? 'invalid_item' }));
      }
    }
  }
  const client = await pool.connect();
  let imported = 0;
  try {
    await client.query('BEGIN');
    for (const row of parsedRecords) {
      const saved = await client.query(`INSERT INTO source_records(source_id,external_id,payload_hash,raw_payload,published_at,parser_version,parse_status)
        VALUES($1,$2,$3,$4::jsonb,$5,'sachet-cap-v1','parsed')
        ON CONFLICT(source_id,payload_hash) DO UPDATE SET fetched_at=now() RETURNING id`, [SOURCE_ID, `rss:${row.itemId}`, row.digest, row.raw, row.record.sent]);
      await storeAlert(client, row.record, saved.rows[0].id);
      imported += 1;
    }
    await client.query(`UPDATE data_sources SET last_attempt_at=now(),last_success_at=now(),health_status='healthy',last_error=NULL WHERE id=$1`, [SOURCE_ID]);
    await client.query('COMMIT');
    console.log(JSON.stringify({ source: 'NDMA SACHET CAP RSS', status: 'healthy', feed_items: items.length, imported, skipped }));
  } catch (error) {
    await client.query('ROLLBACK');
    await pool.query(`UPDATE data_sources SET last_attempt_at=now(),health_status='failed',last_error=$2 WHERE id=$1`, [SOURCE_ID, error?.message?.slice(0, 500) ?? 'feed failure']);
    throw error;
  } finally { client.release(); }
}

try {
  do {
    try { await poll(); }
    catch (error) {
      try {
        await pool.query(`UPDATE data_sources SET last_attempt_at=now(),health_status='failed',last_error=$2 WHERE id=$1`,
          [SOURCE_ID, error?.message?.slice(0, 500) || 'feed failure']);
      } catch { /* Preserve the original poll failure when health storage is unavailable. */ }
      console.error(JSON.stringify({ source: 'NDMA SACHET CAP RSS', status: 'failed', reason: error?.message || error?.code || 'feed failure' }));
      if (once) process.exitCode = 1;
    }
    if (once || stop.signal.aborted) break;
    await sleep(pollSeconds * 1000, undefined, { signal: stop.signal });
  } while (!stop.signal.aborted);
} catch (error) { if (error?.name !== 'AbortError') throw error; }
finally { await pool.end(); }
