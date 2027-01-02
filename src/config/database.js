import pg from 'pg';
import { env } from './env.js';

const { Pool } = pg;

export const pool = env.DATABASE_URL
  ? new Pool({
      connectionString: env.DATABASE_URL,
      max: env.DB_POOL_MAX,
      ssl: env.DB_SSL === 'true' ? { rejectUnauthorized: true } : false,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 8_000,
      statement_timeout: 15_000,
      query_timeout: 20_000,
      keepAlive: true
    })
  : null;

if (pool) {
  pool.on('error', (error) => {
    // Do not log connection strings or credentials.
    console.error('Unexpected PostgreSQL pool error:', error.message);
  });
}

export async function checkDatabase() {
  if (!pool) return { configured: false, connected: false };
  const result = await pool.query('select 1 as ok');
  return { configured: true, connected: result.rows[0]?.ok === 1 };
}
