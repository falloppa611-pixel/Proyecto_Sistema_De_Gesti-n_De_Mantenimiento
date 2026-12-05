import { describe, expect, it, vi } from 'vitest';
import { GetIncidentHistoryService } from '../../src/modules/incidents/application/GetIncidentHistoryService';
import { Incident, IncidentHistoryEntry } from '../../src/modules/incidents/domain/incident';
import type { IncidentRepository } from '../../src/modules/incidents/index';
import { testUsers } from '../helpers/fakes';

const incident: Incident = {
  version: 1,
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  reporterId: testUsers[0].id,
  reporterCode: 'EST-001',
  reporterName: 'Ana Torres',
  location: 'Aula 204',
  categoryId: 1,
  categoryName: 'Electricidad',
  categorySubcategory: 'Iluminación',
  categorySpecialty: 'electricidad',
  severity: 'media',
  priority: 'alta',
  description: 'Las luces no encienden.',
  status: 'En proceso',
  assignedSpecialistId: testUsers[3].id,
  assignedSpecialistCode: 'TEC-ELEC-01',
  assignedSpecialistName: 'Jorge Ramírez',
  notificationMessage: 'Asignado.',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-02T00:00:00.000Z'),
};

const historyEntry: IncidentHistoryEntry = {
  id: 1,
  incidentId: incident.id,
  changedById: testUsers[3].id,
  changedByCode: 'TEC-ELEC-01',
  changedByName: 'Jorge Ramírez',
  previousStatus: 'Asignado',
  newStatus: 'En proceso',
  justification: null,
  changedAt: new Date('2026-01-02T00:00:00.000Z'),
};

function setup() {
  const findById = vi.fn();
  const findHistory = vi.fn();
  const incidents: IncidentRepository = {
    create: vi.fn(),
    findById,
    findAll: vi.fn(),
    updateStatus: vi.fn(),
    findHistory,
  };
  const service = new GetIncidentHistoryService(incidents);
  return { service, findById, findHistory };
}

describe('GetIncidentHistoryService (QA-03)', () => {
  it('devuelve el historial cuando el incidente existe', async () => {
    const { service, findById, findHistory } = setup();
    findById.mockResolvedValue(incident);
    findHistory.mockResolvedValue([historyEntry]);

    const result = await service.execute(incident.id);

    expect(findById).toHaveBeenCalledWith(incident.id);
    expect(findHistory).toHaveBeenCalledWith(incident.id);
    expect(result).toEqual([historyEntry]);
  });

  it('responde 404 si el incidente no existe', async () => {
    const { service, findById, findHistory } = setup();
    findById.mockResolvedValue(null);

    await expect(service.execute(incident.id)).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
    expect(findHistory).not.toHaveBeenCalled();
  });

  it('rechaza un id que no es UUID con 400', async () => {
    const { service } = setup();

    await expect(service.execute('no-es-uuid')).rejects.toMatchObject({ statusCode: 400 });
  });
});
