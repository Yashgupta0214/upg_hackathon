import { auth } from "./auth";
import { database } from "./db";

export type Role = "resident" | "verifier" | "coordinator" | "admin" | "authority";
// Identity must be explicitly linked by an administrator, never by client input or email.
export async function actor(headers: Headers): Promise<{ id: string; role: Role } | null> {
  const session = await auth.api.getSession({ headers });
  if (!session) return null;
  const result = await database().query<{ id: string; role: Role }>(
    `SELECT u.id, u.role FROM app_users u JOIN auth_user_links l ON l.app_user_id = u.id WHERE l.auth_user_id = $1 AND u.is_active`,
    [session.user.id]);
  return result.rows[0] ?? null;
}
