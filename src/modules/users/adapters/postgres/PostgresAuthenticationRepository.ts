import type { Pool } from 'pg';
import type { AccessDenial, CredentialRepository, SessionRecord, SessionRepository, SecurityAuditRepository } from '../../domain/authentication';

export class PostgresAuthenticationRepository implements CredentialRepository, SessionRepository, SecurityAuditRepository {
  constructor(private readonly pool: Pool) {}

  async getPasswordHash(userId: string): Promise<string | null> {
    const result = await this.pool.query<{ password_hash: string | null }>(
      'SELECT password_hash FROM users WHERE id = $1', [userId],
    );
    return result.rows[0]?.password_hash ?? null;
  }

  async createSession(session: SessionRecord): Promise<void> {
    await this.pool.query(
      'INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
      [session.tokenHash, session.userId, session.expiresAt],
    );
  }

  async findSession(tokenHash: string): Promise<SessionRecord | null> {
    const result = await this.pool.query<{ token_hash: string; user_id: string; expires_at: Date }>(
      'SELECT token_hash, user_id, expires_at FROM auth_sessions WHERE token_hash = $1 AND expires_at > NOW()',
      [tokenHash],
    );
    const row = result.rows[0];
    return row ? { tokenHash: row.token_hash, userId: row.user_id, expiresAt: row.expires_at } : null;
  }

  async deleteSession(tokenHash: string): Promise<void> {
    await this.pool.query('DELETE FROM auth_sessions WHERE token_hash = $1', [tokenHash]);
  }

  async recordDenial(denial: AccessDenial): Promise<void> {
    await this.pool.query(
      `INSERT INTO security_audit (actor_id, method, path, status_code, occurred_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [denial.actorId, denial.method, denial.path, denial.statusCode, denial.occurredAt],
    );
  }
}
