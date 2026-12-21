import { Pool } from "pg";
const shared = globalThis as typeof globalThis & { safeSOSPool?: Pool };
export function database(): Pool {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing");
  return shared.safeSOSPool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
}
