import { describe, expect, it, vi } from 'vitest';
import { CreateIncidentService } from '../../src/modules/incidents/application/CreateIncidentService';
import type { CategoryRepository } from '../../src/modules/catalog/index';
import type { IncidentRepository } from '../../src/modules/incidents/index';
import type { UserRepository } from '../../src/modules/users/index';
import { testCategories, testUsers } from '../helpers/fakes';

const reporter = testUsers.find((user) => user.institutionalCode === 'EST-001')!;
const electricista = testUsers.find((user) => user.institutionalCode === 'TEC-ELEC-01')!;

const validInput = {
  reporterCode: 'EST-001',
  location: 'Aula 204',
  categoryId: 1,
  severity: 'media',
  description: 'Las luces del aula no encienden.',
};

function setup() {
  const findByInstitutionalCode = vi.fn();
  const findAvailableSpecialistBySpecialty = vi.fn();
  const users: UserRepository = {
    findByInstitutionalCode,
    findById: vi.fn(),
    findAvailableSpecialistBySpecialty,
  };

  const findCategoryById = vi.fn();
  const categories: CategoryRepository = {
    findAll: vi.fn(),
    findById: findCategoryById,
  };

  const createIncident = vi.fn();
  const incidents: IncidentRepository = {
    create: createIncident,
    findById: vi.fn(),
    findAll: vi.fn(),
    updateStatus: vi.fn(),
    findHistory: vi.fn(),
  };

  const service = new CreateIncidentService(users, categories, incidents);
  return {
    service,
    findByInstitutionalCode,
    findAvailableSpecialistBySpecialty,
    findCategoryById,
    createIncident,
  };
}

describe('CreateIncidentService (CU-02 y CU-03)', () => {
  it('crea el reporte, calcula la prioridad y asigna un técnico disponible', async () => {
    const {
      service,
      findByInstitutionalCode,
      findCategoryById,
      findAvailableSpecialistBySpecialty,
      createIncident,
    } = setup();
    findByInstitutionalCode.mockResolvedValue(reporter);
    findCategoryById.mockResolvedValue(testCategories[0]);
    findAvailableSpecialistBySpecialty.mockResolvedValue(electricista);

    const result = await service.execute(validInput);

    expect(findByInstitutionalCode).toHaveBeenCalledWith('EST-001');
    expect(findCategoryById).toHaveBeenCalledWith(1);
    expect(findAvailableSpecialistBySpecialty).toHaveBeenCalledWith('electricidad');
    expect(result.incident.status).toBe('Asignado');
    expect(result.incident.priority).toBe('alta');
    expect(result.incident.assignedSpecialistCode).toBe('TEC-ELEC-01');
    expect(result.incident.assignedSpecialistId).toBe(electricista.id);
    expect(result.notificationMessage).toContain('Jorge Ramírez');
    expect(result.incident.id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(createIncident).toHaveBeenCalledTimes(1);
    expect(createIncident).toHaveBeenCalledWith(result.incident);
  });

  it('deja el incidente En espera cuando no hay técnico disponible', async () => {
    const {
      service,
      findByInstitutionalCode,
      findCategoryById,
      findAvailableSpecialistBySpecialty,
      createIncident,
    } = setup();
    findByInstitutionalCode.mockResolvedValue(reporter);
    findCategoryById.mockResolvedValue(testCategories[4]);
    findAvailableSpecialistBySpecialty.mockResolvedValue(null);

    const result = await service.execute({ ...validInput, categoryId: 5 });

    expect(result.incident.status).toBe('En espera');
    expect(result.incident.assignedSpecialistId).toBeNull();
    expect(result.incident.assignedSpecialistCode).toBeNull();
    expect(result.notificationMessage).toContain('En espera');
    expect(createIncident).toHaveBeenCalledTimes(1);
  });

  it('usa la gravedad cuando supera la prioridad por defecto de la categoría', async () => {
    const { service, findByInstitutionalCode, findCategoryById, findAvailableSpecialistBySpecialty } =
      setup();
    findByInstitutionalCode.mockResolvedValue(reporter);
    findCategoryById.mockResolvedValue(testCategories[4]);
    findAvailableSpecialistBySpecialty.mockResolvedValue(null);

    const result = await service.execute({
      ...validInput,
      categoryId: 5,
      severity: 'critica',
    });

    expect(result.incident.priority).toBe('critica');
  });

  it('rechaza campos obligatorios ausentes o vacíos con 400', async () => {
    const { service, createIncident } = setup();

    await expect(service.execute({ ...validInput, reporterCode: '   ' })).rejects.toMatchObject({
      statusCode: 400,
    });
    await expect(service.execute({ ...validInput, location: '' })).rejects.toMatchObject({
      statusCode: 400,
    });
    await expect(service.execute({ ...validInput, categoryId: '1' })).rejects.toMatchObject({
      statusCode: 400,
    });
    await expect(service.execute({ ...validInput, severity: 'urgente' })).rejects.toMatchObject({
      statusCode: 400,
    });
    await expect(service.execute({ ...validInput, description: ' ' })).rejects.toMatchObject({
      statusCode: 400,
    });
    expect(createIncident).not.toHaveBeenCalled();
  });

  it('rechaza campos adicionales no previstos por el contrato', async () => {
    const { service } = setup();

    await expect(
      service.execute({ ...validInput, priority: 'critica' }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('responde 404 si el usuario reportante no existe', async () => {
    const { service, findByInstitutionalCode, findCategoryById, createIncident } = setup();
    findByInstitutionalCode.mockResolvedValue(null);

    await expect(service.execute(validInput)).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
    expect(findCategoryById).not.toHaveBeenCalled();
    expect(createIncident).not.toHaveBeenCalled();
  });

  it('responde 404 si la categoría no existe', async () => {
    const { service, findByInstitutionalCode, findCategoryById, createIncident } = setup();
    findByInstitutionalCode.mockResolvedValue(reporter);
    findCategoryById.mockResolvedValue(null);

    await expect(service.execute(validInput)).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
    expect(createIncident).not.toHaveBeenCalled();
  });
});
