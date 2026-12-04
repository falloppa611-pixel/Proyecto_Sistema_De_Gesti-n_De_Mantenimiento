import { describe, expect, it } from 'vitest';
import { CreateIncidentService } from '../../src/modules/incidents/application/CreateIncidentService';
import { UpdateIncidentStatusService } from '../../src/modules/incidents/application/UpdateIncidentStatusService';
import { GetIncidentHistoryService } from '../../src/modules/incidents/application/GetIncidentHistoryService';
import { InMemoryIncidentRepository } from '../../src/modules/incidents/adapters/memory/InMemoryIncidentRepository';
import { createApp } from '../../src/app';
import { InMemoryCategoryRepository, InMemoryUserRepository } from '../helpers/fakes';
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
    const updated = await update.execute(incident.id, {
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
    const pool = {
      query: async (sql: string) => {
        queries.push(sql);
        throw new Error('This request must not access PostgreSQL incident storage');
      },
    } as unknown as Pool;
    const server = createServer(createApp(pool, 'memory'));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Missing test port');
      const response = await fetch(`http://127.0.0.1:${address.port}/api/incidents`);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ data: [] });
      expect(queries).toEqual([]);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
        server.closeAllConnections();
      });
    }
  });
});
