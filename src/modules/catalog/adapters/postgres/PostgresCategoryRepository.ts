import { Pool } from 'pg';
import { Category } from '../../domain/category';
import type { Priority } from '../../../../shared/domain/priority';
import type { CategoryRepository } from '../../domain/CategoryRepository';

type CategoryRow = {
  id: number;
  name: string;
  subcategory: string;
  specialty: string;
  default_priority: Priority;
};

export class PostgresCategoryRepository implements CategoryRepository {
  constructor(private readonly pool: Pool) {}

  async findAll(): Promise<Category[]> {
    const result = await this.pool.query<CategoryRow>(
      `SELECT id, name, subcategory, specialty, default_priority
       FROM categories
       ORDER BY name ASC, subcategory ASC, id ASC`,
    );
    return result.rows.map((row) => this.toCategory(row));
  }

  async findById(id: number): Promise<Category | null> {
    const result = await this.pool.query<CategoryRow>(
      `SELECT id, name, subcategory, specialty, default_priority
       FROM categories
       WHERE id = $1`,
      [id],
    );
    return result.rows[0] ? this.toCategory(result.rows[0]) : null;
  }

  private toCategory(row: CategoryRow): Category {
    return {
      id: row.id,
      name: row.name,
      subcategory: row.subcategory,
      specialty: row.specialty,
      defaultPriority: row.default_priority,
    };
  }
}
