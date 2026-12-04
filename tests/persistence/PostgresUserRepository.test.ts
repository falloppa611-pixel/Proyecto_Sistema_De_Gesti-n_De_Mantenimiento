import { Pool } from 'pg';
import { describe, expect, it, vi } from 'vitest';
import { PostgresUserRepository } from '../../src/modules/users/adapters/postgres/PostgresUserRepository';

const row = {
  id: '44444444-4444-4444-8444-444444444444',
  institutional_code: 'TEC-ELEC-01',
  full_name: 'Jorge Ramírez',
  role: 'tecnico',
  specialty: 'electricidad',
  is_available: true,
  created_at: new Date('2026-01-01T00:00:00.000Z'),
};

describe('PostgresUserRepository', () => {
  it('busca por código institucional con SQL parametrizado y mapea la fila', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [row] });
    const pool = { query } as unknown as Pool;
    const repository = new PostgresUserRepository(pool);

    const result = await repository.findByInstitutionalCode('TEC-ELEC-01');

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE institutional_code = $1'),
      ['TEC-ELEC-01'],
    );
    expect(result).toEqual({
      id: row.id,
      institutionalCode: row.institutional_code,
      fullName: row.full_name,
      role: row.role,
      specialty: row.specialty,
      isAvailable: row.is_available,
      createdAt: row.created_at,
    });
  });

  it('busca un técnico disponible por especialidad', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [row] });
    const pool = { query } as unknown as Pool;
    const repository = new PostgresUserRepository(pool);

    const result = await repository.findAvailableSpecialistBySpecialty('electricidad');

    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain("role = 'tecnico'");
    expect(sql).toContain('is_available = TRUE');
    expect(sql).toContain('specialty = $1');
    expect(params).toEqual(['electricidad']);
    expect(result?.institutionalCode).toBe('TEC-ELEC-01');
  });

  it('devuelve null cuando no hay filas', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    const pool = { query } as unknown as Pool;
    const repository = new PostgresUserRepository(pool);

    await expect(repository.findByInstitutionalCode('NO-EXISTE')).resolves.toBeNull();
    await expect(repository.findById('no-existe')).resolves.toBeNull();
  });
});
