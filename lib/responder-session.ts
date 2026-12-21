import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { actor, type Role } from "./authorization";
import { database } from "./db";

export const RESPONDER_COOKIE_NAME = "safesos_responder_session";
const SESSION_TTL_SECONDS = 12 * 60 * 60;
const RESPONDER_EMAIL = "responder-pass@safesos.local";
const ALLOWED_ROLES: ReadonlySet<Role> = new Set(["authority", "admin", "coordinator", "verifier"]);

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

function signingSecret(): string | null {
  const secret = process.env.BETTER_AUTH_SECRET || process.env.REPORT_TOKEN_SECRET || process.env.RATE_LIMIT_SECRET;
  return secret && secret.length >= 32 ? secret : null;
}

export function responderPasswordValue(): string {
  return process.env.RESPONDER_PASSWORD || process.env.ADMIN_PASSWORD || "";
}

export function isResponderPasswordConfigured(): boolean {
  const password = responderPasswordValue();
  return Boolean(password.length >= 6 && signingSecret());
}

export function verifyResponderPassword(candidate: string): boolean {
  const configured = responderPasswordValue();
  if (!configured || configured.length < 6 || !candidate) return false;
  return timingSafeEqual(digest(candidate), digest(configured));
}

export function createResponderSessionCookieValue(): string {
  const secret = signingSecret();
  if (!secret) throw new Error("A 32+ character signing secret is required for responder sessions.");
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = `responder.${exp}`;
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyResponderSessionCookie(headers: Headers): boolean {
  if (!isResponderPasswordConfigured()) return false;
  const secret = signingSecret();
  if (!secret) return false;
  const cookieHeader = headers.get("cookie") ?? "";
  const match = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${RESPONDER_COOKIE_NAME}=`));
  if (!match) return false;
  const value = match.slice(RESPONDER_COOKIE_NAME.length + 1);
  const parts = value.split(".");
  if (parts.length !== 3 || parts[0] !== "responder") return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp <= Math.floor(Date.now() / 1000)) return false;
  const expectedSig = createHmac("sha256", secret).update(`${parts[0]}.${parts[1]}`).digest("base64url");
  return timingSafeEqual(digest(parts[2]), digest(expectedSig));
}

const shared = globalThis as typeof globalThis & { safeSOSResponderUserId?: string };

export async function getOrCreateResponderActor(): Promise<{ id: string; role: "authority" }> {
  if (shared.safeSOSResponderUserId) {
    return { id: shared.safeSOSResponderUserId, role: "authority" };
  }
  const pool = database();
  const existing = await pool.query<{ id: string }>(
    `SELECT id FROM app_users WHERE email = $1 LIMIT 1`,
    [RESPONDER_EMAIL],
  );
  if (existing.rowCount && existing.rows[0]) {
    await pool.query(
      `UPDATE app_users SET display_name = 'Police & Fire Responder', role = 'authority', is_active = true, updated_at = now() WHERE id = $1`,
      [existing.rows[0].id],
    );
    shared.safeSOSResponderUserId = existing.rows[0].id;
    return { id: existing.rows[0].id, role: "authority" };
  }
  const inserted = await pool.query<{ id: string }>(
    `INSERT INTO app_users(id, display_name, email, role, is_active)
     VALUES(gen_random_uuid(), 'Police & Fire Responder', $1, 'authority', true)
     ON CONFLICT (email) DO UPDATE SET display_name = 'Police & Fire Responder', role = 'authority', is_active = true, updated_at = now()
     RETURNING id`,
    [RESPONDER_EMAIL],
  );
  shared.safeSOSResponderUserId = inserted.rows[0].id;
  return { id: inserted.rows[0].id, role: "authority" };
}

export async function responderActor(headers: Headers): Promise<{ id: string; role: Role } | null> {
  if (verifyResponderSessionCookie(headers)) {
    return getOrCreateResponderActor();
  }
  const user = await actor(headers);
  if (!user || !ALLOWED_ROLES.has(user.role)) return null;
  return user;
}

export function responderCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}
