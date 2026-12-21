import pg from "pg";
import { readFile } from "node:fs/promises";

if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL before applying migrations");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(421991)");
  await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
  const name = "0001_initial.sql";
  const existing = await client.query("SELECT 1 FROM schema_migrations WHERE name = $1", [name]);
  if (!existing.rowCount) {
    const sql = await readFile(new URL("../packages/database/migrations/0001_initial.sql", import.meta.url), "utf8");
    await client.query(sql);
    await client.query("INSERT INTO schema_migrations(name) VALUES($1)", [name]);
    console.log(`Applied ${name}`);
  } else console.log(`${name} already applied`);
  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally { await client.end(); }
