import { Category } from '../domain/category';
import { CategoryRepository } from '../domain/repositories';


export class ListCatalogService {
  constructor(private readonly categories: CategoryRepository) {}

  execute(): Promise<Category[]> {
    return this.categories.findAll();
  }
}
