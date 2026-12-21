import { Pool } from "pg";
import { postgresConnectionOptions } from "../packages/database/postgres-connection-options.mjs";
const shared = globalThis as typeof globalThis & { safeSOSPool?: Pool; safeSOSPoolUrl?: string };
export function database(): Pool {
  const url = process.env.DATABASE_URL ?? (process.env.NEXT_PHASE === "phase-production-build" ? "postgresql://build:build@127.0.0.1:5432/build" : undefined);
  if (!url) throw new Error("DATABASE_URL is missing");
  if (!shared.safeSOSPool || shared.safeSOSPoolUrl !== url) {
    shared.safeSOSPool?.end().catch(() => {});
    shared.safeSOSPool = new Pool({ ...postgresConnectionOptions(url), max: 5 });
    shared.safeSOSPoolUrl = url;
  }
  return shared.safeSOSPool;
}
