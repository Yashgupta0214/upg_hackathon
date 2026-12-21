import type { PoolConfig } from 'pg';
export function postgresConnectionOptions(connectionString: string): Pick<PoolConfig, 'connectionString' | 'ssl'>;
