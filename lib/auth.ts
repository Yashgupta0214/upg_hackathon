import { betterAuth } from "better-auth";
import { database } from "./db";

const pool = database();
export const auth = betterAuth({
  database: pool,
  baseURL: process.env.BETTER_AUTH_URL || (process.env.NEXT_PHASE === "phase-production-build" ? "http://localhost:3000" : undefined),
  secret: process.env.BETTER_AUTH_SECRET || (process.env.NEXT_PHASE === "phase-production-build" ? "build-only-secret-not-valid-at-runtime-000000000000000000000000" : undefined),
  emailAndPassword: { enabled: true, minPasswordLength: 12 },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          const client = await pool.connect();
          try {
            await client.query("BEGIN");
            const existing = await client.query<{ id: string; role: string }>(
              `SELECT id, role FROM app_users WHERE email = $1 FOR UPDATE`,
              [user.email],
            );
            let appUserId: string;
            if (existing.rowCount && existing.rows[0]) {
              const row = existing.rows[0];
              if (row.role !== "resident") {
                throw new Error("Cannot auto-link newly created user to a non-resident account.");
              }
              const linked = await client.query(
                `SELECT 1 FROM auth_user_links WHERE app_user_id = $1`,
                [row.id],
              );
              if (linked.rowCount) {
                throw new Error("Cannot auto-link newly created user to an already-linked account.");
              }
              appUserId = row.id;
            } else {
              const inserted = await client.query<{ id: string }>(
                `INSERT INTO app_users(id, display_name, email, role) VALUES(gen_random_uuid(), $1, $2, 'resident') RETURNING id`,
                [user.name, user.email],
              );
              appUserId = inserted.rows[0].id;
            }
            await client.query(`INSERT INTO auth_user_links(auth_user_id, app_user_id) VALUES($1, $2) ON CONFLICT (auth_user_id) DO NOTHING`, [user.id, appUserId]);
            await client.query("COMMIT");
          } catch (error) { await client.query("ROLLBACK"); throw error; }
          finally { client.release(); }
        },
      },
    },
  },
});
