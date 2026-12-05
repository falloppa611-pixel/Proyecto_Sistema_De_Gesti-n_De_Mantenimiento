import { describe, expect, it, vi } from 'vitest';
import { UpdateIncidentStatusService } from '../../src/modules/incidents/application/UpdateIncidentStatusService';
import { Incident } from '../../src/modules/incidents/domain/incident';
import type { IncidentRepository } from '../../src/modules/incidents/index';
import type { UserRepository } from '../../src/modules/users/index';
import { testUsers } from '../helpers/fakes';

const electricista = testUsers.find((user) => user.institutionalCode === 'TEC-ELEC-01')!;
const climas = testUsers.find((user) => user.institutionalCode === 'TEC-CLIM-01')!;
const estudiante = testUsers.find((user) => user.institutionalCode === 'EST-001')!;

const incident: Incident = {
  version: 1,
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  reporterId: estudiante.id,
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
  assignedSpecialistId: electricista.id,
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
  const findById = vi.fn();
  const updateStatus = vi.fn();
  const incidents: IncidentRepository = {
    create: vi.fn(),
    findById,
    findAll: vi.fn(),
    updateStatus,
    findHistory: vi.fn(),
  };
  const service = new UpdateIncidentStatusService(users, incidents);
  return { service, findByInstitutionalCode, findById, updateStatus };
}

