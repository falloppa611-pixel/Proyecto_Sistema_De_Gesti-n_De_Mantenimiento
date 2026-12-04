import { Pool } from 'pg';
import type { UserRepository } from '../../domain/UserRepository';
import { InstitutionalUser, UserRole } from '../../domain/user';

type UserRow = {
  id: string;
  institutional_code: string;
  full_name: string;
  role: UserRole;
  specialty: string | null;
  is_available: boolean;
  created_at: Date;
};

const USER_COLUMNS = `
  id,
  institutional_code,
  full_name,
  role,
  specialty,
  is_available,
  created_at
`;

export class PostgresUserRepository implements UserRepository {
  constructor(private readonly pool: Pool) {}

  async findByInstitutionalCode(institutionalCode: string): Promise<InstitutionalUser | null> {
    const result = await this.pool.query<UserRow>(
      `SELECT ${USER_COLUMNS} FROM users WHERE institutional_code = $1`,
      [institutionalCode],
    );
    return result.rows[0] ? this.toUser(result.rows[0]) : null;
  }

  async findById(id: string): Promise<InstitutionalUser | null> {
    const result = await this.pool.query<UserRow>(
      `SELECT ${USER_COLUMNS} FROM users WHERE id = $1`,
      [id],
    );
    return result.rows[0] ? this.toUser(result.rows[0]) : null;
  }

  async findAvailableSpecialistBySpecialty(
    specialty: string,
  ): Promise<InstitutionalUser | null> {
    const result = await this.pool.query<UserRow>(
      `SELECT ${USER_COLUMNS}
       FROM users
       WHERE role = 'tecnico'
         AND specialty = $1
         AND is_available = TRUE
       ORDER BY created_at ASC, id ASC
       LIMIT 1`,
      [specialty],
    );
    return result.rows[0] ? this.toUser(result.rows[0]) : null;
  }

  private toUser(row: UserRow): InstitutionalUser {
    return {
      id: row.id,
      institutionalCode: row.institutional_code,
      fullName: row.full_name,
      role: row.role,
      specialty: row.specialty,
      isAvailable: row.is_available,
      createdAt: row.created_at,
    };
  }
}
