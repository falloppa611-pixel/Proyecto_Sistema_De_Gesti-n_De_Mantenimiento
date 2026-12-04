import { Pool } from 'pg';
import { describe, expect, it, vi } from 'vitest';
import { PostgresCategoryRepository } from '../../src/modules/catalog/adapters/postgres/PostgresCategoryRepository';

const row = {
  id: 1,
  name: 'Electricidad',
  subcategory: 'Iluminación',
  specialty: 'electricidad',
  default_priority: 'alta',
};

describe('PostgresCategoryRepository', () => {
  it('lista el catálogo ordenado y mapea default_priority', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [row] });
    const pool = { query } as unknown as Pool;
    const repository = new PostgresCategoryRepository(pool);

    const result = await repository.findAll();

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('ORDER BY name ASC, subcategory ASC, id ASC'),
    );
    expect(result).toEqual([
      {
        id: row.id,
        name: row.name,
        subcategory: row.subcategory,
        specialty: row.specialty,
        defaultPriority: 'alta',
      },
    ]);
  });

  it('busca una categoría por id con SQL parametrizado', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [row] });
    const pool = { query } as unknown as Pool;
    const repository = new PostgresCategoryRepository(pool);

    const result = await repository.findById(1);

    expect(query).toHaveBeenCalledWith(expect.stringContaining('WHERE id = $1'), [1]);
    expect(result?.name).toBe('Electricidad');
  });

  it('devuelve null si la categoría no existe', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    const pool = { query } as unknown as Pool;
    const repository = new PostgresCategoryRepository(pool);

    await expect(repository.findById(99)).resolves.toBeNull();
  });
});
