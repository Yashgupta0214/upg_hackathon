import pg from "pg";
const [email, role] = process.argv.slice(2);
const roles = new Set(["resident", "verifier", "coordinator", "admin", "authority"]);
if (!email || !roles.has(role)) throw new Error("Usage: pnpm admin:role <email> <resident|verifier|coordinator|admin|authority>");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const client = await db.connect();
try {
  await client.query("BEGIN");
  const res = await client.query(`UPDATE app_users SET role=$2, updated_at=now() WHERE email=$1 RETURNING id, role`, [email, role]);
  if (!res.rowCount) throw new Error("No linked SafeSOS user found for that email");
  await client.query(`INSERT INTO audit_events(actor_type, action, entity_type, entity_id, after_state, reason) VALUES('system','user.role.changed','app_user',$1,$2::jsonb,'Explicit operator CLI grant')`, [res.rows[0].id, JSON.stringify({ role })]);
  await client.query("COMMIT");
  console.log(`Granted ${role} to ${email}`);
} catch(error) { await client.query("ROLLBACK"); throw error; }
finally { client.release(); await db.end(); }
