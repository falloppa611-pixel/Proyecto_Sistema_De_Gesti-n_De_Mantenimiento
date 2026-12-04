import type { InstitutionalUser } from './user';

export interface UserRepository {
  findByInstitutionalCode(institutionalCode: string): Promise<InstitutionalUser | null>;
  findById(id: string): Promise<InstitutionalUser | null>;
  findAvailableSpecialistBySpecialty(specialty: string): Promise<InstitutionalUser | null>;
}
