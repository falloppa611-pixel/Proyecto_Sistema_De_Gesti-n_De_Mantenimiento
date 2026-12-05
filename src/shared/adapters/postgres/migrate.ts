import type { Pool } from 'pg';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
export async function migrate(pool: Pool, directory: string, lockName: string): Promise<void> {
  const client = await pool.connect();
  let locked = false;
  try {
    await client.query('SELECT pg_advisory_lock(hashtext($1))', [lockName]);
    locked = true;
    for (const file of readdirSync(directory).filter(name => name.endsWith('.sql')).sort()) {
      await client.query(readFileSync(join(directory, file), 'utf8'));
    }
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    if (locked) await client.query('SELECT pg_advisory_unlock(hashtext($1))', [lockName]).catch(() => undefined);
    client.release();
  }
}
