import { describe, expect, it, vi } from 'vitest';
import type { Pool } from 'pg';
import { PostgresAuthenticationRepository } from '../../src/modules/users/adapters/postgres/PostgresAuthenticationRepository';

function setup() {
  const query = vi.fn().mockResolvedValue({ rows: [] });
  return { query, repository: new PostgresAuthenticationRepository({ query } as unknown as Pool) };
}

describe('PostgresAuthenticationRepository', () => {
  it('obtiene solo el hash de contraseña y trata cuentas sin credenciales como no autenticables', async () => {
    const { query, repository } = setup();
    expect(await repository.getPasswordHash('user-id')).toBeNull();
    query.mockResolvedValue({ rows: [{ password_hash: 'scrypt$salt$hash' }] });
    expect(await repository.getPasswordHash('user-id')).toBe('scrypt$salt$hash');
    expect(query).toHaveBeenLastCalledWith('SELECT password_hash FROM users WHERE id = $1', ['user-id']);
  });

  it('guarda el digest de sesión y consulta únicamente sesiones vigentes', async () => {
    const { query, repository } = setup();
    const expiresAt = new Date(Date.now() + 100000);
    await repository.createSession({ tokenHash: 'a'.repeat(64), userId: 'user-id', expiresAt });
    expect(query.mock.calls[0][1]).toEqual(['a'.repeat(64), 'user-id', expiresAt]);
    query.mockResolvedValue({ rows: [{ token_hash: 'a'.repeat(64), user_id: 'user-id', expires_at: expiresAt }] });
    expect(await repository.findSession('a'.repeat(64))).toEqual({ tokenHash: 'a'.repeat(64), userId: 'user-id', expiresAt });
    expect(query.mock.lastCall?.[0]).toContain('expires_at > NOW()');
    query.mockResolvedValue({ rows: [] });
    expect(await repository.findSession('missing')).toBeNull();
  });

  it('revoca sesiones y registra rechazos con usuario, ruta y tiempo mediante parámetros', async () => {
    const { query, repository } = setup();
    await repository.deleteSession('digest');
    expect(query).toHaveBeenLastCalledWith('DELETE FROM auth_sessions WHERE token_hash = $1', ['digest']);
    const occurredAt = new Date();
    await repository.recordDenial({ actorId: 'user-id', method: 'PATCH', path: '/api/incidents/id/status', statusCode: 403, occurredAt });
    expect(query.mock.lastCall?.[0]).toContain('INSERT INTO security_audit');
    expect(query.mock.lastCall?.[1]).toEqual(['user-id', 'PATCH', '/api/incidents/id/status', 403, occurredAt]);
  });
});
