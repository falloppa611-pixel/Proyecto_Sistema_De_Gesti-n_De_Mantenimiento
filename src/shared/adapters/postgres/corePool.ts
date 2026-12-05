import { Pool } from 'pg';
export function createCorePool(): Pool {
  return new Pool({ host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 5433),
    database: process.env.DB_NAME || 'arquitectura', user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres', connectionTimeoutMillis: 5000, query_timeout: 5000 });
}
