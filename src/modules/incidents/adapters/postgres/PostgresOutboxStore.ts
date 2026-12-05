import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { OutboxStore, ClaimedEvent } from '../../domain/publishing';
export class PostgresOutboxStore implements OutboxStore {
  constructor(private readonly pool: Pool) {}
  async claimNext(): Promise<ClaimedEvent | null> {
    const result = await this.pool.query<{ event_id: string; lease_token: string; payload: unknown }>(`
      WITH candidate AS (
        SELECT event_id FROM event_outbox WHERE published_at IS NULL AND next_attempt_at <= NOW()
          AND (locked_until IS NULL OR locked_until < NOW())
        ORDER BY created_at, aggregate_id, aggregate_version, event_id FOR UPDATE SKIP LOCKED LIMIT 1
      ) UPDATE event_outbox o SET lease_token = $1, locked_until = NOW() + INTERVAL '15 seconds',
          publish_attempts = publish_attempts + 1
        FROM candidate c WHERE o.event_id = c.event_id RETURNING o.event_id, o.lease_token, o.payload`, [randomUUID()]);
    const row = result.rows[0];
    return row ? { eventId: row.event_id, leaseToken: row.lease_token, payload: row.payload } : null;
  }
  async markPublished(eventId: string, leaseToken: string): Promise<boolean> {
    const result = await this.pool.query(`UPDATE event_outbox SET published_at = NOW(), lease_token = NULL,
      locked_until = NULL, last_error = NULL WHERE event_id = $1 AND lease_token = $2 AND published_at IS NULL`, [eventId, leaseToken]);
    return result.rowCount === 1;
  }
  async releaseFailure(eventId: string, leaseToken: string): Promise<void> {
    await this.pool.query(`UPDATE event_outbox SET lease_token = NULL, locked_until = NULL,
      next_attempt_at = NOW() + INTERVAL '1 second', last_error = 'Publicacion no confirmada'
      WHERE event_id = $1 AND lease_token = $2 AND published_at IS NULL`, [eventId, leaseToken]);
  }
}
