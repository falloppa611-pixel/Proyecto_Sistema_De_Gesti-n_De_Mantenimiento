import { Category } from '../domain/category';
import type { CategoryRepository } from '../domain/CategoryRepository';

/**
 * QA-04: el catálogo de categorías, subcategorías y especialidades se lee de
 * la base de datos; agregar una categoría no requiere cambiar el código.
 */
export class ListCatalogService {
  constructor(private readonly categories: CategoryRepository) {}

  execute(): Promise<Category[]> {
    return this.categories.findAll();
  }
}
