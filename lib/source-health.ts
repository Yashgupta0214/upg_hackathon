import { database } from "./db";

export async function sourceHealth() {
  const result = await database().query<{
    id: string;
    name: string;
    source_type: string;
    authority_name: string | null;
    enabled: boolean;
    polling_interval_seconds: number | null;
    last_attempt_at: Date | null;
    last_success_at: Date | null;
    last_error: string | null;
    health_status: string;
  }>(`SELECT id,name,source_type,authority_name,enabled,polling_interval_seconds,
             last_attempt_at,last_success_at,last_error,health_status
      FROM data_sources ORDER BY name,id LIMIT 100`);
  return result.rows;
}
