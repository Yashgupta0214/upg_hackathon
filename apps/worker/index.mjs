import pg from 'pg';
import { setTimeout } from 'node:timers/promises';
import { pollSource, sources } from './ingest.mjs';

if (process.env.DEMO_MODE !== 'true') throw new Error('Set DEMO_MODE=true to run the fixture worker.');
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const rawPollSeconds = process.env.WORKER_POLL_SECONDS?.trim();
const intervalSeconds = rawPollSeconds ? Number(rawPollSeconds) : 300;
if (!Number.isInteger(intervalSeconds) || intervalSeconds < 10 || intervalSeconds > 86400) {
  throw new Error('WORKER_POLL_SECONDS must be an integer from 10 to 86400.');
}

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 1,
  connectionTimeoutMillis: 5000,
  statement_timeout: 10000,
});
const stop = new AbortController();
const once = process.argv.includes('--once');
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => stop.abort());
pool.on('error', () => console.error('Fixture worker lost an idle database connection.'));

try {
  do {
    let failed = false;
    for (const source of sources) {
      if (stop.signal.aborted) break;
      try {
        const result = await pollSource(pool, source, intervalSeconds);
        console.log(JSON.stringify(result));
        failed ||= result.status === 'failed';
      } catch (error) {
        console.error(JSON.stringify({ source: source.name, status: 'failed', code: error?.code ?? 'POLL_FAILED' }));
        failed = true;
      }
    }
    if (once) {
      if (failed) process.exitCode = 1;
      break;
    }
    await setTimeout(intervalSeconds * 1000, undefined, { signal: stop.signal });
  } while (!stop.signal.aborted);
} catch (error) {
  if (error?.name !== 'AbortError') throw error;
} finally {
  await pool.end();
}
