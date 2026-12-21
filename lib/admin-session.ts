import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { database } from "./db";

export const ADMIN_COOKIE_NAME = "safesos_admin_session";
const SESSION_TTL_SECONDS = 12 * 60 * 60;
const ADMIN_EMAIL = "admin-pass@safesos.local";

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

function signingSecret(): string | null {
  const secret = process.env.BETTER_AUTH_SECRET || process.env.REPORT_TOKEN_SECRET || process.env.RATE_LIMIT_SECRET;
  return secret && secret.length >= 32 ? secret : null;
}

export function isAdminPasswordConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.length >= 6 && signingSecret());
}

export function verifyAdminPassword(candidate: string): boolean {
  const configured = process.env.ADMIN_PASSWORD;
  if (!configured || configured.length < 6 || !candidate) return false;
  return timingSafeEqual(digest(candidate), digest(configured));
}

export function createAdminSessionCookieValue(): string {
  const secret = signingSecret();
  if (!secret) throw new Error("A 32+ character signing secret is required for admin sessions.");
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = `admin.${exp}`;
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyAdminSessionCookie(headers: Headers): boolean {
  if (!isAdminPasswordConfigured()) return false;
  const secret = signingSecret();
  if (!secret) return false;
  const cookieHeader = headers.get("cookie") ?? "";
  const match = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${ADMIN_COOKIE_NAME}=`));
  if (!match) return false;
  const value = match.slice(ADMIN_COOKIE_NAME.length + 1);
  const parts = value.split(".");
  if (parts.length !== 3 || parts[0] !== "admin") return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp <= Math.floor(Date.now() / 1000)) return false;
  const expectedSig = createHmac("sha256", secret).update(`${parts[0]}.${parts[1]}`).digest("base64url");
  return timingSafeEqual(digest(parts[2]), digest(expectedSig));
}

const shared = globalThis as typeof globalThis & { safeSOSAdminUserId?: string };

export async function getOrCreateAdminActor(): Promise<{ id: string; role: "admin" }> {
  if (shared.safeSOSAdminUserId) {
    return { id: shared.safeSOSAdminUserId, role: "admin" };
  }
  const pool = database();
  const existing = await pool.query<{ id: string }>(
    `SELECT id FROM app_users WHERE email = $1 LIMIT 1`,
    [ADMIN_EMAIL],
  );
  if (existing.rowCount && existing.rows[0]) {
    await pool.query(`UPDATE app_users SET role = 'admin', is_active = true, updated_at = now() WHERE id = $1`, [existing.rows[0].id]);
    shared.safeSOSAdminUserId = existing.rows[0].id;
    return { id: existing.rows[0].id, role: "admin" };
  }
  const inserted = await pool.query<{ id: string }>(
    `INSERT INTO app_users(id, display_name, email, role, is_active)
     VALUES(gen_random_uuid(), 'Admin', $1, 'admin', true)
     ON CONFLICT (email) DO UPDATE SET role = 'admin', is_active = true, updated_at = now()
     RETURNING id`,
    [ADMIN_EMAIL],
  );
  shared.safeSOSAdminUserId = inserted.rows[0].id;
  return { id: inserted.rows[0].id, role: "admin" };
}

export function adminCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}
