import pg from "pg";
import { readFile, readdir } from "node:fs/promises";
import { postgresConnectionOptions } from "../packages/database/postgres-connection-options.mjs";

if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL before applying migrations");
const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();
try {
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(421991)");
  await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
  const dir = new URL("../packages/database/migrations/", import.meta.url);
  const names = (await readdir(dir)).filter(name => /^\d{4}_[a-z0-9_]+\.sql$/.test(name)).sort();
  for (const name of names) {
    const existing = await client.query("SELECT 1 FROM schema_migrations WHERE name = $1", [name]);
    if (existing.rowCount) continue;
    await client.query(await readFile(new URL(name, dir), "utf8"));
    await client.query("INSERT INTO schema_migrations(name) VALUES($1)", [name]);
    console.log(`Applied ${name}`);
  }
  await client.query("COMMIT");
} catch (error) { await client.query("ROLLBACK"); throw error; }
finally { await client.end(); }
