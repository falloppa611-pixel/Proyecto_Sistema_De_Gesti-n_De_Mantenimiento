import { describe, expect, it, vi } from 'vitest';
import { CreateIncidentService } from '../../src/modules/incidents/application/CreateIncidentService';
import { UpdateIncidentStatusService } from '../../src/modules/incidents/application/UpdateIncidentStatusService';
import { InMemoryIncidentRepository } from '../../src/modules/incidents/adapters/memory/InMemoryIncidentRepository';
import { parseIncidentEvent } from '../../src/shared/domain/incident-events';
import { InMemoryUserRepository, InMemoryCategoryRepository } from '../helpers/fakes';

async function setup() {
  const users = new InMemoryUserRepository();
  const repository = new InMemoryIncidentRepository(users);
  const create = new CreateIncidentService(users, new InMemoryCategoryRepository(), repository);
  const update = new UpdateIncidentStatusService(users, repository);
  const { incident } = await create.execute({ reporterCode: 'EST-001', location: 'Aula 204',
    categoryId: 1, severity: 'media', description: 'Caso de concurrencia.' });
  return { users, repository, update, incident };
}

describe('Versiones e historial atómicos', () => {
  it('acepta un solo cambio concurrente y produce un historial y un evento', async () => {
    const { repository, update, incident } = await setup();
    const results = await Promise.allSettled([
      update.execute(incident.id, { specialistCode: 'TEC-ELEC-01', status: 'En proceso', expectedVersion: 1 }),
      update.execute(incident.id, { specialistCode: 'TEC-ELEC-01', status: 'Pausado', justification: 'Repuesto.', expectedVersion: 1 }),
    ]);
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find(result => result.status === 'rejected') as PromiseRejectedResult;
    expect(rejected.reason).toMatchObject({ statusCode: 409, code: 'CONFLICT' });
    const stored = await repository.findById(incident.id);
    expect(stored?.version).toBe(2);
    expect(await repository.findHistory(incident.id)).toHaveLength(1);
    const events = await repository.pendingEvents();
    expect(events).toHaveLength(2);
    expect(events.map(event => parseIncidentEvent(event).data.incidentVersion)).toEqual([1, 2]);
    expect(events[1].data.status).toBe(stored?.status);
    await expect(update.execute(incident.id, { specialistCode: 'TEC-ELEC-01', status: 'Terminado', expectedVersion: 1 }))
      .rejects.toMatchObject({ statusCode: 409 });
    expect(await repository.pendingEvents()).toHaveLength(2);
  });

  it('no cambia estado, historial ni eventos si falla la dependencia del adaptador', async () => {
    const { users, repository, update, incident } = await setup();
    vi.spyOn(users, 'findById').mockRejectedValue(new Error('Fallo simulado'));
    await expect(update.execute(incident.id, { specialistCode: 'TEC-ELEC-01', status: 'En proceso', expectedVersion: 1 }))
      .rejects.toThrow('Fallo simulado');
    expect((await repository.findById(incident.id))?.version).toBe(1);
    expect(await repository.findHistory(incident.id)).toEqual([]);
    expect(await repository.pendingEvents()).toHaveLength(1);
  });

  it('exige una versión esperada entera positiva', async () => {
    const { update, incident } = await setup();
    for (const expectedVersion of [undefined, 0, 1.2, '1']) {
      await expect(update.execute(incident.id, { specialistCode: 'TEC-ELEC-01', status: 'En proceso', expectedVersion }))
        .rejects.toMatchObject({ statusCode: 400 });
    }
  });
});
