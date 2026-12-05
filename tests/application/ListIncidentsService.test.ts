import { describe, expect, it, vi } from 'vitest';
import { ListIncidentsService } from '../../src/modules/incidents/application/ListIncidentsService';
import { Incident } from '../../src/modules/incidents/domain/incident';
import type { IncidentRepository } from '../../src/modules/incidents/index';
import type { UserRepository } from '../../src/modules/users/index';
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
  status: 'Asignado',
  assignedSpecialistId: testUsers[3].id,
  assignedSpecialistCode: 'TEC-ELEC-01',
  assignedSpecialistName: 'Jorge Ramírez',
  notificationMessage: 'Asignado.',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

function setup() {
  const findByInstitutionalCode = vi.fn();
  const users: UserRepository = {
    findByInstitutionalCode,
    findById: vi.fn(),
    findAvailableSpecialistBySpecialty: vi.fn(),
  };
  const findAll = vi.fn();
  const incidents: IncidentRepository = {
    create: vi.fn(),
    findById: vi.fn(),
    findAll,
    updateStatus: vi.fn(),
    findHistory: vi.fn(),
  };
  const service = new ListIncidentsService(users, incidents);
  return { service, findByInstitutionalCode, findAll };
}

describe('ListIncidentsService (R-03)', () => {
  it('lista todos los incidentes cuando no se filtra por especialista', async () => {
    const { service, findAll } = setup();
    findAll.mockResolvedValue([incident]);

    const result = await service.execute();

    expect(findAll).toHaveBeenCalledWith();
    expect(result).toEqual([incident]);
  });

  it('filtra por especialidad y asignación cuando recibe specialistCode', async () => {
    const { service, findByInstitutionalCode, findAll } = setup();
    findByInstitutionalCode.mockResolvedValue(testUsers[3]);
    findAll.mockResolvedValue([incident]);

    const result = await service.execute('TEC-ELEC-01');

    expect(findByInstitutionalCode).toHaveBeenCalledWith('TEC-ELEC-01');
    expect(findAll).toHaveBeenCalledWith({
      specialty: 'electricidad',
      specialistId: testUsers[3].id,
    });
    expect(result).toEqual([incident]);
  });

  it('responde 404 si el código del especialista no existe', async () => {
    const { service, findByInstitutionalCode } = setup();
    findByInstitutionalCode.mockResolvedValue(null);

    await expect(service.execute('NO-EXISTE')).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
  });

  it('responde 403 si el usuario no es técnico', async () => {
    const { service, findByInstitutionalCode } = setup();
    findByInstitutionalCode.mockResolvedValue(testUsers[0]);

    await expect(service.execute('EST-001')).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  });

  it('responde 403 si el técnico no tiene especialidad configurada', async () => {
    const { service, findByInstitutionalCode } = setup();
    findByInstitutionalCode.mockResolvedValue({
      ...testUsers[3],
      specialty: null,
    });

    await expect(service.execute('TEC-ELEC-01')).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  });
});