describe('UpdateIncidentStatusService (CU-04 / QA-03)', () => {
  it('permite al técnico asignado pasar el incidente a En proceso', async () => {
    const { service, findByInstitutionalCode, findById, updateStatus } = setup();
    findById.mockResolvedValue(incident);
    findByInstitutionalCode.mockResolvedValue(electricista);
    updateStatus.mockResolvedValue({ ...incident, status: 'En proceso' });

    const result = await service.execute(incident.id, { expectedVersion: 1,
      specialistCode: 'TEC-ELEC-01',
      status: 'En proceso',
    });

    expect(result.status).toBe('En proceso');
    expect(updateStatus).toHaveBeenCalledWith({ expectedVersion: 1,
      incidentId: incident.id,
      newStatus: 'En proceso',
      changedBy: electricista.id,
      previousStatus: 'Asignado',
      justification: null,
    });
  });

  it('permite pausar con justificación y la envía al historial', async () => {
    const { service, findByInstitutionalCode, findById, updateStatus } = setup();
    findById.mockResolvedValue(incident);
    findByInstitutionalCode.mockResolvedValue(electricista);
    updateStatus.mockResolvedValue({ ...incident, status: 'Pausado' });

    await service.execute(incident.id, { expectedVersion: 1,
      specialistCode: 'TEC-ELEC-01',
      status: 'Pausado',
      justification: '  Falta un repuesto.  ',
    });

    expect(updateStatus).toHaveBeenCalledWith(
      expect.objectContaining({
        newStatus: 'Pausado',
        justification: 'Falta un repuesto.',
      }),
    );
  });

  it('exige justificación para Pausado y Cancelado', async () => {
    const { service, findById, updateStatus } = setup();
    findById.mockResolvedValue(incident);

    await expect(
      service.execute(incident.id, { expectedVersion: 1,
        specialistCode: 'TEC-ELEC-01',
        status: 'Pausado',
      }),
    ).rejects.toMatchObject({ statusCode: 400 });

    await expect(
      service.execute(incident.id, { expectedVersion: 1,
        specialistCode: 'TEC-ELEC-01',
        status: 'Cancelado',
        justification: '   ',
      }),
    ).rejects.toMatchObject({ statusCode: 400 });

    expect(updateStatus).not.toHaveBeenCalled();
  });

  it('rechaza estados no actualizables o inválidos', async () => {
    const { service, findById } = setup();
    findById.mockResolvedValue(incident);

    await expect(
      service.execute(incident.id, { expectedVersion: 1,
        specialistCode: 'TEC-ELEC-01',
        status: 'Asignado',
      }),
    ).rejects.toMatchObject({ statusCode: 400 });

    await expect(
      service.execute(incident.id, { expectedVersion: 1,
        specialistCode: 'TEC-ELEC-01',
        status: 'Resuelto',
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('rechaza un id que no es UUID con 400', async () => {
    const { service } = setup();

    await expect(
      service.execute('no-es-uuid', { expectedVersion: 1,
        specialistCode: 'TEC-ELEC-01',
        status: 'En proceso',
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('rechaza campos adicionales en el cuerpo', async () => {
    const { service, findById } = setup();
    findById.mockResolvedValue(incident);

    await expect(
      service.execute(incident.id, { expectedVersion: 1,
        specialistCode: 'TEC-ELEC-01',
        status: 'En proceso',
        assignedSpecialistId: climas.id,
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('responde 404 si el incidente no existe', async () => {
    const { service, findById } = setup();
    findById.mockResolvedValue(null);

    await expect(
      service.execute(incident.id, { expectedVersion: 1,
        specialistCode: 'TEC-ELEC-01',
        status: 'En proceso',
      }),
    ).rejects.toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });
  });

  it('responde 403 si el especialista no existe o no es técnico', async () => {
    const { service, findByInstitutionalCode, findById } = setup();
    findById.mockResolvedValue(incident);

    findByInstitutionalCode.mockResolvedValue(null);
    await expect(
      service.execute(incident.id, { expectedVersion: 1,
        specialistCode: 'NO-EXISTE',
        status: 'En proceso',
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    findByInstitutionalCode.mockResolvedValue(estudiante);
    await expect(
      service.execute(incident.id, { expectedVersion: 1,
        specialistCode: 'EST-001',
        status: 'En proceso',
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it('responde 403 si el técnico no es el asignado o no coincide la especialidad', async () => {
    const { service, findByInstitutionalCode, findById } = setup();
    findByInstitutionalCode.mockResolvedValue(climas);

    findById.mockResolvedValue(incident);
    await expect(
      service.execute(incident.id, { expectedVersion: 1,
        specialistCode: 'TEC-CLIM-01',
        status: 'En proceso',
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    findByInstitutionalCode.mockResolvedValue(electricista);
    findById.mockResolvedValue({ ...incident, categorySpecialty: 'climatizacion' });
    await expect(
      service.execute(incident.id, { expectedVersion: 1,
        specialistCode: 'TEC-ELEC-01',
        status: 'En proceso',
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it('rechaza cambios sobre un incidente terminal', async () => {
    const { service, findByInstitutionalCode, findById } = setup();
    findById.mockResolvedValue({ ...incident, status: 'Terminado' });
    findByInstitutionalCode.mockResolvedValue(electricista);

    await expect(
      service.execute(incident.id, { expectedVersion: 1,
        specialistCode: 'TEC-ELEC-01',
        status: 'En proceso',
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('permite cerrar directamente un incidente asignado', async () => {
    const { service, findByInstitutionalCode, findById, updateStatus } = setup();
    findById.mockResolvedValue(incident);
    findByInstitutionalCode.mockResolvedValue(electricista);
    updateStatus.mockResolvedValue({ ...incident, status: 'Terminado' });

    const result = await service.execute(incident.id, { expectedVersion: 1,
      specialistCode: 'TEC-ELEC-01',
      status: 'Terminado',
    });

    expect(result.status).toBe('Terminado');
  });

  it('rechaza una transición sin efecto', async () => {
    const { service, findByInstitutionalCode, findById } = setup();
    findById.mockResolvedValue({ ...incident, status: 'En proceso' });
    findByInstitutionalCode.mockResolvedValue(electricista);

    await expect(
      service.execute(incident.id, { expectedVersion: 1,
        specialistCode: 'TEC-ELEC-01',
        status: 'En proceso',
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('responde 409 si el repositorio no devuelve el incidente actualizado', async () => {
    const { service, findByInstitutionalCode, findById, updateStatus } = setup();
    findById.mockResolvedValue(incident);
    findByInstitutionalCode.mockResolvedValue(electricista);
    updateStatus.mockResolvedValue(null);

    await expect(
      service.execute(incident.id, { expectedVersion: 1,
        specialistCode: 'TEC-ELEC-01',
        status: 'En proceso',
      }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });
});
