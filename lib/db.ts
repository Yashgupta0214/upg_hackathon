import { Pool } from "pg";
import { postgresConnectionOptions } from "../packages/database/postgres-connection-options.mjs";
const shared = globalThis as typeof globalThis & {
  safeSOSPool?: Pool;
  safeSOSPoolUrl?: string;
  safeSOSShutdownRegistered?: boolean;
};
export function database(): Pool {
  const url =
    process.env.DATABASE_URL ||
    (process.env.NEXT_PHASE === "phase-production-build"
      ? "postgresql://build:build@127.0.0.1:5432/build"
      : undefined);
  if (!url) throw new Error("DATABASE_URL is missing");
  if (!shared.safeSOSPool || shared.safeSOSPoolUrl !== url) {
    shared.safeSOSPool?.end().catch(() => {});
    const pool = new Pool({
      ...postgresConnectionOptions(url),
      max: 5,
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 30000,
    });
    pool.on("error", (err) => console.error("[db] idle pool error", err.message));
    shared.safeSOSPool = pool;
    shared.safeSOSPoolUrl = url;
  }
  if (!shared.safeSOSShutdownRegistered) {
    shared.safeSOSShutdownRegistered = true;
    process.once("SIGTERM", () => {
      shared.safeSOSPool?.end().catch(() => {});
    });
  }
  return shared.safeSOSPool;
}
