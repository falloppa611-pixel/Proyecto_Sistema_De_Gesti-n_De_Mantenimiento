import { Pool } from 'pg';
import { describe, expect, it, vi } from 'vitest';
import { Incident } from '../../src/modules/incidents/domain/incident';
import { PostgresIncidentRepository } from '../../src/modules/incidents/adapters/postgres/PostgresIncidentRepository';

const createdAt = new Date('2026-01-01T00:00:00.000Z');
const updatedAt = new Date('2026-01-02T00:00:00.000Z');

const incident: Incident = {
  version: 1,
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  reporterId: '11111111-1111-4111-8111-111111111111',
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
  assignedSpecialistId: '44444444-4444-4444-8444-444444444444',
  assignedSpecialistCode: 'TEC-ELEC-01',
  assignedSpecialistName: 'Jorge Ramírez',
  notificationMessage: 'Asignado a Jorge Ramírez.',
  createdAt,
  updatedAt,
};

const incidentRow = {
  version: incident.version,
  id: incident.id,
  reporter_id: incident.reporterId,
  reporter_code: incident.reporterCode,
  reporter_name: incident.reporterName,
  location: incident.location,
  category_id: incident.categoryId,
  category_name: incident.categoryName,
  category_subcategory: incident.categorySubcategory,
  category_specialty: incident.categorySpecialty,
  severity: incident.severity,
  priority: incident.priority,
  description: incident.description,
  status: incident.status,
  assigned_specialist_id: incident.assignedSpecialistId,
  assigned_specialist_code: incident.assignedSpecialistCode,
  assigned_specialist_name: incident.assignedSpecialistName,
  notification_message: incident.notificationMessage,
  created_at: createdAt,
  updated_at: updatedAt,
};

const historyRow = {
  id: 1,
  incident_id: incident.id,
  changed_by: incident.assignedSpecialistId,
  changed_by_code: 'TEC-ELEC-01',
  changed_by_name: 'Jorge Ramírez',
  previous_status: 'Asignado',
  new_status: 'En proceso',
  justification: null,
  changed_at: updatedAt,
};

describe('PostgresIncidentRepository', () => {
  it('inserta incidente y evento en una sola sentencia', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    const pool = { query } as unknown as Pool;
    const repository = new PostgresIncidentRepository(pool);

    const result = await repository.create(incident);

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO incidents'),
      [
        incident.id,
        incident.reporterId,
        incident.location,
        incident.categoryId,
        incident.severity,
        incident.priority,
        incident.description,
        incident.status,
        incident.assignedSpecialistId,
        incident.notificationMessage,
        incident.createdAt,
        incident.updatedAt,
        incident.version,
        expect.any(String),
        expect.any(String),
      ],
    );
    expect(result).toEqual(incident);
  });

  it('consulta un incidente con sus datos de categoría y especialista', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [incidentRow] });
    const pool = { query } as unknown as Pool;
    const repository = new PostgresIncidentRepository(pool);

    const result = await repository.findById(incident.id);

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('LEFT JOIN users s ON s.id = i.assigned_specialist_id'),
      [incident.id],
    );
    expect(result).toEqual(incident);
  });

  it('lista todos los incidentes sin filtro', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [incidentRow] });
    const pool = { query } as unknown as Pool;
    const repository = new PostgresIncidentRepository(pool);

    const result = await repository.findAll();

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('ORDER BY i.created_at DESC, i.id DESC'),
      [],
    );
    expect(result).toEqual([incident]);
  });

  it('filtra por especialidad o asignación con parámetros', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [incidentRow] });
    const pool = { query } as unknown as Pool;
    const repository = new PostgresIncidentRepository(pool);

    await repository.findAll({
      specialty: 'electricidad',
      specialistId: incident.assignedSpecialistId!,
    });

    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain('WHERE (c.specialty = $1 AND i.assigned_specialist_id = $2)');
    expect(params).toEqual(['electricidad', incident.assignedSpecialistId]);
  });

  it('actualiza el estado e inserta el historial en la misma sentencia', async () => {
    const query = vi.fn().mockResolvedValue({
      rows: [{ ...incidentRow, version: 2, status: 'En proceso', updated_at: updatedAt }],
    });
    const pool = { query } as unknown as Pool;
    const repository = new PostgresIncidentRepository(pool);

    const result = await repository.updateStatus({ expectedVersion: 1,
      incidentId: incident.id,
      newStatus: 'En proceso',
      changedBy: incident.assignedSpecialistId!,
      previousStatus: 'Asignado',
      justification: null,
    });

    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain('INSERT INTO incident_history');
    expect(sql).toContain('UPDATE incidents');
    expect(sql).toContain('INSERT INTO event_outbox');
    expect(sql).toContain('version = $6');
    expect(sql).toContain('FROM updated u');
    expect(params).toEqual([
      incident.id,
      'En proceso',
      incident.assignedSpecialistId,
      'Asignado',
      null,
      1,
      expect.any(String),
    ]);
    expect(result?.status).toBe('En proceso');
  });

  it('devuelve null si el incidente a actualizar no existe', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    const pool = { query } as unknown as Pool;
    const repository = new PostgresIncidentRepository(pool);

    const result = await repository.updateStatus({ expectedVersion: 1,
      incidentId: incident.id,
      newStatus: 'En proceso',
      changedBy: incident.assignedSpecialistId!,
      previousStatus: 'Asignado',
      justification: null,
    });

    expect(result).toBeNull();
  });

  it('consulta el historial con el usuario que realizó cada cambio', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [historyRow] });
    const pool = { query } as unknown as Pool;
    const repository = new PostgresIncidentRepository(pool);

    const result = await repository.findHistory(incident.id);

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('JOIN users u ON u.id = h.changed_by'),
      [incident.id],
    );
    expect(result).toEqual([
      {
        id: 1,
        incidentId: incident.id,
        changedById: incident.assignedSpecialistId,
        changedByCode: 'TEC-ELEC-01',
        changedByName: 'Jorge Ramírez',
        previousStatus: 'Asignado',
        newStatus: 'En proceso',
        justification: null,
        changedAt: updatedAt,
      },
    ]);
  });
});


describe('Filtro privado por reportante', () => {
  it('consulta solo los incidentes cuyo reportante coincide con la sesión', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    const repository = new PostgresIncidentRepository({ query } as unknown as Pool);
    expect(await repository.findAll({ reporterId: incident.reporterId })).toEqual([]);
    expect(query.mock.calls[0][0]).toContain('WHERE i.reporter_id = $1');
    expect(query.mock.calls[0][1]).toEqual([incident.reporterId]);
  });
});
