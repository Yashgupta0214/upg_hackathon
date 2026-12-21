import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const supabaseCaPath = resolve(process.cwd(), 'packages/database/certs/supabase-prod-ca-2021.crt');

export function postgresConnectionOptions(connectionString) {
  const parsed = new URL(connectionString);
  const isSupabase = parsed.hostname.endsWith('.pooler.supabase.com') || parsed.hostname.endsWith('.supabase.co');
  if (!isSupabase) return { connectionString };
  parsed.searchParams.delete('sslmode');
  parsed.searchParams.delete('sslrootcert');
  return { connectionString: parsed.toString(), ssl: { ca: readFileSync(supabaseCaPath, 'utf8'), rejectUnauthorized: true } };
}
