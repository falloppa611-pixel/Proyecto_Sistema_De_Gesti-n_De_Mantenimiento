import { describe, expect, it, vi } from 'vitest';
import { ListCatalogService } from '../../src/modules/catalog/application/ListCatalogService';
import type { CategoryRepository } from '../../src/modules/catalog/index';
import { testCategories } from '../helpers/fakes';

describe('ListCatalogService (QA-04)', () => {
  it('devuelve las categorías configuradas en la base de datos', async () => {
    const findAll = vi.fn().mockResolvedValue(testCategories);
    const categories: CategoryRepository = {
      findAll,
      findById: vi.fn(),
    };

    const result = await new ListCatalogService(categories).execute();

    expect(findAll).toHaveBeenCalledTimes(1);
    expect(result).toHaveLength(testCategories.length);
    expect(result[0]).toMatchObject({
      name: 'Electricidad',
      specialty: 'electricidad',
    });
  });
});
