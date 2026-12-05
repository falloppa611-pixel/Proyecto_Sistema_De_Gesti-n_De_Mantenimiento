import { describe, expect, it } from 'vitest';
import { CreateIncidentService } from '../../src/modules/incidents/application/CreateIncidentService';
import { UpdateIncidentStatusService } from '../../src/modules/incidents/application/UpdateIncidentStatusService';
import { GetIncidentHistoryService } from '../../src/modules/incidents/application/GetIncidentHistoryService';
import { InMemoryIncidentRepository } from '../../src/modules/incidents/adapters/memory/InMemoryIncidentRepository';
import { createApp } from '../../src/app';
import { InMemoryCategoryRepository, InMemoryUserRepository, testUsers } from '../helpers/fakes';
import { DEMO_PASSWORD, DEMO_PASSWORD_HASH } from '../helpers/demo-credential';
import type { Pool } from 'pg';
import { createServer } from 'node:http';

describe('Substitution of the incident persistence adapter', () => {
  it('runs creation, assignment and history using the same application services', async () => {
    const users = new InMemoryUserRepository();
    const categories = new InMemoryCategoryRepository();
    const incidents = new InMemoryIncidentRepository(users);
    const create = new CreateIncidentService(users, categories, incidents);
    const update = new UpdateIncidentStatusService(users, incidents);
    const history = new GetIncidentHistoryService(incidents);
    const { incident } = await create.execute({
      reporterCode: 'EST-001', location: 'Aula 204', categoryId: 1,
      severity: 'media', description: 'Las luces no encienden.',
    });
    expect(incident.status).toBe('Asignado');
    expect(incident.priority).toBe('alta');
    const updated = await update.execute(incident.id, { expectedVersion: 1,
      specialistCode: 'TEC-ELEC-01', status: 'En proceso',
    });
    expect(updated.status).toBe('En proceso');
    expect(await history.execute(incident.id)).toMatchObject([{
      previousStatus: 'Asignado', newStatus: 'En proceso', changedByCode: 'TEC-ELEC-01',
    }]);
    updated.status = 'Cancelado';
    expect((await incidents.findById(incident.id))?.status).toBe('En proceso');
  });

  it('selects the memory adapter in the composition without querying the incident table', async () => {
    const queries: string[] = [];
    let session: { token_hash: string; user_id: string; expires_at: Date } | undefined;
    const user = testUsers[0];
    const userRow = {
      id: user.id, institutional_code: user.institutionalCode, full_name: user.fullName,
      role: user.role, specialty: user.specialty, is_available: user.isAvailable, created_at: user.createdAt,
    };
    const pool = {
      query: async (sql: string, values: any[]) => {
        queries.push(sql);
        if (sql.includes('SELECT password_hash')) return { rows: [{ password_hash: DEMO_PASSWORD_HASH }] };
        if (sql.includes('FROM users WHERE')) return { rows: [userRow] };
        if (sql.includes('INSERT INTO auth_sessions')) {
          session = { token_hash: values[0], user_id: values[1], expires_at: values[2] };
          return { rows: [] };
        }
        if (sql.includes('FROM auth_sessions')) return { rows: session ? [session] : [] };
        throw new Error('Unexpected PostgreSQL access in the adapter substitution test');
      },
    } as unknown as Pool;
    const server = createServer(createApp(pool, 'memory'));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Missing test port');
      const baseUrl = `http://127.0.0.1:${address.port}`;
      const login = await fetch(`${baseUrl}/api/auth/validate`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ institutionalCode: 'EST-001', role: 'estudiante', password: DEMO_PASSWORD }),
      });
      expect(login.status).toBe(200);
      const { accessToken } = await login.json() as { accessToken: string };
      const response = await fetch(`${baseUrl}/api/incidents`, {
        headers: { authorization: `Bearer ${accessToken}` },
      });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ data: [] });
      expect(queries.some((sql) => /\bincidents\b/.test(sql))).toBe(false);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
        server.closeAllConnections();
      });
    }
  });
});
