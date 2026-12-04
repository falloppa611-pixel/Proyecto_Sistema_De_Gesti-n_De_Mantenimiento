import { Category } from './category';
import {
  Incident,
  IncidentHistoryEntry,
  IncidentListFilter,
  UpdateIncidentStatusRecord,
} from './incident';
import { InstitutionalUser } from './user';

/**
 * Contratos de persistencia definidos en el dominio. La capa de persistencia
 * los implementa con PostgreSQL y la capa de aplicación depende solo de estas
 * interfaces, manteniendo las dependencias descendentes.
 */
export interface UserRepository {
  findByInstitutionalCode(institutionalCode: string): Promise<InstitutionalUser | null>;
  findById(id: string): Promise<InstitutionalUser | null>;
  findAvailableSpecialistBySpecialty(specialty: string): Promise<InstitutionalUser | null>;
}

export interface CategoryRepository {
  findAll(): Promise<Category[]>;
  findById(id: number): Promise<Category | null>;
}

export interface IncidentRepository {
  create(incident: Incident): Promise<Incident>;
  findById(id: string): Promise<Incident | null>;
  findAll(filter?: IncidentListFilter): Promise<Incident[]>;
  updateStatus(record: UpdateIncidentStatusRecord): Promise<Incident | null>;
  findHistory(incidentId: string): Promise<IncidentHistoryEntry[]>;
}
